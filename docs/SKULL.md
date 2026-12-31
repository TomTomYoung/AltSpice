# 頭蓋骨22点の原図と照合

[人体設計で頭蓋を開く](../anatomy.html#skull)　[実物CT・旧版・新版を比べる](../skull-comparison.html)

頭蓋骨22点は脳頭蓋8点と顔面頭蓋14点です。歯32本と耳小骨は別の部品です。左右の対を含め、22個の原形、付着点と変形を個別に保持します。各骨の従来の寸法に局所厚・稜線の起伏・窪みの深さを加え、計282項目にしました。頭部の共通調整は別に7項目あります。

## 断面図を使う

「頭蓋」の一覧から骨を選び、「部品図を開く」で投影図、「局所断面図」で骨板・稜線・窪みを通る3断面を表示します。断面は編集後の三角形を切断し、選択した骨の所属座標系で作図します。頭部の左は +X、上は +Y、前は +Z です。下顎は開口に追従する座標系です。

緑の十字は各断面の基準点です。Aの線は指定軸と断面の交点を順に組み合わせ、区間の中心が基準点に最も近い骨内区間を示します。区間の長さは測定方向を固定した弦長です。板に斜めに当たる部分や内部まで連続する部分では、皮質骨の厚さと大きく異なります。局所厚はこの付近を変形する倍率です。稜線と窪みは局所の変位量です。旧版からの設定にも公称値があり、寸法の実測は現在の図面で確認してください。

図面から「書き出し」で SVG、DXF、CAD JSON を保存できます。CAD JSON の緑の設定値を製図で変更して保存し、「単独で編集」から同じ骨の「図面から反映」で読み込みます。任意の線を動かして立体化する機能はありません。旧版の CAD JSON は従来の設定を読み込み、追加の3項目は初期値になります。

## 原形の作り方

- [BodyParts3D の配布版](https://github.com/Kevin-Mattheus-Moerman/BodyParts3D/tree/2c83c698788cff57f6317bddcf712e7acfbea7d8/assets/BodyParts3D_data/stl)から22個の骨別STLを用いました。人体アトラスの解剖モデルで、全骨を同一の生CTから再抽出した記録ではありません。各図面に FMA 番号を記載しています。
- 軸を変換し、既存の頸部・顎関節・歯の設計に合わせて寸法を調整しました。骨別に0.15〜0.58 mmの格子で断面を取り、骨の内外を判定して微細な隙間を処理し、等値面を再構成しました。間隔は作図用の格子幅であり、原資料の分解能や寸法精度を表しません。
- 側頭骨の外耳道、篩板の小孔、鼻骨孔、頬骨顔面孔、眼窩下孔、大口蓋孔、オトガイ孔には近似した開口を加えました。上下顎の歯槽部は AltSpice の標準歯根軸に合わせて補い、歯の周囲を滑らかにしました。歯根膜の外周と骨を節点共有させたモデルではありません。
- 各骨で主成分を残して平滑化し、接続関係を保って面数を削減しました。頂点座標を0.002 mm刻みで格納し、有向辺と対向辺の対応、重複辺、面積ゼロの面を検査します。特に薄い板、小孔、骨内の空洞や縫合の微細な入り組みには簡略化があります。極端な変形の組み合わせで隣接骨との隙間や重なりが生じる可能性があります。
- 各骨の局所変形は標準形状に対して評価し、原図の断面補正、頭部共通の輪郭制御と位置姿勢を反映します。左右の非対称を残しているため、咬筋や頸部の実際の付着点、左右の咬合荷重に差が出ます。対称性の数値検査には別途、正負の側方移動で対応する咬筋を鏡映した試験を用います。

## 独立したCTとの比較

[exanvub の標本122](https://github.com/exanvub/supraorbital-greateroccipital-nerves/blob/b132e278c79e4ce2299058da73efdbca56ce4c31/3D-models/model-122/Segmentation_122.stl) はCTから抽出済みの骨表面です。旧版は 3a963be、新版は標準形状の22点と歯32本です。各立体を外接箱の中心に置き、高さを532画素にそろえ、正面・側面・斜め45°に平行投影しました。骨の上下方向を含む比率を保ち、標識点に合わせて変形する処理はしていません。

高さを100とし、頭頂から10〜60%の各行で投影幅とCTの幅の絶対差を平均すると、正面は2.78から1.87、側面は11.39から4.14、斜めは9.02から4.56に変わりました。頭頂から90%の位置における正面の幅はCT 33.8、旧版51.7、新版34.4です。測定時だけ400画素以下の孤立成分を除きました。CTの頸椎が重なる下部は3方向の集計から除外しました。

個体差や姿勢の違いのほか、CTの薄い部分には欠損があります。額・後頭部の奥行き、眼窩の縁、鼻根、歯列と下顎の側面には差が残ります。投影幅の差は形状比較の参考値です。内部の厚さ、骨の接合、FEMの実測精度を保証しません。医療・診断・治療計画には使用できません。

## 再生成

作業フォルダに cran-ref と baked を作り、上記の STL を FMA 番号だけのファイル名で cran-ref に置きます。対応番号は tools/skull/bake.py の names です。同じフォルダに tools/skull/sockets.json をコピーします。Python、NumPy、SciPy、VTK 9.3.1、Node.js、C++コンパイラを使用します。以下の ROOT はこのリポジトリ、OLD は旧版のルートを指す絶対パスです。

```sh
python "$ROOT/tools/skull/bake.py"
python "$ROOT/tools/skull/pack.py"
node "$ROOT/tools/bone-drawings.js" --skull
```

初期状態の空の出力先を使ってください。図面の出力先には標準設計、検索用の目録、44枚ずつの SVG と CAD JSON ができます。図集から開く AltSpice-Anatomy.html は tools/standalone.js --anatomy で作れます。

比較用の STL を cran-ref/CT122.stl として配置し、次を実行します。画像と測定行は skull-projections.js に入ります。

```sh
WORK="$PWD"
(cd "$OLD" && node "$ROOT/tools/skull/reference.js" "$WORK/oldobj.json")
(cd "$ROOT" && node tools/skull/reference.js "$WORK/lateobj.json")
c++ -O3 -shared -fPIC "$ROOT/tools/skull/depth.cpp" -o depth.so
python "$ROOT/tools/skull/compare.py"
```

## 出典と利用条件

BodyParts3D, (c) The Database Center for Life Science licensed under [CC Attribution-Share Alike 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/). 配布版の条件に従い、加工した骨の座標、これに由来する図面・投影画像にも同条件を適用します。実装コードとは区別しています。

[提供元の現行表記](https://dbarchive.biosciencedbc.jp/jp/bodyparts3d/lic.html)　BodyParts3D © ライフサイエンス統合データベースセンター licensed under CC表示 4.0 国際。[データベース](https://doi.org/10.18908/lsdba.nbdc00837-000)　[Mitsuhashi et al., BodyParts3D, 2009](https://doi.org/10.1093/nar/gkn613)

比較用の標本122のみ　[exanvub, supraorbital-greateroccipital-nerves](https://github.com/exanvub/supraorbital-greateroccipital-nerves) のCT由来STLを比較用に再投影しました。以下はこの資料の利用条件です。

MIT License · Copyright (c) exanvub, supraorbital-greateroccipital-nerves contributors.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions.

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
