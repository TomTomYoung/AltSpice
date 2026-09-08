# Spice 進捗

最終整理日: 2026-09-08

## 1. 現在地

リポジトリは現在、2つの状態を明確に分けて考える必要がある。

### master

`master` は Legacy 4.0 の基準点である。

- Legacy 実装の最終コード基準: `fc4a87c5b1c1f7187246ac6286330ae9711f3ead` (`layout`)
- Legacy 凍結文書追加: `4609a52d3cd9fbba4fc5caefb015548914f04b51` (`document legacy4.0 baseline`)
- `docs/legacy4.0.md` に旧仕様と既知欠陥を保存済み。

### agent/parser-model-refactor

現行開発は Draft PR #1 `Replace Legacy 4.0 with normalized schematic runtime` で進行している。

文書作成前のコード HEAD:

```text
08df65be575f4bfabb75b1d4b5a30845b3170476
fix grid column display label
```

PR #1 は文書作成時点で:

- state: open
- draft: true
- mergeable: true
- commits: 66（文書追加前）
- changed runtime/test files: 29

コード HEAD `08df65be...` に対する GitHub Actions `test` workflow run #112 は `success`。

## 2. 完了済み: parser/model 基盤

Legacy 4.0 の `main.js` 内 loose parser を主系から外し、`parser.js` を中心とする正規化 pipeline へ移行済み。

完了項目:

- logical line normalization
- `+` continuation
- line number/raw line を持つ parse error
- component `pins` の正規化
- node registry の pin-aware 化
- directives の構造保持
- warnings の構造化
- `.MODEL` scope
- model subtype の BJT/MOS 反映

Legacy の重大欠陥だった BJT model-name-as-node 問題は修正済み。

## 3. 完了済み: 基本デバイス意味

専用処理済み:

- R
- C
- L
- V
- I
- D
- Q
- M

改善点:

- `V1 1 0 DC 5V` のような source expression を切り詰めず保持。
- Q と M を別の端子意味で解析。
- BJT の NPN/PNP subtype を識別。
- MOS の NMOS/PMOS subtype を識別。
- MOS bulk を実端子として保持。
- model name を node registry へ混入させない。

## 4. 完了済み: 線形 E/F/G/H

canonical linear forms の意味処理と描画を実装済み。

- E = VCVS
- F = CCCS
- G = VCCS
- H = CCVS

E/G:

- P/N/CP/CN の4実端子を保持。

F/H:

- P/N のみ実端子。
- controlling voltage-source name は `controlSource` metadata。
- control source name を fake node にしない。

描画:

- dependent-source diamond symbol
- voltage-output と current-output を区別

advanced behavioral E/G は安全な unsupported fallback まで実装済み。

- output terminals を保持
- expression を保持
- fake control node を作らない
- `DEPENDENT_SOURCE_ADVANCED_UNSUPPORTED` warning

## 5. 完了済み: scoped .SUBCKT / X

`.SUBCKT`/`.ENDS` を parser scope として実装済み。

完了項目:

- formal ports
- default parameter tokens
- local directives
- local models
- nested subcircuits
- local components/nodes
- enclosing model scope inheritance
- top-level leakage prevention
- X definition resolution
- actual net -> formal port mapping
- unresolved warning
- port-count mismatch warning

描画:

- X を collapsed multi-terminal block として表示
- formal port label を表示
- actual electrical ports を routing/trunk pipeline に参加させる

subcircuit name や formal/local node が top-level fake node になる問題を防止済み。

## 6. 完了済み: scoped .PARAM / elaboration

`parameter-engine.js` / `parameter-integration.js` を追加済み。

式評価:

- engineering suffix
- `+ - * / ^`
- parentheses
- parameter references
- brace expressions
- declaration-order resolution

トップレベル:

- `.PARAM` を解決
- component value/source expression へ代入

サブ回路:

- caller scope
- `.SUBCKT` defaults
- X override
- local `.PARAM`

の順に parameter environment を形成。

X instance:

- resolved `parameterBindings` を保持。

recursive elaboration:

- hierarchical component IDs
- actual/formal port mapping
- hierarchical local nodes
- ground `0` の共有
- nested X の再帰展開

未対応式は保持して warning を出す設計まで完了済み。

## 7. 完了済み: schematic-aware placement

`schematic-layout.js` を default layout として導入済み。

実装済み:

- ground-referenced DC voltage source の power rail 判定
- power rail 上配置
- GND rail 下配置
- SIN/PULSE/PWL/AC 等を signal source として power rail から除外
- signal node の left-to-right level assignment
- 2-terminal component の水平/垂直制約
- parallel component lane separation
- multi-terminal pin anchor

force/grid/manual/D3/dagre/ELK は代替レイアウトとして残している。

