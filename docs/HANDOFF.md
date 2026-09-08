# Spice 開発ハンドオフ

最終整理日: 2026-09-08

基準: `master` / `77d13226a70aa38bd396023528cfe52ded5aebf8`

作業ブランチ: `fix/rendering-audit`

## 1. 最初に理解すること

PR #1 は 2026-09-08 に master へ統合済み。master は normalized runtime であり、Legacy 4.0 ではない。今後は最新 master を確認して作業する。

今回の描画修正の統合前は `fix/rendering-audit` にだけ存在する修正がある。GitHub の PR 状態・差分・CI を確認し、同じ修正を重複実装しないこと。

最初に [RENDERING_AUDIT.md](./RENDERING_AUDIT.md)、`SPECIFICATION.md`、`PROGRESS.md` を読む。Legacy の凍結仕様は `legacy4.0.md`。

## 2. 現在の設計意図

Spice の目標は「SPICE ネットリストから読みやすい回路図を生成する」ことである。

シミュレーションは現状の責務ではない。

最重要の設計変更は、Legacy のように raw token と loose global objects を parser/layout/rendering 全部で直接共有しないことである。

守る pipeline:

```text
raw SPICE
  -> parser
  -> normalized structural model
  -> parameter resolution / elaboration
  -> graph / schematic placement
  -> routing / trunk planning
  -> SVG rendering
```

raw token の位置依存を renderer 側へ戻さないこと。

## 3. 絶対に壊してはいけない不変条件

### 3.1 名前と電気ノードを混同しない

次は node ではない。

- BJT/MOS/diode 等の model name
- F/H の controlling voltage-source name
- subcircuit name
- parameter name
- directive keyword

これらを `nodes{}` に登録しないこと。

### 3.2 scope を漏らさない

`.SUBCKT` 内部の:

- local node
- local component
- local `.MODEL`
- nested definition

を top-level へ無条件に漏らさない。

nested scope から enclosing model/parameter context を参照できることと、外側へ leak することは別である。

### 3.3 unsupported を捏造しない

理解できない SPICE syntax を「たぶんこの token が node」と推測して topology を壊さない。

優先順位:

```text
正しく解釈
  > 原文保持 + structured warning
  > 推測で電気接続を捏造
```

最後の選択肢は避ける。

### 3.4 parameter expression を JS eval しない

parameter engine は安全な専用 tokenizer/parser/evaluator を使う。

未対応式は保持して warning を返す。

### 3.5 simulation を混ぜない

ngspice 等を追加する場合、normalized model の consumer として別 layer にする。

parser/layout/rendering に simulation engine の事情を逆流させない。

## 4. 主要ファイルの役割

### parser/model

`parser.js`

- logical line normalization
- continuation
- directives
- `.MODEL`
- component parsing
- E/F/G/H
- `.SUBCKT` scope
- X resolution
- node registry
- structured warnings

`parameter-engine.js`

- SPICE number
- arithmetic expression
- assignment splitting
- environment resolution
- substitution
- recursive X elaboration

`parameter-integration.js`

- browser/runtime へ parameter resolution を統合

### graph/layout

`graph-utils.js`

- normalized graph helper

`schematic-layout.js`

- power/GND rail
- signal level
- schematic-oriented node placement

`schematic-routing.js`

- schematic pin/connection routing の基礎

`obstacle-router.js`

- component keepout
- orthogonal visibility/path planning
- crossing penalty/fallback

`net-trunk.js`

- 3端子以上の non-rail net の shared trunk 計画

### rendering/integration

`app.js`

- UI state
- parse/draw dispatch
- component table
- export
- zoom/pan/drag
- renderer core

`components.js`

- 基本 SVG symbol

`device-symbols.js`

- BJT/MOS 等の symbol

`obstacle-routing-integration.js`

- obstacle router と描画系の接続

`net-trunk-integration.js`

- shared trunk/branch/junction 描画

`controlled-source-integration.js`

- E/F/G/H symbol と端子統合

`subcircuit-integration.js`

- X collapsed block と formal port 統合

`layout-engine.js`

- schematic / force / grid / manual / library layout の dispatch

### tests/CI

`.github/workflows/test.yml`

Node.js 22 で parser/layout/routing/browser smoke を実行。

