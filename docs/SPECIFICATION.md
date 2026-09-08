# Spice 現行仕様

最終整理日: 2026-09-08

対象: normalized runtime（PR #1 統合済み）＋ `fix/rendering-audit` の描画修正

監査基準点: `77d13226a70aa38bd396023528cfe52ded5aebf8`。修正内容・未解消項目は [RENDERING_AUDIT.md](./RENDERING_AUDIT.md) を参照。

## 1. 目的

Spice は SPICE ネットリストを解析し、電気的接続関係を保持した読みやすい SVG 回路図をブラウザ上で生成するツールである。

主目的は以下である。

1. SPICE の文字列トークン位置と描画処理を分離する。
2. 部品、端子、ノード、モデル、サブ回路、パラメータを正規化した構造として扱う。
3. 電源/GND/信号フローを意識した schematic-aware placement を行う。
4. 部品を避ける直交配線と、可能な範囲での交差削減を行う。
5. 多端子ネットを幹線＋枝線へ統合し、回路図としての可読性を上げる。
6. 未対応 SPICE 構文を推測で電気ノード化せず、警告付きで安全に保持する。

## 2. 非目標

現行 Spice は SPICE シミュレータではない。

以下は現時点で行わない。

- DC operating point 計算
- transient 解析
- AC 解析
- 電圧/電流波形計算
- 半導体デバイス方程式の数値解法
- 収束計算
- 元の回路図の幾何配置の完全復元

ネットリストは接続情報を持つが、元図の座標、配線経路、部品向き等を通常保持しない。したがって生成目標は「元図と同一」ではなく「トポロジー的に正しく読みやすい回路図」である。

## 3. 実行形態

ブラウザで `index.html` を直接読み込む構成である。

本体にビルドシステムや常駐サーバは不要である。D3.js、dagre、ELK は代替レイアウト用に CDN から読み込む。デフォルトの回路図レイアウトはこれら外部ライブラリに依存しない。

UI では以下を提供する。

- SPICE コード入力
- 解析と描画
- SVG 保存
- PNG 保存
- 位置リセット
- ズームイン/アウト
- ビューリセット
- ノードドラッグ
- コンポーネント数/ノード数
- コンポーネント表
- レイアウト方式選択

## 4. 現行アーキテクチャ

```text
SPICE text
  -> parser.js
  -> structural circuit + scoped subcircuit model
  -> parameter-engine.js
  -> parameter-integration.js
       -> resolved top-level values
       -> X instance parameter bindings
       -> recursive elaboration data
  -> graph-utils.js
  -> schematic-layout.js
  -> schematic-routing.js
  -> obstacle-router.js
  -> net-trunk.js
  -> app.js
  -> obstacle-routing-integration.js
  -> net-trunk-integration.js
  -> controlled-source-integration.js
  -> subcircuit-integration.js
  -> SVG renderer
```

補助系:

- `components.js`: 基本 SVG 部品記号
- `device-symbols.js`: BJT/MOS 等のデバイス記号
- `manual-layout.js`: 手動配置支援
- `layout-engine.js`: schematic 以外のレイアウトを含むディスパッチ

Legacy 4.0 の `main.js`、`force-layout.js`、`grid-layout.js`、`library-layout.js` は現行ツリーから削除済み。Git 履歴から参照できる。

## 5. パーサ仕様

### 5.1 論理行

- CRLF/CR を LF に正規化する。
- 空行は無視する。
- 行頭 `*` のコメント行は無視する。
- 行頭 `+` は直前の論理行への continuation として連結する。
- 前行なしの continuation は `SpiceParseError` とする。

現状、一般的な inline comment の完全処理は実装していない。

### 5.2 戻り値

`parseSpiceNetlist()` は概ね以下を返す。

```text
components
nodes
directives
models
subcircuits
warnings
logicalLines
```

部品は `pins` を正規化された電気端子辞書として持つ。レイアウト/描画側は可能な限り raw token の位置ではなく `pins` と意味情報を参照する。

### 5.3 対応部品

専用意味処理を持つ部品:

- `R`: resistor、2端子
- `C`: capacitor、2端子
- `L`: inductor、2端子
- `V`: independent voltage source、2端子
- `I`: independent current source、2端子
- `D`: diode、A/K
- `Q`: BJT、C/B/E、必要に応じて substrate
- `M`: MOSFET、D/G/S/B
- `E`: linear VCVS
- `F`: linear CCCS
- `G`: linear VCCS
- `H`: linear CCVS
- `X`: subcircuit instance

それ以外の element type は現状 generic two-terminal element として扱い、`GENERIC_ELEMENT` 警告を出す。

重要: generic fallback は「本来多端子の未知デバイスを正しく理解した」ことを意味しない。B/J/K/S/W/T 等の追加デバイスファミリは個別実装が必要である。

## 6. モデルと半導体端子

`.MODEL` はスコープ内モデルとして保持し、モデル名と model type を解釈する。