## 8. 完了済み: orthogonal routing / obstacle avoidance

`obstacle-router.js` と integration 層を追加済み。

実装済み:

- component bounding-box keepout
- clearance
- orthogonal path
- different-net existing wire crossing penalty
- no-crossing detour 優先
- unavoidable case の high-cost crossing fallback
- same-net sharing
- collinear path compression
- wire metadata (`data-net`, `data-owner` 等)
- routing diagnostics

## 9. 完了済み: net trunk / junction optimization

3端子以上の非 rail net を shared trunk + branches として描く仕組みを実装済み。

実装済み:

- horizontal/vertical trunk candidate
- terminal spread 評価
- branch length 評価
- trunk length 評価
- displacement 評価
- obstacle clearance 評価
- crossing cost 評価
- lane shift
- high-connectivity net 優先
- existing trunk crossing avoidance
- terminal projection
- branch routing
- junction dot
- trunk SVG metadata
- trunk diagnostics

## 10. 完了済み: UI/runtime 切替

現行 `index.html` は normalized runtime を active script stack として読み込む。

デフォルト UI:

- schematic layout selected
- parse/draw
- SVG/PNG export
- reset positions
- zoom/view reset
- drag
- result counts/table

Legacy runtime scripts が active `index.html` に再混入しないことを CI で検査している。

## 11. 検証状況

GitHub Actions は Node.js 22 で以下を実行する。

- parser tests
- parameter engine tests
- graph tests
- schematic layout tests
- schematic routing tests
- obstacle router tests
- net trunk tests
- active runtime JavaScript syntax checks
- jsdom browser runtime smoke test
- parameter-aware browser smoke test
- Legacy runtime non-loading static check

コード基準 HEAD `08df65be...` では workflow run #112 が成功。

主な regression coverage:

- BJT model fake node 防止
- MOS terminal semantics
- E/F/G/H control semantics
- advanced E warning/fallback
- `.SUBCKT` scope isolation
- nested subcircuit
- local model scope
- X port mapping
- port mismatch warning
- `.PARAM` arithmetic
- top-level substitution
- defaults/overrides/local params
- recursive elaboration
- hierarchical local nodes
- power/GND rails
- signal source classification
- left-to-right signal levels
- orthogonal wire segment
- obstacle avoidance
- avoidable crossing removal
- net trunk planning
- dependent-source SVG
- X block SVG

## 12. 現在残っている主要課題

### P0: PR #1 を統合可能な状態として固定する

コード機能は広範囲に入り CI は通っているが、PR はまだ Draft のまま。

次担当はまず:

1. 現行 docs と PR description の整合性確認
2. 最新 branch HEAD の CI 再確認
3. ブラウザ実機で主要サンプルを目視確認
4. merge 前に scope を追加しすぎない

を行う。

### P1: X subcircuit の expanded schematic view

データ上の elaboration はあるが、UI は collapsed X block のみ。

候補:

- collapsed / expanded toggle
- selected X instance only expand
- hierarchical breadcrumb
- expanded local-node label policy

### P1: parameter / behavioral expression 拡張

不足:

-一般 SPICE 関数
- `.FUNC`
- 条件式
- behavioral voltage/current expression
- dialect-specific expression syntax

原則として unsupported を勝手に JavaScript 実行しない方針を維持する。

### P1: additional device families

専用意味処理候補:

- B behavioral source
- J JFET
- K mutual inductance
- S/W switches
- T transmission line
- その他 multi-terminal families

本来多端子のものを generic two-terminal で済ませないこと。

### P2: symbol/placement polish

- standards-style symbol cleanup
- independent/dependent source orientation
- BJT/MOS orientation rules
- label collision reduction
- dense schematic quality
- rail labeling policy

### P2: routing optimizer 改良

- congested circuit での global crossing reduction
- bundle/lane quality
- better junction placement
- incremental rerouting
- cost diagnostics visualization

現在は heuristic であり global optimum を保証しない。

### P3: simulation integration

必要なら ngspice 等を別 layer として接続する。

parser/layout/renderer と simulation backend は密結合させない。

## 13. 未実装として扱うべきもの

以下を「対応済み」と誤認しない。

- SPICE simulator
- arbitrary SPICE dialect compatibility
- full inline comment handling
- `.INCLUDE` file resolution
- conditional netlists
- full `.MODEL` equation semantics
- arbitrary behavioral source evaluation
- all device families
- expanded X schematic UI
- original schematic geometry reconstruction
- globally optimal placement/routing

## 14. Issue/PR 管理状態

文書整理時点で standalone GitHub Issues は存在しない。

作業情報は主に Draft PR #1 の description と commit history に集約されている。

今後長期化する場合は、PR body だけに残件を積まず P1/P2 単位で Issue 化することを推奨する。