`tests/parser.test.js`

parser の意味回帰。

`tests/parameter-engine.test.js`

PARAM/scope/elaboration。

`tests/schematic-layout.test.js`

power/GND/signal placement。

`tests/schematic-routing.test.js`

基本 schematic routing。

`tests/obstacle-router.test.js`

keepout/crossing/orthogonal path。

`tests/net-trunk.test.js`

trunk orientation/lane/crossing/projection。

`tests/browser-smoke.test.js`

実際の DOM/script stack で basic circuit、E/F/G/H、X を描画。

`tests/parameter-browser.test.js`

parameter integration の browser regression。

## 5. 作業開始手順

### 5.1 branch

最新 master と `fix/rendering-audit` の差分・PR 状態を確認する。統合済み `agent/parser-model-refactor` を現行の未統合ブランチと誤認しない。

### 5.2 まず確認するもの

1. `docs/SPECIFICATION.md`
2. `docs/PROGRESS.md`
3. 描画修正 PR の description と `RENDERING_AUDIT.md`
4. PR HEAD の CI
5. 変更対象モジュールの既存 test

### 5.3 ローカル回帰

CI と同等の最低確認:

```bash
node tests/parser.test.js
node tests/parameter-engine.test.js
node tests/graph-utils.test.js
node tests/schematic-layout.test.js
node tests/schematic-routing.test.js
node tests/obstacle-router.test.js
node tests/net-trunk.test.js
npm install --no-save jsdom@24.1.3
node tests/browser-smoke.test.js
node tests/parameter-browser.test.js
node tests/rendering-regression.test.js
```

syntax check:

```bash
for file in parser.js parameter-engine.js parameter-integration.js graph-utils.js schematic-layout.js schematic-routing.js obstacle-router.js net-trunk.js components.js device-symbols.js manual-layout.js layout-engine.js app.js obstacle-routing-integration.js net-trunk-integration.js controlled-source-integration.js subcircuit-integration.js; do
  node --check "$file"
done
```

Legacy runtime の再混入確認:

```bash
! grep -q 'src="main.js"' index.html
! grep -q 'src="force-layout.js"' index.html
! grep -q 'src="grid-layout.js"' index.html
! grep -q 'src="library-layout.js"' index.html
! grep -q 'src="parser-integration.js"' index.html
```

## 6. 直近の推奨優先順位

## P0. 描画修正の実ブラウザ確認

PR #1 は統合済み。描画修正ブランチの最新 CI を確認したうえで以下を実ブラウザで確認する。

- 基本サンプル、上下反転 V/I、E/F/G/H、X/.PARAM。
- SVG/PNG export。
- manual drag、zoom/pan/reset。
- 密集回路で橙色破線と警告が表示されること。

今回の環境ではローカル画面へのブラウザアクセスが拒否された。jsdom と SVG の画像化は済んでいるが、実ブラウザ確認を済んだことにしない。

## P1. 配置衝突と pin escape

最優先は `RENDERING_AUDIT.md` の残件。部品同士が重なると routing 単独では解決できない。

1. component box の非重複配置。
2. 実装済みの最近傍境界による pin escape を、明示的な pin direction へ置き換える。
3. main route の owner 回避と、escape lead が他部品へ侵入しないことを維持する。
4. rail の予約・交差識別、ラベルの keepout。

描画用 `schematicHubPositions` は配置基準 `nodePositions` と別物。表示ノード・その配線には同じ描画 hub 座標を使う。trunk があるネットは trunk projection を優先する。

`obstructedRoutes === 0` は全体の電気的視認性の保証ではない。pin の approach、rail 未予約、共有端点の交差判定は別途点検する。

## P1. X expanded schematic view

データ側の recursive elaboration は存在する。

不足は UI/placement/rendering。

最小案:

1. collapsed/expanded toggle
2. expanded 時だけ `result.elaboration` を layout input に変換
3. hierarchical ID/node label を画面用 label に整形
4. local node と actual port の表示を区別
5. nested X は再帰または段階展開

注意:

collapsed structural model と elaborated flat model を一つの mutable object に混ぜない。

## P1. parameter/behavioral expression 拡張

候補順:

1. SPICE common math functions
2. `.FUNC`
3. comparison/logical operators
4. conditional expressions
5. behavioral B source
6. advanced E/G expressions

必ず test-first で operator precedence と unsupported fallback を固定する。

`eval` は使わない。

## P1. additional device families

追加候補:

- B
- J
- K
- S/W
- T

手順:

1. canonical syntax を確定
2. electrical pins を定義
3. non-node metadata を明示
4. parser test
5. graph normalization test
6. symbol
7. browser smoke

未知 family を generic two-terminal のまま「対応済み」としない。

## P2. schematic quality

対象:

- symbol standardization
- source orientation
- label collision
- device orientation
- rail label
- dense-circuit placement

見た目修正でも topology/routing metadata test を落とさない。

## P2. routing quality

現在の router は heuristic。

改善候補:

- global net ordering
- crossing heatmap/cost diagnostics
- bundle/lane reservation
- trunk-to-trunk spacing
- local rip-up and reroute
- label-aware keepout

「交差ゼロを必ず保証」とはしない。到達不能時 fallback を保持する。

## P3. simulation adapter

必要性が固まってから行う。

推奨境界:

```text
normalized/elaborated circuit
  -> simulation adapter
  -> ngspice/other backend
  -> simulation result model
  -> optional visualization overlay
```

renderer 内から直接 ngspice を呼ばない。

## 7. 変更時のテスト原則

### parser を触る場合

最低限追加するもの:

- canonical valid case
- ambiguous/unsupported case
- fake-node regression
- pin semantics
- warning code

### scope/parameter を触る場合

- top-level
- one-level subcircuit
- nested subcircuit
- override
- local declaration
- unresolved case

を分けて確認する。

### routing を触る場合

- orthogonality
- obstacle interior 非侵入
- avoidable crossing の回避
- unavoidable fallback
- same-net sharing
- trunk interaction

を維持する。

### renderer を触る場合

jsdom smoke だけでなく、実ブラウザで最低1回目視する。

特に SVG は DOM assertion が通っていても、人間には読みにくい配置になり得る。

## 8. よくある危険な変更

### raw token mapping を app.js に追加する

避ける。

parser で意味を確定し `pins`/metadata に落とす。

### unknown token を node とみなす

避ける。

SPICE では model name、control source、parameter、subcircuit name 等が位置によって現れる。

### parameter 展開後に original expression を失う

避ける。

デバッグ/警告/UI のため original value を保持する。

### collapsed X と expanded X を同時に electrical component list へ入れる

二重計上・二重配線になるため避ける。

view mode ごとに consumer input を切り替える。

### legacy script を便利だから再利用する

active runtime へ戻さない。

必要なアルゴリズムだけ normalized model 向けに移植する。

### layout 上の都合で topology を変える

避ける。

routing/placement の都合で fake node や fake electrical pin を作らない。

## 9. デバッグ用 window state

schematic 実行時に以下を確認できる。

```text
window.lastSpiceParseResult
window.lastSchematicLayout
window.lastSchematicGeometry
window.lastSchematicRoutingStats
window.lastSchematicTrunks
```

不具合の切り分け順:

```text
parse result が正しいか
  -> layout position/rails が正しいか
  -> geometry/pin anchors が正しいか
  -> trunk plan が正しいか
  -> route が正しいか
  -> SVG renderer が正しいか
```

一気に renderer の見た目だけを直さない。

## 10. PR/コミット運用

PR #1 は統合済み。今回の変更は描画監査と修正にまとめている。

今後は可能なら以下の単位に分ける。

- parser/device family
- expression engine
- expanded subcircuit UI
- symbol polish
- routing optimization
- simulation adapter

1テーマごとに test + implementation + doc update をまとめる。

新しい仕様判断を行ったら `SPECIFICATION.md`、進捗が変わったら `PROGRESS.md`、作業順や注意点が変わったらこの `HANDOFF.md` を更新する。

## 11. 次担当への最短指示

次に着手する人は、描画修正 PR の CI と実ブラウザ目視を確認する。次の実装候補は密集配置・pin escape の改善。その後に expanded X view、式互換性、追加 device families を独立した変更として進める。

parser/model/layout/rendering の層分離と fake-node 防止を維持する。シミュレーション機能は混ぜない。