BJT:

- 通常形 `Qname C B E MODEL ...`
- 宣言済みモデルを用いた optional substrate 形を識別
- NPN/PNP subtype を `.MODEL` から取得
- model name を電気ノードとして登録しない

MOSFET:

- `Mname D G S B MODEL ...`
- NMOS/PMOS subtype を `.MODEL` から取得
- bulk を独立した実端子として保持
- model name を電気ノードとして登録しない

モデルパラメータ自体の完全な SPICE 意味解析やシミュレーション利用は現時点の対象外である。

## 7. 独立電源

`V`/`I` は値を単一 token に切り詰めず、後続 source expression 全体を保持する。

例:

```spice
V1 1 0 DC 5V
V2 in 0 PULSE(0 1 0 1n 1n 5n 10n)
```

`DC 5V` や `PULSE(...)` を source expression として保持する。

schematic layout では ground-referenced の DC 電圧源を power rail 候補として扱う。`SIN`、`PULSE`、`PWL`、`AC` 等は信号源として扱い、power rail にはしない。

電源記号の正極は第1電気端子、負極は第2電気端子に対応する。電流源の矢印は第1端子から第2端子への正電流方向を示し、値が負の場合も基準方向は変えない。上下反転・斜め配置では実端子間の方向ベクトルを使う。ラベルは回転させない。

## 8. 線形制御電源 E/F/G/H

### E: VCVS

canonical linear form を4電気端子として扱う。

```text
P, N, CP, CN
```

### G: VCCS

canonical linear form を4電気端子として扱う。

```text
P, N, CP, CN
```

### F: CCCS

出力の `P/N` のみが実電気端子である。

制御元 voltage-source name は `controlSource` メタデータとして保持し、偽ノードとして登録しない。

### H: CCVS

F と同様、出力 `P/N` のみを電気端子として扱い、制御元 voltage-source name はメタデータとする。

### behavioral/advanced E/G

`VALUE`、`POLY`、`LAPLACE`、`TABLE` 等の advanced form は現時点で完全対応しない。

- 出力端子のみ保持
- fabricated control node を作らない
- `DEPENDENT_SOURCE_ADVANCED_UNSUPPORTED` 警告を出す
- 元の式を保持する

描画では E/F/G/H を diamond symbol として表現し、voltage-output/current-output を区別する。

## 9. .SUBCKT / .ENDS / X

`.SUBCKT`/`.ENDS` は明示的な parser scope を作る。

サブ回路定義は以下を保持する。

- name
- formal ports
- default parameter tokens
- local directives
- local models
- nested subcircuits
- local components
- local nodes

サブ回路内部部品/ローカルノードは top-level circuit へ漏らさない。

ローカル `.MODEL` はトップレベルへ漏らさず、nested subcircuit からは enclosing scope のモデルを参照できる。

`X` instance:

- visible subcircuit definition を名前解決する
- actual net と formal port を対応付ける
- subcircuit name を電気ノード化しない
- unresolved definition は `SUBCKT_UNRESOLVED`
- port count mismatch は `SUBCKT_PORT_COUNT_MISMATCH`

描画のデフォルトは collapsed structural view であり、X instance を1個の multi-terminal block として表示する。

内部を展開した flat data は parameter/elaboration 層に別途保持する。

## 10. .PARAM と式評価

`.PARAM` は専用 parameter engine で処理する。

対応:

- engineering suffix
- `+ - * / ^`
- parentheses
- parameter reference
- brace expression
- declaration-order resolution

例:

```spice
.PARAM base=10k twice={base * 2}
R1 in out {twice}
```

トップレベルでは解決済み値を component value/source expression へ代入する。

サブ回路では概念的に以下の順で環境を構成する。

```text
caller scope
  -> .SUBCKT defaults
  -> X instance overrides
  -> local .PARAM declarations
```

X instance は `parameterBindings` を持つ。

再帰 elaboration では:

- hierarchical component ID を生成
- formal port を actual net に写像
- local node を hierarchical local-node name に変換
- ground `0` は共有

例:

```text
XTOP/XINNER/R1
XU:nlocal
```

未対応式は JavaScript `eval` 等で推測実行しない。

- 元文字列を保持
- `PARAM_EXPRESSION_UNSUPPORTED`
- `PARAM_SUBSTITUTION_UNRESOLVED`

等の警告を出す。

現時点では `sqrt()` 等の一般 SPICE 関数、より複雑な behavioral expression の互換性は未完成である。

## 11. schematic layout

デフォルトレイアウトは `schematic`。

基本方針:

- GND を下側 rail に置く。
- ground-referenced DC voltage source の power net を上側 rail に置く。
- 信号ノードを左から右の level に配置する。
- 2端子部品を原則水平/垂直にする。
- parallel component は別 lane に分離する。
- BJT/MOS/制御電源/X 等の多端子デバイスは固定 pin anchor を使う。

代替レイアウト:

