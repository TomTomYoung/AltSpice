// Each date identifies a period, object or patent, not necessarily a first invention.
globalThis.LockHistory = [
  {
    era:'古代', place:'エジプトなど', name:'木のピン錠', title:'木の棒を止める、小さな棒',
    intro:'戸を横切る棒を「閂（かんぬき）」と呼びます。閂を引こうとしても、上から落ちたピンが穴に入っているので動きません。',
    choices:['歯がそろう','歯が一本足りない'],
    stages:['ピンが閂を止める','鍵の歯が穴に入る','ピンを押し上げる','鍵と閂を一緒に引く','閂が受けから外れた'],
    fail:'右端のピンが穴に残り、閂を引けません。',
    heading:'戸の外から、どうやって閂を引く？',
    history:'戸の内側に棒を渡せば、外から押されても戸を支えられます。ところが、最後に家を出る人は内側からその棒を動かせません。古代の西アジアやエジプトで知られる木錠には、長い鍵の先に櫛のような歯が並びました。歯を穴に入れると、ピンを押し上げた鍵がそのまま閂を引く取っ手になります。',
    detail:'科学博物館グループの「古代エジプトの錠」は、目録を読むと1912年ごろにエジプトで作られた木錠です。方式の古さと、残る品物の製作年は区別できます。発明の場所や年代には諸説があります。',
    compare:'この木錠ではピンが重みで落ちます。07のシリンダー錠では、ばねがピンを押すので、重力に頼らずに済みます。', related:7,
    sources:[['Historical Locks｜木のピン錠とローマの錠','https://www.historicallocks.com/en/site/h/articles/locks-of-wood-and-iron/pin-tumbler-locks/'],['Science Museum Group｜木錠 1912-294','https://collection.sciencemuseumgroup.org.uk/objects/co50298'],['John Ward｜鍵で閂を引く仕組み','https://penelope.uchicago.edu/Thayer/E/Gazetteer/Places/Europe/Great_Britain/_Periods/Roman/_Texts/WARREB/13%2A.html']]
  },
  {
    era:'1〜2世紀',place:'ローマ領ブリタニア',name:'ローマの滑り鍵',title:'鉄の鍵を上げて、横に滑らせる',
    intro:'金属で小さな歯を並べた鍵です。持ち上げる動きと、横へ引く動きに注目してください。',
    choices:['歯がそろう','歯が一本足りない'],
    stages:['金属のピンが閂を止める','歯を下から差し込む','ピンと歯が入れ替わる','歯を掛けたまま引く','短い移動で閂が外れた'],
    fail:'中央のピンが一本だけ残りました。ほかの歯を持ち上げても、閂は動きません。',
    heading:'歯の数も、鍵の持ち方も、一通りではない',
    history:'ロンドン博物館には、1世紀中ごろから2世紀後半とされる、長さ86 mmの鉄鍵が残ります。L字に曲がった先に歯が八つ。別の収蔵品には六つあります。図では後者と同じ六つにし、持ち上げると歯が閂の穴に収まる様子を横から見せています。',
    detail:'ローマ時代には、指輪と鍵を一体にした例もあります。ロンドン博物館の西暦200〜300年の指輪鍵は全長24 mmで、こちらは回す方式。箱や戸棚に使われたと考えられています。',
    compare:'同じ時代に、上下と左右の二方向に動かす鍵と、軸のまわりに回す鍵がありました。05では回転する鍵の通り道を見ます。',related:5,
    sources:[['London Museum｜八歯の鉄鍵 19051','https://www.londonmuseum.org.uk/collections/v/object-7415/key-slide-key/'],['同館｜六歯の鉄鍵 19512','https://www.londonmuseum.org.uk/collections/v/object-7486/key-slide-key/'],['同館｜回転式の指輪鍵','https://www.londonmuseum.org.uk/collections/v/object-135487/iron-key-ring-key/'],['John Ward｜ローマ時代の錠と鍵','https://penelope.uchicago.edu/Thayer/E/Gazetteer/Places/Europe/Great_Britain/_Periods/Roman/_Texts/WARREB/13%2A.html']]
  },
  {
    era:'奈良時代',place:'日本・平城京',name:'海老錠',title:'広がるばねで、金具をつなぐ',
    intro:'海老錠（えびじょう）は取り外せる錠です。筒の中でばねが広がり、出口の縁に引っ掛かります。',
    choices:['ばねが閉じる','閉じ方が足りない'],
    stages:['ばねが広がっている','右から匙を差す','ばねの先をすぼめる','牡金具を左へ押し出す','ばねが筒の外に出た'],
    fail:'ばねの幅が出口より広く、牡金具が筒の縁で止まります。',
    heading:'海老に見えるのは、曲がった弦',
    history:'扉の取っ手などに弓なりの弦（つる）を通し、筒に牡金具（おがなぐ）を差して留めます。筒と弦の側が牝金具（めがなぐ）、鍵が匙（さじ）です。平城京では錠と鍵が一緒に出土しています。図では、匙がばねを押さえる様子を上下二枚の板で表しました。',
    detail:'正倉院の「鏁子（さす）第2号」は、箱や櫃に付けたと考えられる金銅製の錠です。目録にはばねだけ鉄と明記されています。金色の外側と、繰り返し曲がる内側で、異なる材料を使っています。',
    compare:'同じ奈良時代の鑰は、扉の裏まで鉤を届かせます。取り外す錠と、扉に残る閂の違いを比べてください。',related:4,
    sources:[['宮内庁 正倉院｜南倉167 鏁子 第2号','https://shosoin.kunaicho.go.jp/treasures/?id=0000016660&index=1292'],['習志野市｜海老錠の仕組みと出土例','https://www.city.narashino.lg.jp/citypromotion/kanko/bunkahistory/rekishi/yatsukaizuka/key.html'],['奈良国立博物館｜鏁子','https://shosointen-glossary.narahaku.go.jp/sasu/']]
  },
  {
    era:'奈良時代',place:'日本・平城京',name:'鑰と閂',title:'戸の向こうに鉤を掛ける',
    intro:'鑰（やく）は「クルル鉤」とも呼ばれます。戸板を透かし、曲がった先が裏側の閂に掛かるところを見ます。',
    choices:['鉤先が届く','鉤先が短い'],
    stages:['閂が戸枠に掛かる','鉤先を閂に近づける','鉤先がくぼみに掛かる','閂を横に引く','戸枠から閂が抜けた'],
    fail:'鉤の先が閂に届かず、手の動きが閂に伝わりません。',
    heading:'平城京で、何を守ったのか',
    history:'奈良文化財研究所によると、平城京の役所や寺では大切な品を収める建物の戸締まりに鍵を使いました。鑰は細長い鉄の棒を曲げて作る道具で、戸の穴を通して裏の閂に力を伝えます。手の届かない場所を、鉤先で操作できるようにしたのです。',
    detail:'この図は裏側から見た動作の一例です。鉤が掛かる場所を見せるため、戸板の穴を省き、閂の下側にくぼみを置きました。出土した鍵に対して、失われた木の戸の形を一つに決めることはできません。',
    compare:'03の海老錠は匙でばねの幅を変えます。ここでは、直接、閂を引きます。同じ都で使われた二つの工夫です。',related:3,
    sources:[['奈良文化財研究所｜奈良時代の「カギ」','https://www.nabunken.go.jp/nabunkenblog/2014/11/tanken66.html']]
  },
  {
    era:'13〜15世紀',place:'ヨーロッパの作例',name:'ウォード錠',title:'回る鍵の通り道に、壁を置く',
    intro:'軸の先から見た図です。ウォードは錠の中に固定した障害物。鍵の切り欠きがそこを通過できるかを見ます。',
    choices:['切り欠きが合う','障害物に当たる'],
    stages:['鍵の先が左を向く','鍵を回す','切り欠きが障害物を通る','鍵の先で閂を押す','閂が右に滑って外れた'],
    fail:'鍵の先が固定の障害物に当たり、閂の突起まで回りません。',
    heading:'小さな切り欠きにも役目がある',
    history:'ロンドン博物館には、13〜14世紀の鉄鍵で、先端の形を背中合わせのEとCにたとえたものがあります。14〜15世紀の別の鍵にはS字の切り欠きがあります。柄を握って回したとき、錠の内部で鍵のどの部分がどこを通るかが重要でした。',
    detail:'回転式の鍵はローマ時代にもあります。ここでは中世の例を手がかりに、弧を描く一つの障害物だけを取り出しました。鍵の内側と外側をつなぐ部分は、障害物より奥の面を通ります。',
    compare:'ウォードは止まったままです。06のバロンの錠は、鍵を入れるたびに動く部品の位置を利用します。',related:6,
    sources:[['London Museum｜鉄鍵 8989','https://www.londonmuseum.org.uk/collections/v/object-33449/key/'],['同館｜S字の切り欠き 93.36/3','https://www.londonmuseum.org.uk/collections/v/object-38101/key/'],['Historical Locks｜Wards の定義','https://www.historicallocks.com/en/site/h/safes/20-money-chests/glossary/']]
  },
  {
    era:'1778年',place:'イギリス・ロンドン',name:'バロンの錠',title:'上げすぎても、開かない',
    intro:'鍵が二枚のレバーを持ち上げます。上下に描き分けた二つの突起が、それぞれ閂の横溝を通れる高さにあるかを比べます。',
    choices:['両方とも合う','下段を上げすぎる'],
    stages:['突起が溝より下にある','鍵がレバーを持ち上げる','二つの突起が横溝に並ぶ','突起に沿って閂が滑る','閂が受けから外れた'],
    fail:'下段の突起が溝より上に出ました。上段が合っても、閂全体が止まります。',
    heading:'「どれだけ上げるか」が鍵になる',
    history:'1778年、ロバート・バロンは英国特許第1200号で、突起と通り道を組み合わせた仕組みを記しました。レバーの突起が低ければ溝の下縁に、高ければ上縁に当たります。鍵の段差で二つのレバーをそれぞれ適切な高さに動かす必要があります。',
    detail:'バロンの例では、突起はレバー側、通り道は閂側にあります。後のレバー錠にはこの配置を逆にしたものもあります。図では重なった二枚を上下に展開し、鍵の力を矢印で示しました。上下の閂は一体で動きます。',
    compare:'01の木錠は、穴からピンを押し出せば閂が自由になります。バロンの仕組みには、下限に加えて上限もあります。',related:1,
    sources:[['英国特許第1200号｜Barron’s Specification（PDF）','https://www.lockcollectors.eu/members/patents/gb/gb1200_1778/gb1200_1778.pdf'],['The Lock Collectors Association｜現存品と解説','https://www.lockcollectors.eu/members/lockdatabase/bar1/_index.htm']]
  },
  {
    era:'1860年代',place:'アメリカ',name:'ピンシリンダー錠',title:'動かすのは、内側の筒',
    intro:'鍵がピンを動かします。内筒と外筒の境目をピンがまたがなくなると、内筒を回せます。',
    choices:['鍵が合う','鍵が合わない'], flow:['平たい鍵','境目がそろう','内筒が回る'], stop:'境目に残る',
    heading:'木錠と似た発想が、小さな筒に入る',
    history:'米国のライナス・イェール・ジュニアは父の仕事を引き継ぎ、小さく平たい鍵を使う錠を改良しました。1860年代には円筒を使う錠の特許が見られます。鍵の縁の凹凸がピンを押し、筒の回転が戸締まりの機構に伝わります。',
    detail:'ばねで押されたピンが内筒と外筒の両方に掛かっていると、内筒は回れません。図の円は回転が許されるかを示す記号です。',
    compare:'01の木錠が自由にするのは横に動く閂。ここで自由になるのは回転する内筒です。',related:1,
    sources:[['MIT Lemelson｜Linus Yale','https://lemelson.mit.edu/resources/linus-yale'],['米国特許 US48475A｜1865年の改良','https://patents.google.com/patent/US48475A/en']]
  },
  {
    era:'1930年代',place:'スイスの例',name:'ディンプルキー',title:'鍵の面に、くぼみをつける',
    intro:'ディンプルは「くぼみ」のこと。平らな面にあるくぼみの位置や深さが、錠の中のピンの位置を決めます。',
    choices:['鍵が合う','鍵が合わない'],flow:['面のくぼみ','位置がそろう','内筒が回る'],stop:'位置がずれる',
    heading:'暗い玄関で、鍵の表と裏を探さずに済む',
    history:'1930年代のスイスでは、フリッツ・ショリが、表裏を入れ替えても差し込めるくぼみ付きの鍵を考案しました。Kabaの歩みの中で紹介される例です。毎日の手の動きがどう変わったかも、発明の歴史の一部です。',
    detail:'くぼみでピンを動かすことと、表裏のどちらでも差せることは別の特徴です。後者には、裏返したときにも同じように働く配置が必要です。',
    compare:'07と比べると、鍵の縁から面に工夫の場所が移っても、最終的に内筒の回転を許すという役目は共通です。',related:7,
    sources:[['KOCH｜スイスのリバーシブルキーの歴史','https://koch.ch/de/77-years-dormakaba-schluessel'],['dormakaba｜Kaba 8','https://www.dormakaba.com/ch-en/offering/products/mechanical-key-systems/cylinder-locks-with-reversible-keys/kaba-8--ka_136983']]
  },
  {
    era:'1970年代〜',place:'ノルウェーの例',name:'カード錠',title:'お客が替わるたび、使える鍵を替える',
    intro:'ホテルでは一つの部屋を次々に別の人が使います。現在のICカード式の例で、登録の有無が結果をどう変えるかを見ます。',
    choices:['登録済み','登録を解除'],flow:['ICカード','登録を確認','電気錠を解錠'],stop:'登録なし',
    heading:'最初から電子式だった？',
    history:'ノルウェーの技術者トール・ソルネスが手がけたVingcardは、1970年代に、使えるカードを切り替えられるホテル錠を開発しました。初期にはカードの穴を機械的に読み取るものもあり、その後、電子式や磁気式が登場します。',
    detail:'図は現代の非接触ICカードを使う例です。読み取り、登録情報との照合、電気錠への指示を分けてあります。1970年代の機械式カードの中身を示す図ではありません。',
    compare:'10のスマートロックには、特定の人が使える曜日や時間帯まで決められるものがあります。',related:10,
    sources:[['Vingcard｜ブランドの歩み','https://www.vingcard.com/en/facts/history'],['ASSA ABLOY｜1996年年次報告書（PDF）','https://www.assaabloy.com/group/en/documents/investors/annual-reports/1996/Annual%20report%201996.pdf#page=23'],['Tangible Media｜機械式カードの作例','https://tangiblemediacollection.com/artifacts/vingcard'],['美和ロック｜ID照合ユニット','https://www.miwa-lock.co.jp/tec/products/miu301.html']]
  },
  {
    era:'現代',place:'住宅での利用例',name:'スマートロック',title:'合鍵に、使える時間を決める',
    intro:'同じ人が同じスマートフォンを持っていても、ゲスト用の合鍵は時間帯によって使える場合と使えない場合があります。',
    choices:['利用時間内','利用時間外'],flow:['ゲストの合鍵','時間内','解錠を許可'],stop:'時間外',
    heading:'帰り際に、合鍵を返してもらえるか',
    history:'留守の間だけ知人に家の世話を頼むとします。手渡した金属の鍵は、用事が済んだあとに返してもらう必要があります。スマートロックの中には、来てもらう期間や曜日を決めて、スマートフォンに合鍵を発行できるものがあります。',
    detail:'この例ではゲスト本人の確認は済んでいるとし、利用できる時間帯かどうかだけを切り替えます。「使ってよい」という判断と、実際に扉の金具が動くことは別の段階です。',
    compare:'最初の木錠まで戻ると、戸を止める役目は一本の棒でした。鍵が道具から利用権に変わっても、戸を物理的に止める部品には仕事が残ります。',related:1,
    sources:[['Qrio｜合カギの権限と利用時間','https://support.qrio.me/hc/ja/articles/7358268272537'],['ミネベアミツミ｜SADIOT LOCK の合カギ共有','https://shop.minebeamitsumi.com/Page/sadiot/function/']]
  }
];
