# レンダリング監査・修正記録

確認日: 2026-09-08

基準: master `77d13226a70aa38bd396023528cfe52ded5aebf8`

この監査は [PR #2](https://github.com/TomTomYoung/Spice/pull/2) で統合した時点の記録です。以下の未解消項目や次の作業は当時のものです。並列 BJT などを再検証した結果は [現行の検証結果](PROGRESS.md) にあります。

## 結果

正規化 parser/model の分離は維持できている。一方、描画については「テストが成功した」ことと「回路図を誤読せず読める」ことの間に不足があった。極性、端子接続、座標変換、画面サイズ、経路失敗の扱いを修正した。密集回路の配置・交差・ラベル問題は残る。

PR #1 は既に master へ統合済みで、基準コミットの [Actions run #121](https://github.com/TomTomYoung/Spice/actions/runs/34192525776) は成功。旧 docs の「master は Legacy」「PR #1 は Draft」は更新した。

## 修正した問題

| 問題 | 原因・影響 | 変更 |
| --- | --- | --- |
| 電源の極性が逆に見える | 配置は端子順に合わせて反転するが、V/F/H の記号は上側固定。グラフ表示では斜め接続にも追従しない | P→N の単位方向ベクトルで極性、矢印、制御電源のリードを描く |
| I/F/G の正電流方向が逆 | 上の P から下の N に接続しているのに矢印は上向き | 正電流の矢印を P→N に統一。負値でも基準矢印は変えない |
| ダイオードのリードが本体につながらない | リード端は中心±20、本体端は中心±5。両側に15の隙間 | リード端を本体と cathode bar に接続 |
| 回転した部品のラベルが離れる | 部品の第1端子を中心に文字を逆回転 | 部品の中央を中心に逆回転し、縦置きは横に配置 |
| 電源が多いと GND より下・画面外に信号ノードが出る | 信号領域の上端は rail 数を考慮するが、SVG 高さは固定の上余白を使用 | 上端と高さの計算を同じ rail 数から行う |
| X ブロック内に接続ノードが埋まる | symbol center の計算と非 rail net の配線 hub が同じ座標を使用 | 描画用 hub を部品 keepout の外へ退避。配置基準、電気トポロジーは保持 |
| owner 部品の下に配線が隠れる | 接続先の部品全体が障害物から除外される | 端子から owner の外へ短い escape lead を作り、その先は owner 本体も回避 |
| ズーム・パンが重い | 全操作で SVG を捨て、配置情報と全配線を再構築 | 表示変更では既存の最外 SVG group の transform だけを更新 |
| 経路探索の余分な計算 | キューの各取出しで全体 sort、行・列ごとに全頂点を filter | 安定 min-heap と行列索引へ変更。安全な直線は探索前に確定 |
| 探索失敗を通常配線として表示 | fallbackOrthogonal が障害物に当たる候補も返す。元の画面では識別不能 | 違反を数えて橙色破線と画面警告で表示し、対象部品も診断に保持 |
| path 圧縮が折り返しを消す | 同一軸の segment を方向に関係なく圧縮 | 連続重複点を除去し、同方向だけ圧縮 |

電流方向の基準は [ngspice User's Manual](https://ngspice.sourceforge.io/docs/ngspice-html-manual/manual.xhtml) の independent sources / linear dependent sources に合わせた。正電流は最初の正側端子から負側端子へ流れるものとして表現する。

## アルゴリズムの評価

### 配置

`schematic-layout.js` は電源分類、無向接続グラフの BFS によるレベル分け、列配置を行う。`schematic-routing.js` は二端子部品の中心・向き・並列 lane、多端子部品の平均座標を求める。

小規模な信号の流れには使えるが、BFS は電気的な信号方向を理解しているわけではない。多端子部品の centroid と固定間隔だけでは、別部品との非重複を保証しない。多電源時の高さと hub 埋没は修正したが、部品配置の衝突解消は独立した残件。

描画 hub の退避は、元の点を通る水平・垂直方向に部品 keepout 境界候補を作り、全 keepout の外にある最短 Manhattan 距離の候補を選ぶ局所 heuristic。部品配置や raw parser model を変更しない。描画 hub 自体の全体最適化・label collision は対象外。

### 経路探索

`obstacle-router.js` は障害物境界・端点等から X/Y 座標を列挙し、その直積から visibility graph を構成する。探索状態は `(vertex, incoming direction)` なので、曲がりのコストを失わずに Dijkstra を行える。

端子が owner の geometry box 内にある場合は、最近傍の box 境界へ短い escape lead を出す。main route は owner box も回避する。owner box 自体が記号・リード周囲の余白を含むため、owner に追加 clearance は重ねない。他部品には clearance を加える。escape lead が他部品を貫く場合も警告する。

通常は異なるネットの既存線を幅のある障害物にする。到達できないときは交差・重なりを加点する探索へ緩和し、それでも到達できなければ直交 fallback を返す。

今回の min-heap は同コスト時の挿入順を保持する。探索キューの push/pop は O(log Q)。行列索引により各行列で全頂点を再走査しない。ただし X/Y 座標の直積、頂点ごとの全障害物チェック、edge ごとの既存配線チェックは残っている。巨大な回路へのスケーラビリティは未保証。

### 幹線

`net-trunk.js` は3端子以上の非 rail net に対して水平/垂直の幹線候補を評価し、高接続数の net から予約する。主なコストは幹線長、枝の推定 Manhattan 長、元ノードからの変位、向き、交差。

枝の実際の迂回経路を評価して幹線を再選択する処理はない。固定 lane 候補の外により良い解があっても拾えない。今回この目的関数・順序は変更していない。

## 残る問題と次の改善

| 優先度 | 問題・根拠 | 次の対応 |
| --- | --- | --- |
| P1 | 部品同士の重なり。下記の3並列BJTで再現し、端子が他部品の keepout 内に入る | bounding box 非重複を配置段階で解決する。必要な viewport も再計算 |
| P2 | escape の方向を最近傍の box 境界から推定している | 各 symbol の pin metadata に outward direction を明記し、固定された approach を検証する |
| P1 | rail が `schematicRoutedSegments` に予約されず、rail 横断が診断に入らない | 他 net の rail を予約し、接続点と単なる横断を区別 |
| P1 | 異なるネットの線が同じ端点を共有すると crossing 判定が null。線の重なり・T字接触・単純交差の描き分けも不十分 | net identity を含めた接続検証と接触・交差マーカー。same-net 接続は維持 |
| P2 | ラベルの重なり。標準サンプルの R2/C1 周辺にも残る | 文字列寸法を含めた候補配置・label-aware keepout |
| P2 | BJT optional substrate の anchor はあるが、それに対応する記号の接続表現がない。MOS 等も規格別の描き分けは未整備 | 端子ごとの symbol contract と参照図付き検証 |
| P2 | router の直積グラフとネット順依存 | 空間索引、探索範囲の制限、局所 rip-up/reroute。品質と時間を実測して導入 |
| P2 | parse warnings は console のみ。未対応素子の警告を利用者が見落とす | 構造化 warning の UI 表示を別変更で実装 |

`obstructedRoutes === 0` でも、これら全てが解消済みとは限らない。今回の診断は router の障害物制約違反と、escape lead が他部品に侵入したかを示す。owner に入る本来の pin lead は違反に数えない。

## 再現例

### 上下が反転する電圧源

```spice
V1 0 out 5
R1 out 0 1k
```

GND 側が正側である。修正前は上の out 側に正極が描かれていた。修正後は下の GND 側に正極を表示する。

### 2端子 X の hub 埋没（修正済み）

```spice
.SUBCKT CELL in out
R1 in out 1k
.ENDS CELL
V1 in 0 5
X1 in out CELL
R1 out 0 1k
```

修正前の out hub は X1 内部にあり、R1 への配線がブロックを貫通した。描画 hub を退避後は obstacle fallback 0、crossing 0。

### 密集配置（未解消）

```spice
.MODEL QN NPN
V1 vcc 0 5
R1 vcc out 1k
R2 base 0 10k
Q1 out base 0 QN
Q2 out base 0 QN
Q3 out base 0 QN
```

BJT が同じ近傍へ配置され、電源とも重なる。今回のテストではこの制約違反を画面で識別できることを検証する。回路が読みやすくなったことを保証するテストではない。

### 多電源

`V0 p0 0 5` / `R0 p0 out 1k` から添字11まで12組を入力する。

修正前は高さ520、最終電源rail y=510、信号 out y=599、GND y=472。修正後は高さ799、out y=651.5、GND y=751 となり、全電源rail→信号→GND の上下順と表示領域を確保する。

## 検証

- 既存9テストファイルは基準コードで成功。
- 今回は `tests/rendering-regression.test.js` を加えた計10ファイル、全 active JavaScript の syntax、`git diff --check` を確認。
- 新規 DOM 回帰は index.html の実際のローカル script 順を読む harness を使用。V/I/制御電源の反転・水平描画、ダイオード接続、ラベル位置、hub 退避、失敗表示、ビュー変更で SVG node/routing state が保持されることを検証。
- Node.js 24.19.0 / jsdom 24.1.3 でローカル確認。GitHub CI は Node.js 22。
- デフォルトサンプル、E/F/G/H、X/.PARAM、密集BJTを jsdom で描画し、生成 SVG を画像化して確認。
- 実ブラウザでは localhost と共有 HTML を開く操作が環境の URL 制限で拒否された。実ブラウザの描画・SVG/PNG ダウンロード・手動ドラッグ/ホイールの確認は未実施。
- 既存の export 実装は変更していない。画像化による確認を、ブラウザの PNG export 検証と同一視しない。

性能の補助測定は基準の router と修正後を同じ Node プロセスで比較した。乱数 seed=4821 の24障害物ケースで経路座標は24/24一致し、交差・fallback とも0。測定例は約83ms→73ms。障害物20個が直線の外にある20経路では約68ms→0.35ms。単発の小規模測定であり、実ブラウザ全体の速度や大回路の上限を保証しない。

## 次の担当への指示

1. 修正 PR の最新 CI を確認し、上記の実ブラウザ項目を検証する。
2. 密集例の component box 同士の重なりを解消する。
3. pin の outward direction を明文化し、rail の予約と交差診断を拡張する。
4. label collision を改善する。
5. expanded X はこれらとは別の機能変更として進める。