- force
- grid
- manual
- D3
- dagre
- ELK

これらは補助/比較用であり、現行の主系は schematic layout である。

## 12. 直交配線と障害物回避

`obstacle-router.js` は component bounding box を clearance 分拡張し、その周囲で orthogonal route を探索する。

方針:

- 部品と clearance の回避を探索する。端点が他部品内にある場合など、全経路での非侵入は保証できない。
- 既存の different-net wire は最初 hard keepout として扱う。
- 経路がない場合、交差を高コスト fallback として許容する。
- same-net の共有は許容する。
- 同方向の collinear segment は圧縮し、連続重複点を除去する。折り返しは保持する。
- 部品制約違反を伴う fallback は橙色破線で表示し、画面に件数を示す。
- 探索は方向を状態に含む Dijkstra。安定 min-heap、行列別の頂点索引、直線の早期判定を使用する。
- 端子から owner geometry box の最近傍境界へ escape lead を出し、その先では owner 本体も回避する。owner box は記号の周囲に余白を持つため追加 clearance を重ねない。
- 非 rail ノードの接続点が部品内にある場合は近傍の空き座標へ移す。部品配置の基準 `nodePositions` は変更せず、描画用 hub と分離する。

生成 wire は SVG 上で概ね以下のメタデータを持つ。

```text
class="schematic-wire"
data-owner
data-net
```

## 13. multi-terminal net trunk

rail 以外で3端子以上を持つネットは、独立した長い hub wire 群ではなく共有 trunk + branch として計画できる。

`net-trunk.js` は候補ごとに以下を評価する。

- terminal spread
- branch total length
- trunk length
- displacement
- obstacle clearance
- crossing cost

trunk は horizontal/vertical から選択する。

高接続数ネットを優先して計画し、既存 different-net trunk との交差を可能な範囲で避ける。

各 terminal から最寄り trunk projection までは既存 obstacle router を使う。

branch/trunk intersection には junction dot を描く。

SVG trunk は概ね以下を持つ。

```text
class="schematic-trunk"
data-kind="trunk"
data-net
data-owner
```

## 14. 描画と診断情報

ブラウザ実行後、テスト/デバッグ用に以下を window へ公開する。

- `window.lastSpiceParseResult`
- `window.lastSchematicLayout`
- `window.lastSchematicGeometry`
- `window.lastSchematicRoutingStats`
- `window.lastSchematicTrunks`

`lastSchematicGeometry.hubs` は描画に使う接続点を示す。`lastSchematicRoutingStats` の `obstructedRoutes`、`obstacleViolations`、`obstructedConnections` は回避制約違反の件数と対象部品を示す。件数は全ての視覚的誤接続を数えるものではない。owner の短い pin lead は侵入を許容する。rail は現在の検出範囲に含まれていない。

ズーム・パン・ビューリセットは既存 SVG グループの transform のみ変更し、経路計算と DOM 再構築を行わない。部品や配置を変更した場合は再計算する。

これらは parser/model/layout/routing の回帰テストと、描画不具合の局所化に利用する。

## 15. 重要な不変条件

今後の実装でも次を破らない。

1. model name を電気ノードにしない。
2. F/H の control source name を電気ノードにしない。
3. subcircuit name を電気ノードにしない。
4. subcircuit-local node/model/component を top-level へ漏らさない。
5. 未対応構文を「それらしいノード」として捏造しない。
6. unsupported expression は元文字列を保持し warning を出す。
7. active runtime は raw SPICE token 位置への依存を増やさず、正規化 model を経由する。
8. schematic wire は直交 segment を基本とする。
9. simulation 機能を追加する場合も visualization/parser model と別レイヤーにする。

## 16. 現時点の主な非対応/制限

- 完全な SPICE dialect lexer/parser ではない。
- inline comment の完全対応なし。
- `.INCLUDE` 等の外部ファイル解決なし。
- `.IF` 等の条件付きネットリスト処理なし。
- `.FUNC` と一般関数式の広範な評価なし。
- advanced behavioral E/G の完全意味解析なし。
- B/J/K/S/W/T 等の device family 専用意味処理なし。
- generic fallback が本来多端子の未知デバイスを正しく表す保証なし。
- X のデフォルト表示は collapsed。expanded schematic UI は未実装。
- 元の回路図の向き/座標を復元することはできない。
- 電源方向は修正済み。BJT の substrate 表現など symbol standardization は改善余地あり。
- 部品同士・ラベル同士の衝突は未解消。非 rail hub の退避は部品同士の重なりを解決しない。
- routing は最適解保証ではなく heuristic。混雑時には crossing fallback があり得る。
- simulation backend/ngspice integration なし。

## 17. 互換性方針

Legacy 4.0 の既知バグとの互換性より、正しい SPICE 端子意味と正規化データモデルを優先する。

既存挙動を変える場合は、Legacy の loose global object に戻すのではなく parser/model/layout/rendering の層分離を維持する。

