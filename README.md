# AltSpice 回路図と製図

部品を配置して配線すると SPICE ネットリストを生成できます。既存のネットリストを読み込み、部品や配線の接続先を調べることもできます。「回路計算」を押すと、ngspice で電圧・電流・波形を計算できます。

[アルちゃんの定番回路図鑑](https://tomtomyoung.github.io/tools/circuits/) では、16回路のつなぎ方を図で追い、部品値を変えて結果を見比べられます。[RC の充放電](https://tomtomyoung.github.io/tools/circuits/#charge/1) や [ブリッジ全波整流](https://tomtomyoung.github.io/tools/circuits/#full/1) から試せます。選んだ回路はそのまま AltSpice で編集・再計算できます。

[ぜんまい実験](https://tomtomyoung.github.io/library/engineering/spring.html) では、巻き角、接触位置、トルクと解放後の運動を調べられます。3D設計の「ぜんまいを追加」から同じ標準形状を押し出し部品として追加できます。[仮定と再計算手順](docs/SPRING.md)

![付属の2段RCフィルタをSVG保存した例](docs/rc-filter.svg)

[機械とものづくりの教室](https://tomtomyoung.github.io/library/engineering/) に、鍵、ねじ・歯車、ぜんまい、時計の動力学、服飾史の教材をまとめています。教材はアルちゃんの資料室で読み、部品や図面の編集は AltSpice で続けられます。

## 発生の3Dシミュレーション

[ショウジョウバエの発生と孵化](embryo.html) では、受精から4時間の核移動・発現・細胞化・組織変形を計算し、結果を胚帯の伸縮、背側閉鎖、運動、孵化の近似計算に引き継ぎます。設定を変えると工程ごとの変化と文献値との差を確認できます。水色が計算、黄が実測由来、紫が仮定です。[計算の範囲と検証方法](docs/EMBRYO.md)

[後期胚の器官形成を実測と比べる](embryo-morphometry/index.html) では、標準条件の形と改良版の形を顕微鏡像や計測曲線に重ねて比較します。胚帯短縮、背側閉鎖、中腸、気管の4工程を収録しました。[計算コード・測定条件・残った誤差](embryo-morphometry/README.md)

## 人体設計

[人体設計](anatomy.html) は骨206点、筋頭・筋束を含む主要な筋104点、永久歯32本、歯根膜32点を組み立てた作図用の模式モデルです。[歯根膜FEM](anatomy.html#fem) では、噛み合わせを変えて各歯の傾斜方向と角度、膜内部の三次元応力を比較できます。[咬合力](anatomy.html#bite) では左右の咬筋の活動率を変えて、歯ごとの荷重・沈下量や接触圧を確認できます。[歯列](anatomy.html#teeth) では親知らずを含む各歯の部品図を編集し、下顎を開閉して対合歯との隙間を確認できます。「姿勢」で左肘を曲げ、「寸法」で上腕長を変えると、腕の先と筋の両端が追従します。「骨形状」で大腿骨の頸体角や寛骨の閉鎖孔幅などを変更し、「初期輪郭」で変更前の輪郭を重ねられます。「部品図を開く」で各骨の三面図と寸法表を表示し、「図面から反映」で製図の設定値を取り込めます。「断面図」で原図を調整し、「接続」で筋の付着点を編集できます。[操作・設計と検証範囲](docs/ANATOMY.md)

[骨・筋の端部](anatomy.html#ends) から関節面・縁など605部位と、筋の起始・停止208面に移動できます。端部図、骨と腱、付着外周、代表腱束を切り替えて確認できます。

[骨筋FEM](anatomy.html#body-fem) では骨206点・筋104点の部品別に、変位と傾き、三次元応力、付着面を通じた筋から骨への反力を比較できます。全身の関節接触は扱いません。[手順、検証結果と分割による差](docs/ANATOMY.md#骨筋fem) を参照してください。

## 3D設計

[3D設計を開く](https://tomtomyoung.github.io/AltSpice/#solid) と、断面から立体を作り、寸法や材質を変更できます。「寸法付き作例」でアーム機構や豆腐の落下試験も開けます。[モデルの作り方](docs/SOLID.md)

「寸法付き作例 → 光る傘」で下ろくろを上下にドラッグすると、親骨と受骨が連動します。四節リンク、スライダクランクも操作できます。[開閉機構の使い方と検証記録](docs/LINKAGE.md)

## 寸法入りの図面を描く

**製図** を開くと、回路から独立した用紙で直線・円弧・ベジェ・寸法・注記を編集できます。**長傘の図面** で開いた幅や親骨の本数を、**部品の三面図** で穴径などを変えてください。作例を個別の図形に分解して編集することもできます。

[製図ガイド](docs/CAD.md) にスナップ、幾何拘束、複製、加工、レイヤー、再編集用 JSON、DXF、SVG と実寸印刷の使い方をまとめました。長傘を初期画面にする単一ファイルは `node tools/standalone.js --umbrella` で生成できます。

## 計算する、解き方を調べる

[AltSpice を開く](https://tomtomyoung.github.io/AltSpice/) → **回路計算** で、初期の2段 RC 回路の周波数応答を表示します。そのまま **独自計算・学習** を押すと、同じ回路を JavaScript で解き、選択した測定点の差、部品別の式、行列、消去と代入の手順を表示します。

直流動作点、直流掃引、交流周波数応答、過渡応答に対応しています。[計算の仕組み](https://tomtomyoung.github.io/tools/circuits/calculation/) と [実装・対応範囲](docs/SIMULATION.md) に分圧、RC の充放電、ダイオードを例にした説明があります。ngspice の初回取得には通信が必要です。計算はブラウザ内で行います。

## 回路図からネットリストを作る

[回路を作る](https://tomtomyoung.github.io/AltSpice/#draw) で電源、抵抗、GND などを置き、端子の丸を2つ選びます。接続と値はその場でネットリストに反映されます。「.cir 保存」で SPICE 原文、「図面保存」で再編集用の JSON を保存します。

[作図ガイド](docs/BUILDER.md) では分圧回路の作成、分岐、端子順、外部シミュレータ用の .OP、既存の原文の取り込みを説明します。

## 起動

[ブラウザで AltSpice を開く](https://tomtomyoung.github.io/AltSpice/)と、2段 RC フィルタの回路図が表示されます。

オフラインで使う場合は、GitHub の **Code → Download ZIP** から取得したフォルダを展開し、直下の [index.html](index.html) を Chrome または Edge で開きます。ファイルを直接開けます。標準機能にはサーバーもパッケージのインストールも不要です。

単一ファイルで持ち運ぶ場合は、Node.js のある環境でリポジトリ直下から次を実行します。

```sh
node tools/standalone.js
```

現在のディレクトリに `Spice.html` ができます。同名のファイルがある場合は上書きせずに停止します。標準の回路図、力指向、グリッド、手動配置はオフラインで使えます。独自計算も同梱しています。ngspice や「外部ライブラリ」を使う場合は、それぞれ選択時に CDN から読み込みます。

## まず試すこと

1. 起動時に上の回路が開きます。図の **MID** を選ぶと、同じネットに接続された R1、C1、R2 が強調されます。
2. **R2** を選び、図の下の **5 行目** を押します。`2.2k` を `4.7k` に変えて **Ctrl + Enter** で描き直します。
3. **C1** を横にドラッグします。離すと端子の位置に合わせて配線が引き直されます。矢印ボタンで移動を取り消せます。
4. **SVG** または **PNG** を押します。拡大中でも図全体を保存できます。編集したネットリストは **原文保存** から別に保存します。

## 図面に記号を追加する

**＋ 記号** から回路・計装・配管・空調・建築・製図など14分類284点を図面注記として置けます。既存の R・C・L・D は選択時に表示記号を変更できます。[操作と保存範囲](docs/SYMBOLS.md)を参照してください。

## 資料

- [操作ガイド](docs/GUIDE.md) で、サブ回路の展開、警告の読み方、保存範囲を確認できます。
- [対応構文と内部仕様](docs/SPECIFICATION.md) に、端子の順序、式の評価、配線の判定条件をまとめています。
- [検証結果と残る制約](docs/PROGRESS.md) には、改修前後の比較と再現手順があります。
- [開発とテスト](docs/HANDOFF.md) に、変更箇所と回帰試験の実行方法があります。
- [資料一覧](docs/README.md) から過去の監査記録を参照できます。

## 鍵と錠の歴史

[鍵と錠の歴史・全10章](https://tomtomyoung.github.io/library/engineering/locks.html) は「3D設計」から開けます。木のピン錠、ローマの滑り鍵、海老錠、鑰と閂、ウォード錠、バロンの錠は、動く断面図と3Dで開く条件を比較できます。今の姿勢を製図や3D設計に渡して編集できます。カード錠とスマートロックは原理図です。[各章と検証方法](docs/LOCKS.md)

[施錠と解錠の動力学試験](https://tomtomyoung.github.io/library/engineering/locks.html#test01) では、前半6章の元図と修正案を比較します。03〜06 の改修 C では、海老錠の摩擦、鑰と閂・ウォード錠の保持、バロンの錠の一本鍵による駆動を試せます。摩擦係数、操作力、保持試験の荷重を変えて再計算し、部品ごとの接触履歴をCSVで保存できます。[計算条件と試験結果](docs/LOCK-DYNAMICS.md)

[07 ピンシリンダー錠](https://tomtomyoung.github.io/library/engineering/locks.html#test07) と [08 ディンプルキー](https://tomtomyoung.github.io/library/engineering/locks.html#test08) は独自設計の拡大模型です。切り欠き・くぼみからピンとばね、内筒、偏心ピン、閂まで動きを追えます。寸法入りの組立図、編集用 JSON、半断面 GLB、接触履歴を保存できます。[設計と30件の試験](docs/CYLINDERS.md)

## 時計と接触の動力学

[動力学実験室](https://tomtomyoung.github.io/library/engineering/dynamics.html) で CLK-H03B〜H05B の摩擦、駆動トルク、爪軸位置、離脱速度を変え、定常周期、ポアンカレ写像と回復過程を CSV に出せます。[論文と式の解説](https://tomtomyoung.github.io/library/clock-dynamics/) と [3D設計例](https://tomtomyoung.github.io/AltSpice/#solid-clock4) もあります。

- 3D設計の「接触」は部品ごとの凸包に対して GJK / EPA で距離と貫入量を計算します。連続衝突判定は一定の並進・角速度のときの保守的前進法です。穴や歯間を個別に調べる場合は凸部品に分けてください。
- `escapement-map.js` は対称な改訂B専用のイベント駆動解析です。離脱断面に縮約し、接触反力・摩擦を含む運動を積分します。大きな擾乱や任意形状の安定保証には使えません。
- `solid-contact.js` の `step` は接触ごとに接線1方向、反発なし、対角質量行列で最大5接触を扱います。接触状態を列挙し、両側拘束と合わせて解ける一解を返します。`impact` は剛体球と一次元弾性棒の独立した検算例です。

ローカルでは `dynamics.html` を開きます。回帰試験は `node tests/contact.test.js` または `node tests/solid.test.js` で実行できます。

[歯と爪の三次元接触応力解析](https://tomtomyoung.github.io/library/clock-dynamics/#clock-fem) は原寸の改訂Bで計算した結果です。各機種の基準条件で4姿勢を解き、接触付近の分割を6段階に変えています。[再計算コード](https://github.com/TomTomYoung/tomtomyoung.github.io/tree/master/tools/altspice/clocks/fem) から各要素の応力テンソルも出力できます。

## 機械要素実験室

[ねじ・ボルト・ナット・歯車](https://tomtomyoung.github.io/library/engineering/elements.html) で日米の呼び径、断面、製造公差、繰返し荷重での疲労寿命を比較できます。[公開疲労試験](https://tomtomyoung.github.io/library/engineering/elements.html#fatigue) は10資料・47条件を収録し、試験値、図からの概読値、所定回数の疲労強度を区別します。規格適合判定は測定の不確かさと検査記録を区別し、判定結果を JSON に出力できます。S0.3 と 0.30 UNM の比較にも対応します。[計算範囲とテスト](docs/ELEMENTS.md)

## 洋裁・型紙

[洋裁を開く](https://tomtomyoung.github.io/AltSpice/#sewing) または「製図 → 洋裁・型紙」でズボンの前身頃を開きます。選択欄でスカートの半身にも切り替えられます。自分の図面では縫い線を選択してから同じボタンを押します。[操作と計算](docs/SEWING.md)

「上衣・前身頃」「上衣・後身頃」を選ぶとノースリーブの型紙を編集できます。[3D 試着](https://tomtomyoung.github.io/AltSpice/#fitting) で LH-187-Kit の Game から Walk 入りの GLB を読み込むと、長袖シャツとズボンで歩きます。「上衣」と「ボトムス」でノースリーブやスカートに変更できます。上下の布の衝突と同じ布の自己衝突は個別に切り替えられます。人形データは別途必要です。

[立体試着室](https://tomtomyoung.github.io/AltSpice/#couture) は「製図 → 洋裁・型紙 → 立体試着室」からも開けます。LH01-F の寸法を基準にした高精細人形を内蔵しています。顔、手、全身を選び、ドラッグで回転、ホイールで拡大できます。

[服飾の歴史・全18着](https://tomtomyoung.github.io/library/engineering/fashion.html) で、時代ごとの衣服の説明と3D表示を見られます。

[服飾史の歩行・型紙を AltSpice で編集](https://tomtomyoung.github.io/AltSpice/#dress-walk) では、1着につきその場で3周期歩いて次の服に移り、18着目で停止します。「01 から再生」で最初に戻れます。個別に見るときは「年代順に歩く」を外します。「型紙・展開図」で189部品を服ごとに確認して製図へ送れます。型紙は復元用の模式図で縫い代を含みません。GLB は表示中の姿勢を保存します。

人体の22個のカプセルと布の軽量メッシュを使います。人体、布同士、自己衝突は個別に切り替えられます。補正回数は直近の計算ステップでの処理回数で、貫通の残数ではありません。細かいひだや重なった裾は描画面同士が交差することがあります。処理が重い場合は「衣服の高精細表示」を外せます。

単体版は出力先を空のディレクトリにして、そこから `node /path/to/AltSpice/tools/standalone.js --couture` で作成します。WebGL 対応ブラウザーで `AltSpice-HD-Walk.html` を開きます。

`node tests/sewing-history.test.js --walk` で全18着に対して衝突判定を有効にし、1着につき2周期、合計2,592ステップの座標と変位を検査します。短時間の確認では `--walk` を省略できます。

高精細人形はスポーツトップとショートレギンスを常時着用します。「スポーツインナーのみ」で外衣を非表示にできます。上下は人形の表面に一体化しており、型紙の部品選択、物理演算や表示精度の切り替えでは外れません。GLB の人形にも同じ配色が残ります。服飾史の復元部品は従来どおり18着189点です。

## 教材の公開先を更新するとき

5つの教材 HTML は公開サイトでは `learning-location.js` によりアルちゃんの教室へ移動します。URL のクエリと章アンカーは引き継ぎます。ファイルからの起動、localhost、AltSpice の編集画面は移動しません。元の教材本文と計算コードは単体版の生成用にこのリポジトリでも保持しています。

移設先の公開を確認してから、この転送を含む版を公開してください。転送の差分確認は `node tests/learning-location.test.js`、単体版は空の出力先で `node /path/to/AltSpice/tools/standalone.js --locks` です。
