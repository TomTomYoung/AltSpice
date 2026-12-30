// AltSpice dress history. The same chart nodes carry pattern millimetres and fitted positions.
(function(root,T){
'use strict';
const catalog=[
 {
  "id": 1,
  "date": "約4万年前",
  "area": "南シベリア周辺",
  "title": "毛皮の肩掛け",
  "focus": "縫えることと、形が分かること",
  "basis": "道具からの仮説",
  "body": "穴のある針は細い糸を通せる。衣服を体に沿わせたり、表面に飾りを付けたりする仕事を考える手がかりになる。針からは何を縫ったかまでは決まらない。",
  "how": "首の周りを弧状にくり抜いた毛皮を肩に沿わせ、前の左右をひもで留める。",
  "limit": "放射状の裁ち方、毛皮の形、前ひも2本は実験案。出土衣服の写しではない。",
  "refs": [
   {
    "label": "Gilliganほか・旧石器時代の有孔針",
    "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC11212769/"
   },
   {
    "label": "シドニー大学",
    "url": "https://www.sydney.edu.au/news-opinion/news/2024/06/29/the-beginnings-of-fashion.html"
   }
  ]
 },
 {
  "id": 2,
  "date": "紀元前3482〜3102年",
  "area": "エジプト・タルカン",
  "title": "タルカンの服",
  "focus": "袖から肩へ続く布",
  "basis": "出土品と復元資料",
  "body": "麻の服にはV字の襟ぐりと細かなひだが残る。腕を包む布が肩まで続き、身頃の上で左右が出会う。年代は放射性炭素年代測定の95%範囲で、次の毛皮の上衣と重なる。",
  "how": "左右の肩布を腕方向に折り、前後の中心で合わせる。身頃は両耳を左脇で接ぎ、肩布の下へつなぐ。",
  "limit": "J. Johnstone『How to make the Tarkhan dress』の身頃幅は76 cm、丈は不明。人形用に幅を広げ、膝下まで補った。ひだの細かさも模式的。",
  "refs": [
   {
    "label": "UCL・ピートリー博物館の解説",
    "url": "https://www.ucl.ac.uk/engage/museums-collections/petrie-museum-egyptian-and-sudanese-archaeology/top-objects-petrie-museum/tarkhan-dress"
   },
   {
    "label": "UCL・年代測定",
    "url": "https://collections.ucl.ac.uk/Details/collect/42959"
   },
   {
    "label": "Antiquity・襟ぐり",
    "url": "https://www.antiquity.ac.uk/projgall/stevenson349"
   }
  ]
 },
 {
  "id": 3,
  "date": "紀元前3300〜3100年頃",
  "area": "アルプス・銅石器時代",
  "title": "氷人の毛皮の上衣",
  "focus": "小さな皮を幅広い面にする",
  "basis": "出土品と復元資料",
  "body": "氷人エッツィの衣服には、濃淡の違う山羊の毛皮を縦に接いだ部分がある。色の境目がそのまま材料の継ぎ目になる。個人の装備から当時の全員の服を推定することはできない。",
  "how": "不揃いの細い皮を順に接ぎ、胴の前に開きを残す。腰に革帯を回して留める。",
  "limit": "12片の割り付け、袖なしの構成、肩の収まりと丈は補作。脚衣や靴は省いた。",
  "refs": [
   {
    "label": "南チロル考古学博物館・衣服",
    "url": "https://www.iceman.it/en/oetzi/clothing"
   },
   {
    "label": "同館・毛皮の復元",
    "url": "https://www.iceman.it/en/news/new-reconstruction-of-the-iceman-s-shoes-and-coat_440"
   },
   {
    "label": "同館・年代",
    "url": "https://www.iceman.it/wp-content/uploads/2016/09/The_Iceman_at_the_South_Tyrol_Museum_en07-14.pdf#page=1"
   }
  ]
 },
 {
  "id": 4,
  "date": "紀元前5世紀頃",
  "area": "古代ギリシア",
  "title": "ペプロス",
  "focus": "折り返す長さで二重の部分を作る",
  "basis": "着装法の再構成",
  "body": "厚手の長方形の布を上から折り返すと、胸から腰だけが二重になる。肩の留め具は布の端をつなぎ、同時に頭と腕を通す場所を決める。",
  "how": "上端から420 mmで折り返し、体に巻く。両肩を留め、帯でゆとりを寄せる。",
  "limit": "側面の重なり、縁の幾何文様、留め具の形は一例。型紙は展開寸法を示す。",
  "refs": [
   {
    "label": "メトロポリタン美術館・古代ギリシアの衣服",
    "url": "https://www.metmuseum.org/de/essays/ancient-greek-dress"
   }
  ]
 },
 {
  "id": 5,
  "date": "4〜7世紀",
  "area": "エジプト",
  "title": "十字形のチュニック",
  "focus": "織機の上で袖を作る",
  "basis": "複数の所蔵品を参照",
  "body": "袖を含む十字の形に織る例が残っている。肩で折るだけで前後の袖が重なり、袖下と脇を閉じられる。縦の飾り帯はクラヴィと呼ばれる。",
  "how": "中央に頭を通す開きを取り、肩線で二つ折りにする。袖口を残して袖下から脇へ縫う。",
  "limit": "無地の出土例の構成に、別資料の飾り帯と円形文を組み合わせた。十字の輪郭は織り上がりを指す。",
  "refs": [
   {
    "label": "メトロポリタン美術館・十字形の織布",
    "url": "https://www.metmuseum.org/art/collection/search/475116"
   },
   {
    "label": "同館・装飾帯",
    "url": "https://www.metmuseum.org/art/collection/search/447842?searchField=All"
   }
  ]
 },
 {
  "id": 6,
  "date": "平安時代後期",
  "area": "日本・宮廷",
  "title": "重ね袿",
  "focus": "袖口と裾に色を並べる",
  "basis": "装束資料を参照",
  "body": "宮廷の装束では、重ねた衣の色の組み合わせに季節感を託した。表からわずかにのぞく一筋の色も、内側では身頃と袖を持つもう一枚の衣に続いている。",
  "how": "身頃を肩で折り、衽と衿を付ける。広い袖を左右に付け、袖口と裾の位置を少しずつ変えて5領重ねる。",
  "limit": "五衣の重なりを見せるために端の段差を拡大。色は創作で、特定の襲色目を名乗らない。衿を左右に分け、袴・裳・唐衣などは省略。",
  "refs": [
   {
    "label": "風俗博物館・公家女房五衣小袿",
    "url": "https://www.iz2.or.jp/fukushoku/f_disp.php?page_no=42"
   },
   {
    "label": "同館・襲色目",
    "url": "https://www.iz2.or.jp/kizoku/shozoku3.html"
   }
  ]
 },
 {
  "id": 7,
  "date": "1350〜1370年頃",
  "area": "北欧・ハッランド地方",
  "title": "まち入りの毛織衣",
  "focus": "脇に三角を足す",
  "basis": "出土品と類例を参照",
  "body": "ボックステンの男性の装いには、縮絨した毛織物の長い上衣と革帯が含まれる。中世北方の別の作例も参照し、腰の幅を変えずに裾を広げる方法を試した。",
  "how": "前後身頃の脇に三角まちの頂点を置き、下へ向けて縫う。細くなる袖を付け、腰を帯で絞る。",
  "limit": "まちの位置・数は北方の類例を使った比較案。ボックステン出土品そのものの裁断記録ではない。",
  "refs": [
   {
    "label": "ハッランド文化史博物館・ボックステンの衣服",
    "url": "https://www.museumhalland.se/en/the-bocksten-man/the-bocksten-mans-outfit/"
   },
   {
    "label": "タルサ大学・中世のチュニック類型",
    "url": "https://lib.utulsa.edu/speccoll/marccarlson/cloth/type5.html"
   }
  ]
 },
 {
  "id": 8,
  "date": "1470〜1540年頃",
  "area": "アンデス・インカ",
  "title": "市松のウンク",
  "focus": "切らずに首の開きを織り残す",
  "basis": "複数の所蔵品を参照",
  "body": "高い技術で織られた男性用の貫頭衣。赤い肩部分と白黒の市松を持つ例があり、布の文様が肩から前後のどこへ回るかは、織る時点で決まる。",
  "how": "細長い一枚布の中央に頭を通す開きを織り残す。肩で折って両脇を縫い、上部を腕のために開ける。",
  "limit": "市松の数と首の開きは簡略化。図の中央線は織り残す位置。はさみを入れる指示ではない。",
  "refs": [
   {
    "label": "ウォルターズ美術館・織りと着装",
    "url": "https://art.thewalters.org/object/2011.20.14/"
   },
   {
    "label": "メトロポリタン美術館・市松の貫頭衣",
    "url": "https://www.metmuseum.org/exhibitions/listings/2011/the-andean-tunic-400-bce1800-ce/photo-gallery"
   }
  ]
 },
 {
  "id": 9,
  "date": "1615〜1635年頃",
  "area": "オランダ",
  "title": "ラフとダブレット",
  "focus": "長い布を首の周りに集める",
  "basis": "所蔵品を参照",
  "body": "上流層の肖像で目を引く白い襞衿。長い布を繰り返し折ることで首の周りに大きな円盤状の面を作る。濃い上衣との明暗差で顔の輪郭が際立つ。",
  "how": "白い帯状布に交互の折り位置を取り、輪にして台衿に付ける。外側ほど襞が高く開くように整える。",
  "limit": "衿の44山、帯の長さ、濃色の上衣は比較用の設定。糊付けと実際の折り癖は再現していない。",
  "refs": [
   {
    "label": "アムステルダム国立美術館・襞衿",
    "url": "https://www.rijksmuseum.nl/en/collection/object/Pleated-Ruff--e643bdee96462fdf72a10abc604fc25e"
   },
   {
    "label": "FIT・ラフの歴史",
    "url": "https://fashionhistory.fitnyc.edu/ruff/"
   }
  ]
 },
 {
  "id": 10,
  "date": "江戸前期・寛文頃",
  "area": "日本",
  "title": "小袖",
  "focus": "反物の幅を生かして前を合わせる",
  "basis": "装束資料を参照",
  "body": "小袖は上流層の下着としても使われた時代を経て、江戸時代には広い層の日常の服になった。身頃の前に細い衽を足すと、直線の布で前を深く重ねられる。",
  "how": "背を接ぎ、両前に衽と衿を添え、袖を付ける。着る人の左前身頃を上に重ね、帯で押さえる。",
  "limit": "反幅の考え方を使い、身頃の幅は385 mmに設定。柄と結びは創作。衿を左右に分けた簡略図。",
  "refs": [
   {
    "label": "風俗博物館・江戸前期小袖姿",
    "url": "https://www.iz2.or.jp/fukushoku/f_disp.php?page_no=0000114"
   },
   {
    "label": "V&A・着物の構造",
    "url": "https://www.vam.ac.uk/articles/kimono"
   }
  ]
 },
 {
  "id": 11,
  "date": "1770年頃",
  "area": "フランス",
  "title": "ローブ・ア・ラ・フランセーズ",
  "focus": "横に張る腰と、背から落ちるひだ",
  "basis": "所蔵品を参照",
  "body": "下のペティコートを正面に見せる開いたローブ。腰ではパニエが横幅を作り、背中では肩から落ちる長いひだが腰のくびれを覆う。正面と背面で体の見え方が変わる。",
  "how": "下の裙を組み、前を開けた上裙を重ねる。胸当てと肘丈の袖を付け、別取りにしたひだ布を背へ渡す。",
  "limit": "パニエの効き方を断面の横幅で指定。背のひだは観察用の別布とし、下着の骨組みは含めていない。",
  "refs": [
   {
    "label": "メトロポリタン美術館・1770年頃のローブ",
    "url": "https://www.metmuseum.org/art/collection/search/82495"
   }
  ]
 },
 {
  "id": 12,
  "date": "1860年頃",
  "area": "欧米",
  "title": "クリノリンのドレス",
  "focus": "下から輪で広げる",
  "basis": "下着の構造を参照",
  "body": "金属の輪を縦のテープでつないだかご状の下着は、スカートを周囲へ張り出させた。上にさらに布のペティコートを重ねれば輪の線が表に響きにくい。",
  "how": "8枚の裙を腰へ集め、裾側に3段の飾りを重ねる。胴は前後それぞれ3枚を接ぎ、袖を付ける。",
  "limit": "輪の寸法から外形を想定したドレス。青い表布、段飾り、分割数は創作。金属の骨組みは省いた。",
  "refs": [
   {
    "label": "メトロポリタン美術館・1860年頃のクリノリン",
    "url": "https://www.metmuseum.org/art/collection/search/82072"
   },
   {
    "label": "V&A・下着と輪郭",
    "url": "https://www.vam.ac.uk/articles/corsets-crinolines-and-bustles-fashionable-victorian-underwear/"
   }
  ]
 },
 {
  "id": 13,
  "date": "1880年代",
  "area": "欧米",
  "title": "バッスルのドレス",
  "focus": "布の量を背中側へ移す",
  "basis": "下着の構造を参照",
  "body": "1870年代に流行した後ろの張り出しが、1880年代に再び強まった。前の腰から裾までは比較的まっすぐで、真横から見ると後ろだけが大きく張り出す。",
  "how": "6枚を接いで下の裙を作り、正面に短い上裙を重ねる。後ろに左右の布をたくし上げる。",
  "limit": "後方の支えを断面の中心の移動で表現。後ろのひだと上裙の分割は仮定で、ばねや金具は省略。",
  "refs": [
   {
    "label": "メトロポリタン美術館・バッスル",
    "url": "https://www.metmuseum.org/art/collection/search/687063"
   },
   {
    "label": "V&A・下着と輪郭",
    "url": "https://www.vam.ac.uk/articles/corsets-crinolines-and-bustles-fashionable-victorian-underwear"
   }
  ]
 },
 {
  "id": 14,
  "date": "19世紀後半を参照",
  "area": "インド",
  "title": "サリーの肩掛け",
  "focus": "一枚の布で腰と肩をつなぐ",
  "basis": "着装法の一例",
  "body": "サリーには地域や場面で異なる巻き方がある。ここではベンガルの女性の装いを伝える資料から、ひだを前へ入れ、長い端を胸の前から左肩へ渡す例を選んだ。",
  "how": "一枚布を腰に巻いて前にひだを集め、余りを胸の前で斜めに引き上げる。肩を越えた端は背へ垂らす。",
  "limit": "布長5.4 m、幅1.02 mは作例用の設定。肩の寄せと腰の折り込みを大幅に圧縮した。短い上衣も補った。",
  "refs": [
   {
    "label": "AIMS 展示・ブラウスと着装",
    "url": "https://aims.vmis.in/exhibition/a-garment-of-history-the-blouse-and-its-evolution-in-india/"
   },
   {
    "label": "メトロポリタン美術館・19世紀のサリー",
    "url": "https://www.metmuseum.org/art/collection/search/86158"
   }
  ]
 },
 {
  "id": 15,
  "date": "1925年頃",
  "area": "欧米",
  "title": "ローウエストの夜会服",
  "focus": "切替線を腰骨まで下げる",
  "basis": "所蔵品を参照",
  "body": "1920年代の夜会服には、腰を強く絞らず、切替線を腰骨の高さへ下げた例がある。袖を取り、縦に落ちる身頃の上にビーズの線で模様を描いた。",
  "how": "幅をそろえた前後の身頃を脇と肩で接ぐ。低い位置に切替帯を入れ、下に短いひだ布を付ける。",
  "limit": "ビーズは描画した幾何文様で代用。重さによる落ち方や踊ったときの揺れは含まない。",
  "refs": [
   {
    "label": "メトロポリタン美術館・1925年のドレス",
    "url": "https://www.metmuseum.org/art/collection/search/155976"
   },
   {
    "label": "同館・ダンスドレス",
    "url": "https://www.metmuseum.org/art/collection/search/137930"
   }
  ]
 },
 {
  "id": 16,
  "date": "1947年",
  "area": "フランス",
  "title": "絞った腰のスーツ",
  "focus": "上着とスカートを逆方向へ広げる",
  "basis": "発表作の輪郭を参照",
  "body": "ディオールの《バー》では、明るい上着の細く絞った腰と、ひだを寄せた黒いスカートが対になる。上着の腰下も外に向けて張り出し、細い部分との差を強調する。",
  "how": "上着の前後を各3枚に分け、縦の接ぎ線で腰を絞る。別に長方形の布4枚をひだにして腰へ集める。",
  "limit": "公表資料の輪郭を手がかりにした独自の分割。原型紙、内部の芯やパッド、精密なプレス形状は含まない。",
  "refs": [
   {
    "label": "メトロポリタン美術館・バー",
    "url": "https://www.metmuseum.org/art/collection/search/81460"
   },
   {
    "label": "ディオール・1947年の構成",
    "url": "https://www.galeriedior.com/en/mini-stories/the-bar-suit-new-look-symbol"
   }
  ]
 },
 {
  "id": 17,
  "date": "1960年代",
  "area": "イギリス",
  "title": "Aラインのミニドレス",
  "focus": "切替をなくして裾を開く",
  "basis": "時代の形を参照",
  "body": "ロンドンの若者文化と結びついた短いドレス。腰に切替を設けずに脇線を下へ広げると、肩から裾までが一続きの台形として見える。",
  "how": "前後の身頃を肩と脇で接ぐ。首に短い衿を付け、前にポケットを2枚配置する。",
  "limit": "当時のAラインを基にした独自の無袖型。配色やポケットの位置は創作で、既製型紙の転写はしていない。",
  "refs": [
   {
    "label": "V&A・Aラインのミニドレス",
    "url": "https://www.vam.ac.uk/articles/sew-your-own-mary-quant-style-minidress"
   },
   {
    "label": "V&A・マリー・クワント",
    "url": "https://www.vam.ac.uk/articles/introducing-mary-quant"
   }
  ]
 },
 {
  "id": 18,
  "date": "1990年代",
  "area": "日本",
  "title": "製品プリーツの服",
  "focus": "縫った後で服の幅を変える",
  "basis": "技法の模式化",
  "body": "1988年発表のプリーツを発展させ、1994年春夏から独立ブランドとして展開された例がある。先に服に縫い、後からひだを付ける工程によって、裁った幅と仕上がりの幅の関係が変わる。",
  "how": "幅広の前後身頃と袖を組む。身頃には縦に細かなひだを置き、腰と裾で開き方を変える。",
  "limit": "加工前後の対応を見せるための独自形状。熱収縮や素材の復元力は計算していない。袖のひだは粗く表現。",
  "refs": [
   {
    "label": "ISSEY MIYAKE・製品プリーツ",
    "url": "https://www.isseymiyake.com/en/pages/pleatsplease"
   },
   {
    "label": "ASU FIDM Museum・製品プリーツ",
    "url": "https://asufidmmuseum.asu.edu/learn/articles/issey-miyake-pleats-please"
   }
  ]
 }
];
// All coordinates in millimetres. Every triangle has the same index in the pattern and the fitted mesh.
const {sin,cos,PI,abs,max,min,hypot,sqrt}=Math, tau=PI*2, mix=(a,b,t)=>a+(b-a)*t, sat=x=>min(1,max(0,x));
const blend=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t)), vadd=(a,b)=>a.map((x,i)=>x+b[i]);
const linen='#f6e6c4',gold='#e7b352', ink='#26384a', rouge='#aa3733', wine='#792239';
function draft(id,detail=true){
 const ps=[];
 function piece(name,c,m='',layer=1){
   let p={name,c,m,layer,xy:[],xyz:[],idx:[],grids:[],guides:[],edges:new Map()};
   ps.push(p); return p
 }
 function grid(p,n,h,fn){
   // Retain the rectangular chart for each continuous panel.
   const scale=detail?(id===6||id===18?1.24:1.65):1;
   n=Math.ceil(n*scale);h=id===5?(h===48?(detail?80:48):(detail?30:18)):Math.ceil(h*scale);
   let a=p.xy.length,N=n+1;
   p.grids.push({a,n,h});
   function edge(i,j){
     let x=p.xy[i],y=p.xy[j], key=pt=>pt.map(v=>Math.round(v*1e3)).join('_'), k=key(x),l=key(y);
     if(k===l)return;
     const s=k<l?k+':'+l:l+':'+k;
     if(p.edges.has(s))p.edges.delete(s);else p.edges.set(s,{x,y,k,l})
   }
   for(let j=0;j<=h;j++)for(let i=0;i<=n;i++){
     let [x,y,pos]=fn(i/n,j/h);p.xy.push([x,y]);p.xyz.push(pos);
     const k=a+j*N+i;
     if(i&&j)p.idx.push(k-N-1,k-1,k,k-N-1,k,k-N);
     if(i&&(j===0||j===h))edge(k-1,k);
     if(j&&(i===0||i===n))edge(k-N,k)
   }
 }
 // Axial section, with material u running around the body. Rows store height, half widths, centre offset and flute depth.
 function interp(rows,t){
   let v=t*(rows.length-1),i=min(Math.floor(v),rows.length-2);
   return blend(rows[i],rows[i+1],v-i)
 }
 function loft(r,a,f=12,ph=0){
   let [y,x,z,b=0,d=0]=r, w=d*(sin(f*a+ph)+.24*sin(2*f*a+ph));
   return [(x+w)*sin(a),y,(z+w)*cos(a)+b]
 }
 function wrap(name,c,m,rows,opt={}){
    let {start=-PI,end=PI,f=14,w=0,count=1,layer=1,top=0,extra=0,n=144,h=(rows.length-1)*5}=opt;
    let rs=rows.map(([y,x,z,b=0,d=0])=>[y,x,z,b,d]);
    const len=[0];for(let i=1;i<rs.length;i++)len.push(len[i-1]+hypot(...rs[i].slice(0,4).map((v,j)=>(v-rs[i-1][j])*(j===0?1:.7))));
    for(let k=0;k<count;k++){
     let p=piece(name+(count>1?' '+(k+1):''),c,m,layer);
     grid(p,Math.ceil(n/count),h,(u,v)=>{
       let t=(u+k)/count, a=mix(start,end,t),r=interp(rs,v), pos=loft(r,a,f), width=(w||((r[1]+r[2])*.5+abs(r[4])*.7)*(end-start))/count;
       let y=interp(len.map(l=>[l]),v)[0],drop=top?top(a)*(1-v):0;pos[1]-=drop;
       if(extra)pos=extra(pos,a,v,k);
       return [(u-.5)*width,y+drop,pos]
     })
    }
 }
 function belt(y,x,z,H,c,m='',name='帯',b=0,layer=3){wrap(name,c,m,[[y+H/2,x,z,b],[y-H/2,x,z,b]],{w:PI*(x+z),layer})}
 // Front and back pieces meet at the shoulders on either side of a neck opening.
 function front(u,v,back,rows,o={}){
    let a=(u-.5)*PI,r=interp(rows,v), pos=loft(r,a,o.f||14), s=back?-1:1;
    const q=abs(2*u-1),neck=sat(1-q/(o.neck||.37)),dip=(back?o.bd||25:o.fd||80)*(o.V?neck:sin(PI/2*neck)),
    top=(dip+32*sat((q-.56)/.44))*sat(1-v*(rows.length-1));
    pos[1]-=top;
    const ease=sat(1-v*(rows.length-1));
    pos[1]+=ease*(14+9*sat(q*3));
    pos[2]=(pos[2]*s)+(-5+8*sin(a*4))*sat(1-v*6);
    pos[2]=mix(pos[2],s*(80*sat(neck*3)+4),ease**2.4);
    if(o.crease)pos[2]+=s*o.crease*sin(v*PI*34)*cos(a);
    return [pos,top,dip+32*sat((q-.56)/.44)]
 }
 const normal=[[1398,194,107,0,0],[1320,191,134,0,2],[1220,179,148,0,3],[1060,155,120,0,2]];
 function bod(c,m,rows=normal,o={}){
    let segment=o.seg||1;
    for(let back=0;back<=1;back++)for(let k=0;k<segment;k++){
      let p=piece((o.name||'')+(back?'後身頃':'前身頃')+(segment>1?' '+(k+1):''),c,m,o.layer||1);
      grid(p,Math.ceil((o.n||88)/segment),(rows.length-1)*8,(u,v)=>{
        let t=(k+u)/segment,[pos,,drop]=front(t,v,back,rows,o),r=interp(rows,v);
        let W=o.w||((r[1]+r[2])*.5+abs(r[4])*.65)*PI;
        return [(u-.5)*W/segment,rows[0][0]-r[0]+drop*(1-v),pos]
      })
    }
 }
 function armPos(s,t,a,r,fl=0,pleat=0){
    const x=156+t*343,y=1322-420*t,L=sat(t*4),q=r+fl*sin((id===18?20:10)*a)+pleat*cos(t*36*PI);
    return [s*(x+q*cos(a)*.75*L),y+q*cos(a)*(1-.32*L),-6+q*sin(a)]
 }
 function sleeves(c,m,length=1,rs=[98,91,73,58],name='袖',layer=1,pleat=0){
   for(let s of [-1,1]){
     let p=piece((s<0?'右':'左')+name,c,m,layer);
     grid(p,id===18?160:48,pleat?90:32,(u,v)=>{
       let a=(2*u-1)*PI,r=interp(rs.map(x=>[x]),v)[0],q=armPos(s,v*length,a,r,id===18?10:rs.at(-1)>100?7*v:1,pleat);
       return [(u-.5)*tau*r,528*length*v+40*(1-cos(a))*(1-v),q]
     })
   }
 }
 function tape(name,c,m,pts,width,layer=3){
    let p=piece(name,c,m,layer),l=[0];
    for(let i=1;i<pts.length;i++)l.push(l[i-1]+hypot(...pts[i].map((x,j)=>x-pts[i-1][j])));
    grid(p,3,(pts.length-1)*4,(u,v)=>{
      let q=interp(pts,v),i=min(pts.length-2,Math.floor(v*(pts.length-1))),a=pts[i],b=pts[i+1],
      dx=b[0]-a[0],dy=b[1]-a[1],d=hypot(dx,dy)||1,w=(u-.5)*(Array.isArray(width)?interp(width.map(x=>[x]),v)[0]:width);
      return [w,interp(l.map(x=>[x]),v)[0],[q[0]-w*dy/d,q[1]+w*dx/d,q[2]+3*sin(u*PI)]]
    })
 }
 function pleatDress(){
    // A single rectangle, folded over twice along the same shoulder line. The upper part doubles back over the chest.
    let p=piece('肩で折り返す一枚布','#db9550','greek'), W=1500, H=420;
    p.guides.push([[0,H],[W,H]],[[0,H+310],[W,H+310]]);
    let a0=-1.38;
    for(let j=0;j<2;j++){
     let rows=j?[[1390,223,120,0,6],[1270,216,158,0,12],[1080,178,141,0,12],[900,222,169,0,14],[480,249,203,0,19],[107,267,224,0,21]]:
        [[1390,228,126,0,6],[1270,229,171,0,14],[1080,197,158,0,13],[1000,221,174,0,16]];
     grid(p,176,40,(u,v)=>{
        let a=a0+u*(tau+.19),r=interp(rows,v),q=loft(r,a,16);
        q[1]-=(85*abs(cos(a))**3+55*abs(sin(a))**18)*sat(1-v*4);
        return [u*W,H+(j?1283:-H)*v,q]
     })
    }
    belt(1060,217,184,33,wine,'border','腰ひも')
    for(let s of [-1,1])tape('肩留め '+(s<0?'右':'左'),gold,'',[[s*164,1369,60],[s*164,1372,91],[s*164,1324,112]],36)
 }
 function tarkhan(){
   // Two folded yokes continuing out to the wrists and a separate web below.
   for(let s of [-1,1]){
    const p=piece((s<0?'右':'左')+'袖続きの肩布','#e5d3b0','linen');
    for(let b=0;b<2;b++){
     grid(p,44,28,(u,v)=>{
       let theta=v*PI,q=armPos(s,u,theta,92-30*u,0,5),r=front((1+s*u)*.5,v,b,[[1398,188,117,0,0],[1305,180,142,0,0],[1213,165,144,0,0]],{V:true,fd:139,bd:49,crease:3})[0];
       return [u*235,(b?-1:1)*v*220,r]
     });
     grid(p,110,28,(u,v)=>{
       let theta=v*PI,q=armPos(s,u,theta,92-31*u,0,5);q[2]=abs(q[2]+6)*(b?-1:1)-6;
       let edge=front((1+s)*.5,v,b,[[1398,188,117,0,0],[1305,180,142,0,0],[1213,165,144,0,0]],{V:true,fd:139,bd:49,crease:3})[0];
       q=blend(edge,q,sat(u*6));
       return [235+u*578,(b?-1:1)*v*220,q]
     })
    }
    p.guides.push([[0,0],[813,0]])
   }
   wrap('脇で接ぐ身頃','#ecdbbb','linen',[[1215,166,145,0,1],[1100,164,138,0,6],[890,208,153,0,8],[680,219,167,0,11],[365,242,192,0,15]],{w:1330,start:PI/2,end:PI*2.5})
 }
 function loom(inca){
   let p=piece(inca?'肩で二つ折りの織布':'袖続きの十字形の織布',inca?'#cf4529':linen,inca?'check':'clavi'),H=inca?785:925,W=inca?650:610;
   let rows=[[1397,222,118,0,0],[1318,215,142,0,3],[1160,204,152,0,5],[920,216,159,0,5],[1397-H,231,175,0,7]];
   for(let b=0;b<2;b++){
     let d=b?-1:1;
     grid(p,80,48,(u,v)=>[(u-.5)*W,d*v*H,front(u,v,b,rows,{fd:79,neck:.31})[0]]);
     if(!inca)for(let s of [-1,1]){
       grid(p,26,18,(u,v)=>{
         let a=v*PI,base=front(.5+s*.5,v*.375,b,rows,{fd:79,neck:.31})[0],q=armPos(s,.56*u,a,108-9*u,3);q[2]=d*abs(q[2]+6)-6;
         return [s*(W/2+u*302),d*v*H*.375,blend(base,q,sat(u*4))]
       })
     }
   }
   const L=W/2+(inca?0:302);
   p.guides.push([[-L,0],[-W*.155,0]],[[W*.155,0],[L,0]]);p.slit=[[-W*.155,0],[W*.155,0]];
 }

 function wafuku(heian){
   const colors=heian?['#e6b14c','#da6546','#a23936','#eed5b8','#a55668']:['#215a69'];
   for(let j=0;j<colors.length;j++){
    const c=colors[j],layer=j+1,m=heian?'plum':'flower',gap=(colors.length-1-j),hem=heian?40+gap*-6+j*11:97;
    const row=[[1404+j*4,218+j*4,117+j*5,0,0],[1315,208+j*5,153+j*6,0,2],[1190,199+j*5,161+j*6,0,4],[1040,heian?224+j*7:186,heian?174+j*7:139,0,3],[870,231+j*8,173+j*8,0,5],[470,heian?314+j*10:224,heian?241+j*10:165,heian?-67:0,7],[hem,heian?426+j*10:247,heian?360+j*10:181,heian?-158:0,9]];
    function seam(s,u,v,b){
      const r=interp(row,v), a0=b?PI:mix(.36,heian?-.29:-.79,sat(v*(heian?3.5:2.8))),a=mix(a0,PI/2,u),q=loft(r,a,14);
      q[0]*=s;
      if(!b)q[2]+=(s===1?24:5)*(1-u);
      const neckline=sat(1-u*4);
      q[2]=mix(q[2],(b?-1:1)*(neckline*87+2),sat(1-v*6)**2.4);
      q[1]-=(-9+32*u**4+neckline*(b?5:18))*sat(1-v*6);
      return q
    }
    for(let s of [-1,1]){
      let side=s<0?'右':'左',prefix=(heian?(j+1)+'層 ':'')+side;
      let p=piece(prefix+'身頃',c,m,layer), ok=piece(prefix+'衽',c,m,layer);
      for(let b=0;b<2;b++){
       grid(p,36,48,(u,v)=>[u*385,(b?-1:1)*v*(row[0][0]-hem),seam(s,b?u:.3+.7*u,v,b)]);
      }
      p.guides.push([[0,0],[385,0]]);
      grid(ok,15,48,(u,v)=>[u*166,v*(row[0][0]-hem),seam(s,u*.3,v,0)]);
      let neck=piece(prefix+'衿',heian?c:'#f2d59b','border',layer);
      grid(neck,6,48,(u,v)=>[u*49,v*(row[0][0]-hem),vadd(seam(s,u*.098,v,0),[0,1,6])]);
      let sl=piece(prefix+'袖',c,m,layer),W=heian?488-j*17:458,H=heian?623-j*19:461;
      for(let b=0;b<2;b++){
       grid(sl,42,30,(u,v)=>{
        let X=202+(heian?411-j*14:391)*u+9*j,Y=1402-492*u+5*j-15*sin(u*PI);
        let x=X+v*24-73*v*u,y=Y-v*(H-70*u),z=(b?-1:1)*(99+j*6+13*cos(u*PI*5))*sin(PI*(v**.65))**.55-6;
        return [u*W,(b?-1:1)*v*H,[s*x,y,z]]
       })
      }
      sl.guides.push([[0,0],[W,0]]);
    }
   }
   if(!heian){
     belt(1073,224,193,158,'#cd8544','obi','帯',0,4);
     tape('帯の結び',gold,'obi',[[-137,1134,-194],[0,1098,-231],[135,1137,-194]],153,5)
   }
 }
 function medieval(){
    const c='#8b5336',rows=[[1397,188,108,0,0],[1301,195,146,0,2],[1210,185,146,0,2],[1050,161,131,0,4],[885,218,158,0,8],[623,244,185,0,10],[397,284,222,0,13]];
    function a(v){return 1.57-sat((v-.5)*2)*.63}
    for(let s of [-1,1]){
      let p=piece(s===1?'前身頃':'後身頃',c,'wool');
      grid(p,80,48,(u,v)=>{
        let q,d=0;
        if(v<=.5)[q,,d]=front(u,v,s<0?1:0,rows,{fd:68});
        else { q=loft(interp(rows,v),a(v)*(u*2-1),14);q[2]*=s }
        return [u*508,1397-interp(rows,v)[0]+d*max(0,1-v*2),q]
      });
      let g=piece((s===1?'左':'右')+'脇の三角まち',c,'wool');
      grid(g,36,24,(u,t)=>{
         let v=.5+t*.5,q=loft(interp(rows,v),PI/2+(PI/2-a(v))*(2*u-1),14);q[0]*=s;
         return [(u-.5)*348*t,1050-q[1],q]
      })
    }
    sleeves(c,'wool',1,[98,86,71,51]);belt(1055,177,147,45,'#40261e','border','革帯');
    tape('帯の垂れ','#492820','border',[[24,1063,153],[32,910,180],[21,720,209]],32)
 }
 function ruff(){
    let c='#293649';bod(c,'brocade',[...normal,[927,205,153,0,4]],{fd:48,seg:2});sleeves(c,'brocade',1,[92,131,112,64,51]);
    belt(1399,104,99,100,ink,'border','台衿');
    const p=piece('襞衿の長布',linen,'lace',4);
    grid(p,528,12,(u,v)=>{
     const a=tau*u,r=90+v*171,fl=sin(44*a);
     return [u*4690,v*179,[sin(a)*r,1431+fl*(16+v*23)-v*19,cos(a)*r-4]]
    });
    for(let j=1;j<88;j++)p.guides.push([[4690*j/88,0],[4690*j/88,179]]);
    belt(1060,168,133,32,gold,'','飾り帯')
 }
 function francaise(){
   const c='#8aabac',m='rose';
   const rs=[[1080,158,125,0,3],[1000,398,171,0,7],[918,561,222,0,9],[783,604,259,0,13],[412,626,289,0,14],[85,675,334,0,19]];
   wrap('ペティコート','#f0cdaa','rose',rs,{count:4,layer:1});
   wrap('前開きの上裙',c,m,rs.map(([y,x,z,b,d])=>[y,x+23,z+29,b,d]),{start:.49,end:tau-.49,count:4,layer:2});
   bod(c,m,normal,{fd:143,neck:.53,seg:2,layer:2});
   tape('胸当て','#ecc59d','rose',[[0,1256,155],[0,1184,162],[0,1070,137]],[208,156,32]);
   for(let s of [-1,1]){
     tape('胸飾り',wine,'border',[[s*122,1262,150],[s*97,1190,158],[s*39,1078,144]],24,4);
     const trim=piece('前端の飾り','#e8be90','lace',4), rr=rs.map(([y,x,z,b,d])=>[y,x+26,z+33,b,d]);
     grid(trim,7,50,(u,v)=>{let r=interp(rr,v),a=.49+(u-.5)*40/(r[1]*.88);return [u*40,v*1190,loft(r,s*a,14)]});
   }
   sleeves(c,m,.56,[96,87,81,100],'肘丈の袖',2);
   sleeves(linen,'lace',.68,[74,62,62,74,147],'袖口の下飾り',1);
   let p=piece('背中の箱ひだ',c,m,4);
   grid(p,56,52,(u,v)=>{
      const [y,z,w]=interp([[1392,-73,139],[1300,-150,157],[1080,-202,188],[918,-287,224],[412,-368,303],[73,-414,367]],v);
      return [u*835,v*1390,[(u*2-1)*w,y,z+18*cos(u*PI*12)+37*(2*u-1)**2]]
   });
   for(let i=1;i<12;i++)p.guides.push([[i*835/12,0],[i*835/12,1390]])
 }
 function victorian(bustle){
   const c=bustle?'#7d3244':'#416684',m=bustle?'brocade':'dots',f=bustle?'#c99d77':'#e2be8b';
   let rs=bustle?[[1080,154,121,0,1],[964,205,271,-103,5],[860,241,336,-171,7],[620,256,334,-166,10],[303,291,365,-160,11],[74,334,458,-205,14]]:
   [[1070,152,120,0,2],[1004,293,246,0,10],[861,438,384,-8,13],[637,535,475,-13,16],[346,591,542,-23,18],[84,625,574,-37,20]];
   wrap('スカート',c,m,rs,{count:bustle?6:8,f:24});
   bod(c,m,normal,{seg:3,fd:bustle?42:114,neck:bustle?.31:.52});
   sleeves(c,m,bustle?.97:.43,bustle?[92,99,74,56]:[95,123,129,96]);
   belt(1061,164,142,45,f,'border','ウエストベルト');
   if(!bustle){
    for(let i of [2,3,4]){
     let a=rs[i],b=rs[i+1];
     wrap('段飾り '+(i-1),f,'lace',[a,b].map(([y,x,z,o,d],k)=>[y-k*3,x+9+12*k,z+9+12*k,o,d]),{count:2,f:24,layer:2,extra:(q,t,v)=>[q[0],q[1]+13*sin(12*t)*v,q[2]]})
    }
   }else{
    wrap('後ろにたくし上げる布','#b9655e','rose',[[1058,177,155,-9,4],[983,240,338,-120,14],[890,280,411,-180,21],[790,295,415,-207,24],[693,277,361,-210,14]],{start:1.2,end:tau-1.2,count:2,layer:2,extra:(q,t,v)=>[q[0],q[1]+v*90*cos(t*3),q[2]]});
    wrap('前掛け状の上裙','#9b4552','brocade',[[1050,174,149,0,3],[956,231,262,-61,9],[824,276,328,-112,8],[639,295,347,-111,9]],{start:-1.88,end:1.88,layer:2,extra:(q,t,v)=>[q[0],q[1]+v*(1-cos(t))*142,q[2]]});
    belt(1383,99,93,65,f,'lace','立ち衿')
   }
 }

 function sari(){
   bod('#2d6760','gold',normal,{fd:97});
   sleeves('#2d6760','gold',.35,[101,99,93]);
   const p=piece('サリーの一枚布','#a7273a','sari',2);
   // From tucked edge, around waist, across chest and over the wearer's left shoulder.
   function pose(u,v){
     if(u<=.58){
       let t=u/.58,fold=sat((t-.445)/.29),a=(t-fold*.24)/.76*(tau*1.92)-.69;
       let r=interp([[1083,167,138,0,3],[896,213,168,0,5],[665,224,176,0,9],[92,251,210,0,15]],v);
       const dx=14*t+22*sin(fold*11*PI)*sin(PI*fold);r[1]+=dx;r[2]+=dx;
       return loft(r,a,18)
     }
     let q=pose(.58,v),d=sin(PI*10*v),z=16*d;
     return interp([q,[-157+v*305,1230-v*396,186+z+v*57],[56+v*208,1360-v*224,176+z],[111+v*146,1444-v*72+9*d,16],[132+135*v,1389-v*57,-140+z],[105+203*v,1080-v*49,-202+z],[73+244*v,611-v*84,-242+z]],(u-.58)/.42)
   }
   grid(p,300,56,(u,v)=>[u*5400,v*1020,pose(u,v)]);
   for(let x of [.46*.58,.75*.58,.58,.79])p.guides.push([[5400*x,0],[5400*x,1020]])
 }
 function modern(n){
   if(n===15){
    bod('#155361','deco',[[1397,169,115,0,1],[1302,174,135,0,2],[1202,178,143,0,3],[1040,193,148,0,3],[885,213,161,0,4]],{fd:156,neck:.54,w:604});
    belt(894,226,178,61,gold,'border','腰の切替帯');
    wrap('腰下のひだ布','#194957','deco',[[873,229,175,0,8],[656,241,184,0,14],[496,257,201,0,16]],{count:2,w:1590,f:24,top:()=>0,extra:(q,a,v)=>[q[0],q[1]-21*cos(12*a)*v**4,q[2]]})
   }
   if(n===16){
    wrap('プリーツスカート','#293342','',[[1040,130,103,0,4],[908,250,198,0,10],[678,358,308,0,15],[284,456,418,0,23]],{count:4,w:3690,f:36,n:360});
    bod('#f3e6c8','buttons',[[1398,185,111,0,0],[1322,185,137,0,0],[1219,174,155,0,1],[1070,145,117,0,1],[977,250,218,0,1],[898,302,257,0,2]],{seg:3,fd:151,V:true,layer:2});
    sleeves('#f3e6c8','',.96,[94,82,68,55],'袖',2);
    for(let s of [-1,1])tape('折り衿',linen,'',[[s*75,1393,81],[s*96,1302,136],[s*2,1176,156]],[42,102,8])
   }
   if(n===17){
    bod('#d95234','mod',[[1397,172,106,0,0],[1307,177,134,0,0],[1225,176,145,0,1],[1031,198,158,0,2],[865,235,179,0,3],[622,292,214,0,4]],{fd:78,neck:.37});
    belt(1375,104,87,64,linen,'','折り返し衿');
    for(let s of [-1,1]){let p=piece('パッチポケット',ink,'mod',2);grid(p,16,12,(u,v)=>{let a=s*(.34+u*.46),r=interp([[912,230,178,0,3],[865,235,179,0,3],[766,259,193,0,3]],v);return [u*108,912-r[0],vadd(loft(r,a,14),[0,0,5])]})}
   }
   if(n===18){
    const rs=[[1398,190,112,0,3],[1300,192,144,0,9],[1215,177,146,0,10],[1060,161,131,0,9],[897,235,171,0,13],[730,288,203,0,15],[460,327,234,0,17]];
    bod('#3753a6','wave',rs,{n:240,w:1410,f:60,fd:88});
    sleeves('#394ca1','wave',.71,[101,119,91,163])
   }
 }
 if(id===1){
    let p=piece('毛皮の肩掛け','#965436','hide');
    grid(p,120,20,(u,v)=>{
     let a=(u-.5)*(tau-.23),r=96+v*(445+19*sin(7*a)+11*sin(13*a)+17*cos(5*a)),rows=[[1410,91,88,0,2],[1370,242,154,0,5],[1250,348,211,0,9],[1121,431,249,0,15],[1020,463,256,0,17]],q=loft(interp(rows,v),a+PI,12);
     q[1]+=v**3*(19*sin(7*a)+11*sin(13*a)+17*cos(5*a));
     return [r*sin(a*.69),-r*cos(a*.69),q]
    });
    for(let i=0;i<2;i++)tape('前ひも '+(i+1),'#572e20','',[[39+6*i,1347-58*i,166+24*i],[0,1328-58*i,190+28*i],[-39-6*i,1347-58*i,170+27*i]],14)
 }
 if(id===2)tarkhan();
 if(id===3){
   let rows=[[1396,204,118,0,1],[1317,217,147,0,1],[1202,204,154,0,1],[1050,181,147,0,2],[880,233,184,0,3],[636,257,194,0,5]];
   for(let k=0;k<12;k++){
    let p=piece('毛皮のはぎ '+(k+1),['#5d3424','#c68a53','#70452c','#d89c63'][k%4],'hide');
    grid(p,14,36,(u,v)=>{
      let r=interp(rows,v),a=(k+u)*(tau-.14)/12+.07+sin((u+k)*5+v*8)*.021,q=loft(r,a,12);
      q[1]+=sat(1-v*5)*16;q[2]*=1-.7*sat(1-v*5)*sat(1-abs(cos(a)));
      q[1]-=sat(1-v*5)*70*abs(cos(a))**5+v**5*(21*sin(6*a)+8*cos(a*11));
      return [(u-.5)*(r[1]+r[2])*PI/12+sin(5*(k+u)+v*8)*5,1396-q[1],q]
    })
   }
   belt(1053,194,162,54,'#4e3026','','革帯')
 }
 if(id===4)pleatDress();
 if(id===5||id===8)loom(id===8);
 if(id===6||id===10)wafuku(id===6);
 if(id===7)medieval();
 if(id===9)ruff();
 if(id===11)francaise();
 if(id===12||id===13)victorian(id===13);
 if(id===14)sari();
 if(id>14)modern(id);
 // Boundary rings come from the planar mesh. Shared grid edges cancel, including shoulder folds.
 for(let p of ps){
   let edges=[...p.edges.values()];delete p.edges;
   p.loops=[];
   while(edges.length){
     let {x,y,k,l}=edges.pop(),line=[x,y];
     while(l!==k){let j=edges.findIndex(e=>e.k===l||e.l===l);if(j<0)throw Error(p.name+' open boundary');
       let e=edges.splice(j,1)[0],fw=e.k===l;line.push(fw?e.y:e.x);l=fw?e.l:e.k}
     line.pop();
     let loop=line.filter((pt,i)=>{let a=line[(i+line.length-1)%line.length],b=line[(i+1)%line.length];return abs((pt[0]-a[0])*(b[1]-pt[1])-(pt[1]-a[1])*(b[0]-pt[0]))>.00001});
     if(loop.length>=3)p.loops.push(loop)
   }
   const xs=p.xy.map(a=>a[0]),ys=p.xy.map(a=>a[1]);p.x=min(...xs);p.y=min(...ys);p.w=max(...xs)-p.x;p.h=max(...ys)-p.y;
   if(!p.loops.length||!isFinite(p.w+p.h)||p.xyz.some(v=>!Number.isFinite(v[0]+v[1]+v[2])))throw Error('invalid '+p.name);
 }
 Object.defineProperty(ps,'look',{value:id});

 for(let p of ps){
   const sleeve=/袖/.test(p.name);
   for(let {a,n,h} of p.grids)for(let j=0,k=a;j<=h;j++)for(let i=0;i<=n;i++,k++){
      let q=p.xyz[k],x=q[0],y=q[1],z=q[2],X=abs(x);
      if((!sleeve||X<185)&&y>870&&y<1418){
        const e=sat((1418-y)/90)*sat((y-870)/100)*sat((254-X)/66);
        q[0]+=x*.049*e;q[2]+=z*.061*e
      }
      // Keep limb holes and joined boundaries fixed when adding surface fluting.
      if(sleeve&&X>130&&X<340){
        const puff=sat((X-130)/65)*sat((340-X)/90)*sat((y-1170)/98);
        q[1]+=puff*(id===2?35:16);q[2]+=puff*z*.18
      }
      if(detail&&y<1200&&!/帯|ひも|飾り/.test(p.name)){
        let fade=sin(PI*i/n)*sin(PI*j/h);
        const d=fade*min(3.5,(1200-y)*.013)*sin((p.xy[k][0]+sin(y*.011)*6)*.105+.001*y);
        q[2]+=d*z/(abs(z)+10);q[0]+=d*x/(X+30)
      }
   }
 }
 return ps
}
const texes=new Map();
function cloth(p){
 const {c,m}=p,ratio=['flower','plum','rose','brocade','dots'].includes(m)?Math.min(9,Math.max(1,Math.round(p.h/p.w))):1,key=c+m+ratio+(m==='buttons'?p.name:'');
 if(texes.has(key))return texes.get(key);
 const el=document.createElement('canvas');el.width=el.height=512;
 const cx=el.getContext('2d');let col='#e7bb79',white='#f9e9be';
 const rect=(x,y,w,h,f)=>{cx.fillStyle=f;cx.fillRect(x,y,w,h)};
 const circle=(x,y,r,f)=>{cx.fillStyle=f;cx.beginPath();cx.arc(x,y,r,0,tau);cx.fill()};
 function path(a,f,stroke=0){cx.beginPath();cx.moveTo(...a[0]);a.slice(1).forEach(t=>cx.lineTo(...t));if(stroke){cx.strokeStyle=f;cx.lineWidth=stroke;cx.stroke()}else{cx.fillStyle=f;cx.fill()}}
 function bloom(x,y,r,hue){
  for(let j=0;j<5;j++)circle(x+cos(j*tau/5)*r,y+sin(j*tau/5)*r,r*.8,hue);
  circle(x,y,r*.61,col);
 }
 rect(0,0,512,512,c);
 if(m==='check'){
  for(let y=0;y<16;y++)for(let x=0;x<8;x++)rect(x*64,y*32,64,32,(x+y)%2?'#26282d':'#ead9ba');
  path([[0,191],[256,107],[512,191],[512,321],[256,405],[0,321]],'#bd392d');
  for(let y of [1,505])rect(0,y,512,6,'#af4b38')
 }
 if(m==='clavi'){
   for(let x of [188,324]){
    rect(x-11,0,22,512,'#503347');rect(x-6,0,12,512,'#854352');
    for(let y=0;y<512;y+=12)circle(x,y,2.1,col)
   }
   for(let x of [167,345])for(let y of [49,463,218,294]){
    cx.save();cx.translate(x,y);cx.scale(1,.65);circle(0,0,14,'#643a49');bloom(0,0,5,col);cx.restore()
   }
   for(let y of [11,16,492,497])rect(0,y,512,3,'#713948')
   for(let x of [23,476])rect(x,0,13,512,'#713948')
 }
 if(m==='linen')for(let i of [11,18,490,498])rect(i,0,3,512,'#b29778');
 if(m==='greek'){
   for(let y of [9,100,477]){
    rect(0,y,512,21,'#6b3031');
    for(let x=0;x<512;x+=16)path([[x,y+3],[x+13,y+3],[x+13,y+17],[x+3,y+17],[x+3,y+8],[x+9,y+8],[x+9,y+13]],'#f0c981',2);
    rect(0,y-5,512,2,'#702c28');rect(0,y+24,512,2,'#702c28')
   }
 }
 if(['rose','flower','plum','brocade','dots','gold','sari'].includes(m)){
  let step=m==='dots'?24:m==='sari'?40:64;
  for(let j=-1;j<512/step+1;j++)for(let i=0;i<512/step+1;i++){
    let x=(i+j%2*.5)*step,y=j*step+13;
    if(m==='dots')circle(x,y,1.58,'#d6b276');
    if(m==='plum')bloom(x,y,5,'#ffd98e6e');
    if(m==='brocade'||m==='gold')path([[x,y-27],[x+20,y],[x,y+27],[x-20,y],[x,y-27]],'#e7c48658',2);
    if(m==='flower'&&sin(x*.01+y*.024)>.1){
     for(let k=0;k<3;k++){cx.strokeStyle='#daaa66';cx.lineWidth=1.6;cx.beginPath();cx.arc(x+4,y+9,24+k*4,PI*.7,PI*1.52);cx.stroke()}
     bloom(x,y,10,cos(y)>.3?'#e99870':'#efe2c1');bloom(x+14,y-22,4,'#deaa65')
    }
    if(m==='rose'){
     path([[x-8,y+25],[x+3,y+10],[x-5,y-2],[x,y-26]],'#666d47',1.4);
     path([[x,y],[x-19,y-9],[x-13,y],[x,y+4]],'#758867');bloom(x+5,y+9,7,'#af535a');bloom(x-5,y-15,3,white)
    }
    if(m==='sari')path([[x,y-9],[x+2,y],[x,y+9],[x-2,y]],col)
  }
 }
 if(m==='sari'){
   for(let y of [0,481]){rect(0,y,512,31,'#d4a254');rect(0,y+5,512,4,'#752339');rect(0,y+22,512,4,'#752339')}
   for(let x=461;x<512;x+=10)rect(x,0,3,512,col)
 }
 if(['border','lace','obi'].includes(m)){
  for(let y of [19,43,462,486])rect(0,y,512,9,m==='lace'?'#95694f':white);
  if(m==='obi')for(let x=0;x<512;x+=48)path([[x-24,123],[x,370],[x+24,123]],'#793335',10);
  if(m==='lace')for(let i=0;i<512;i+=24)for(let j=1;j<6;j++)bloom(i,j*82,5,white)
 }
 if(m==='mod'){rect(0,424,512,46,'#213744');rect(0,470,512,23,linen)}
 if(m==='deco'){
   for(let j=0;j<6;j++)for(let i=0;i<9;i++){
     let x=i*64,y=j*96;
     for(let k=0;k<3;k++)path([[x-32,y-14*k],[x,y+40-14*k],[x+32,y-14*k]],k===0?col:'#deba7888',2.7);
     for(let k=0;k<4;k++)circle(x,y+54+k*7,2.1,white)
   }
 }
 if(m==='wave'){
   for(let i=0;i<4;i++){
    let a=[];for(let x=0;x<=512;x+=4)a.push([x,125+i*126+40*sin(x*.0123+i)]);
    path([...a,[512,512],[0,512]],['#1b778d','#243975','#884fa0','#303065'][i])
   }
 }
 if(m==='buttons'&&p.name==='前身頃 2')for(let i=0;i<5;i++)circle(257,180+i*55,12,'#886e48');
 let seed=55,rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<512;i+=3){rect(0,i,512,1,'#ffffff0a');rect(i,0,1,512,'#140d100b')}
 if(m==='hide'||m==='wool')for(let i=0;i<19000;i++)rect(rnd()*512,rnd()*512,1+rnd(),m==='wool'?2:10*rnd()+4,i%2?'#1b0e0a28':'#efdfc325');
 const tx=new T.CanvasTexture(el);tx.userData.repeat=ratio;tx.wrapT=T.RepeatWrapping;tx.colorSpace=T.SRGBColorSpace;tx.anisotropy=4;texes.set(key,tx);return tx
}
function makeMesh(positions,ids,mat,uv){
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(ids);
 if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.computeVertexNormals();mat.side=T.DoubleSide;
 return new T.Mesh(g,mat)
}
function sewing(p){
 let uv=[],map=cloth(p);
 for(let [x,y] of p.xy)uv.push((x-p.x)/p.w,1-(y-p.y)/p.h*map.userData.repeat);
 return makeMesh(p.xyz.flat(),p.idx,new T.MeshStandardMaterial({map,roughness:.86}),uv)
}
const pad=i=>String(i).padStart(2,'0'),dims=p=>Math.round(p.w)+' × '+Math.round(p.h),f2=n=>+n.toFixed(2);
function layout(ps){
 let sorted=ps.slice().sort((a,b)=>b.h-a.h),maxW=max(...ps.map(p=>p.w+80),1.15*sqrt(ps.reduce((s,p)=>s+(p.w+80)*(p.h+105),0))),x=38,y=70,W=0,h=0;
 for(let p of sorted){
   let w=max(128,p.w);
   if(x+w>maxW&&x>38){x=38;y+=h+118;h=0}
   p.left=x-p.x;p.top=y-p.y;p.rect=[x,y,p.w,p.h];
   x+=w+62;W=max(W,x);h=max(h,p.h)
 }
 return {W:Math.ceil(W),H:Math.ceil(y+h+56)}
}
function traced(ps){
 const {W,H}=layout(ps),d=[],lines=[];
 for(let [i,p] of ps.entries()){
   const tr=pts=>pts.map(([x,y])=>[x+p.left,y+p.top]),r=p.rect;
   const add=(a,l,close=false)=>d.push({k:close?'poly':'line',layer:l,p:tr(a),closed:close});
   const poly=(a,cl)=>'<'+cl+' points="'+tr(a).map(v=>v.map(f2).join(',')).join(' ')+'"/>';
   let s='<g data-i="'+i+'" fill="'+p.c+'" fill-opacity=".57" stroke="#283e3b"><title>'+pad(i+1)+' '+p.name+' · '+dims(p)+' mm</title>';
   for(let l of p.loops){add(l,0,true);s+=poly(l,'polygon')}
   s+='<g fill="none" stroke="#9c6938" stroke-dasharray="15 10">';
   for(let g of p.guides){add(g,1);s+=poly(g,'polyline')}
   s+='</g>';
   if(p.slit){add(p.slit,3);s+='<g stroke="#ce462b">'+poly(p.slit,'polyline')+'</g>'}
   s+='<text fill-opacity="1" x="'+r[0]+'" y="'+(r[1]-12)+'" stroke="none" fill="#283e3b">'+pad(i+1)+'</text></g>';lines.push(s);
   d.push({k:'text',layer:2,p:[[r[0],r[1]-15]],text:pad(i+1)+' '+p.name+'  '+dims(p),size:min(28,max(5,r[2]/(p.name.length+18)))})
 }
 return {W,H,d,lines}
}
function svg(ps,entry,screen=false){
 let {W,H,lines}=traced(ps),extra=screen?0:188+Math.ceil(ps.length/3)*47,scale=max(W,H),size=screen?min(scale*.036,84):32;
 if(!screen)W=max(W,1740);
 let bottom=screen?'':'<g fill="#243834" font-size="24"><text x="35" y="'+(H+38)+'" font-size="32">'+pad(entry.id)+'  '+entry.title+'　　mm　・　復元模式図　縫い代なし</text><text x="35" y="'+(H+85)+'">実線　輪郭　　破線　折り位置の目安　　朱線　頭を通す開き　　寸法は外接幅 × 高さ</text>'+ps.map((p,i)=>'<text x="'+(35+(i%3)*W/3)+'" y="'+(H+148+Math.floor(i/3)*47)+'">'+pad(i+1)+'　'+p.name+'　'+dims(p)+'</text>').join('')+'</g>';
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'mm" height="'+(H+extra)+'mm" viewBox="0 0 '+W+' '+(H+extra)+'" font-family="sans-serif" role="img" aria-label="'+entry.title+'の展開図"><g font-size="'+size+'" stroke-linejoin="round" stroke-width="'+(screen?scale/440:1.3)+'">'+lines.join('')+'</g>'+bottom+'</svg>'
}
function cad(ps){
 let d=AltSew.documentFor(traced(ps).d);d.layers[0].name='展開輪郭';d.layers[1].name='折り位置';d.layers[3].name='首の開き';return d
}
// glTF 2.0. One named mesh per pattern piece, metres and +Y up. Local flat positions follow the same element indices.
function pack(ps,entry,objects){
 let gl={asset:{version:'2.0',generator:'AltSpice / Dress History'},scene:0,scenes:[{name:entry.title,nodes:[]}],nodes:[],meshes:[],materials:[],accessors:[],images:[],textures:[],bufferViews:[],buffers:[]},offset=0,bytes=[],maps=new Map();
 function put(a,target){
   let v={buffer:0,byteOffset:offset,byteLength:a.byteLength};if(target)v.target=target;
   bytes.push([offset,new Uint8Array(a.buffer,a.byteOffset,a.byteLength)]);offset+=Math.ceil(a.byteLength/4)*4;
   return gl.bufferViews.push(v)-1
 }
 function acc(a,n,range=false){
   let o={bufferView:put(a,n===1?34963:34962),componentType:a instanceof Float32Array?5126:a instanceof Uint16Array?5123:5125,count:a.length/n,type:n===1?'SCALAR':'VEC'+n};
   if(range){
     let low=[Infinity,Infinity,Infinity],hi=low.map(x=>-x);
     for(let i=0;i<a.length;i++){low[i%3]=min(low[i%3],a[i]);hi[i%3]=max(hi[i%3],a[i])}
     o.min=low;o.max=hi
   }
   return gl.accessors.push(o)-1
 }
 objects.forEach((obj,i)=>{
   const n=i-1,p=ps[n],g=obj.geometry,tx=obj.material.map,name=i?pad(i)+' '+p.name:'LH01-F HD',attrs={POSITION:acc(g.attributes.position.array.map(x=>x*.001),3,true)};
   let normals=g.attributes.normal.array.slice();
   for(let j=0;j<normals.length;j+=3)if(hypot(normals[j],normals[j+1],normals[j+2])<1e-5)normals[j+1]=1;
   attrs.NORMAL=acc(normals,3);if(!i)attrs.COLOR_0=acc(g.attributes.color.array,3);
   const mat={name,doubleSided:true,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.89}};
   if(tx){
     let uv=g.attributes.uv.array.map((v,j)=>j%2?1-v:v);
     attrs.TEXCOORD_0=acc(uv,2);
     attrs._PATTERN_MM=acc(new Float32Array(p.xy.flat()),2);
     if(!maps.has(tx)){
       let raw=atob(tx.image.toDataURL('image/png').split(',')[1]),png=Uint8Array.from(raw,v=>v.charCodeAt(0));
       maps.set(tx,gl.textures.push({source:gl.images.push({bufferView:put(png),mimeType:'image/png'})-1})-1)
     }
     mat.pbrMetallicRoughness.baseColorTexture={index:maps.get(tx)}
   }else mat.pbrMetallicRoughness.baseColorFactor=[1,1,1,1];
   gl.materials.push(mat);
   gl.meshes.push({name,primitives:[{attributes:attrs,indices:acc(g.index.array,1),material:i}]});
   gl.scenes[0].nodes.push(i);gl.nodes.push({mesh:i,name,...(i?{extras:{pattern:i,originMm:[p.x,p.y],boundsMm:[p.w,p.h],layer:p.layer}}:{})})
 });
 gl.buffers.push({byteLength:offset});
 let data=new TextEncoder().encode(JSON.stringify(gl)),sz=Math.ceil(data.length/4)*4,total=28+sz+offset,bin=new Uint8Array(total),v=new DataView(bin.buffer);
 [0x46546c67,2,total,sz,0x4e4f534a].forEach((x,i)=>v.setUint32(i*4,x,true));
 bin.fill(32,20,20+sz);bin.set(data,20);v.setUint32(20+sz,offset,true);v.setUint32(24+sz,0x004e4942,true);
 for(let [pos,b] of bytes)bin.set(b,28+sz+pos);
 return bin
}
// A binding stores two joint indices per sample. Evaluating it never re-drafts the garment.
function bind(p,id){
 const count=p.xyz.length,rest=new Float32Array(p.xyz.flat()),out=rest.slice(),bones=[],flags=new Uint8Array(count),weights=new Float32Array(count);
 const A=new Uint8Array(count),B=new Uint8Array(count);
 const slot=k=>{if(!bones.includes(k))bones.push(k);return bones.indexOf(k)};
 let sleeve=/袖/.test(p.name),wide=id===6||id===10;
 for(let g of p.grids){
   for(let j=0,k=g.a;j<=g.h;j++)for(let i=0;i<=g.n;i++,k++){
     let [x,y,z]=p.xyz[k],X=abs(x),s=x>0?'L':'R',a='root',b='chest',t=sat((y-950)/177);
     const extension=sleeve&&(id===2||id===5)?g.n!==p.grids[0].n:sleeve;
     if(extension||id===1&&X>211){
        flags[k]=1;
        let u=wide?i/g.n:id===1?(X-160)/400:id===2?i/g.n:id===5?.56*i/g.n:
            (p.xy[k][1]-40*(1-cos((2*i/g.n-1)*PI))*(1-j/g.h))/528;
        if(u<.18){a='chest';b=s+'Arm';t=sat(u/.18)}
        else{a=s+'Arm';b=s+'Fore';t=sat((u-.375)/.238)}
     }else if(y<878&&id!==6&&id!==11&&id!==12&&id!==13){
        // Approximate the leg envelope. Loose fabric still moves relative to the guide.
        a='root';b=s+'Thigh';t=sat((886-y)/306)*sat(X/85)*sat(1.1-abs(z)/550)*.32*sat((y-70)/350)
     }
     A[k]=slot(a);B[k]=slot(b);weights[k]=t;
   }
 }
 function apply(frames){
  const mats=bones.map(k=>frames[k].elements);
  for(let i=0,j=0;i<count;i++,j+=3){
    let a=mats[A[i]],b=mats[B[i]],s=weights[i],x=rest[j],y=rest[j+1],z=rest[j+2];
    for(let c=0;c<3;c++)out[j+c]=(1-s)*(a[c]*x+a[c+4]*y+a[c+8]*z+a[c+12])+s*(b[c]*x+b[c+4]*y+b[c+8]*z+b[c+12])
  }
  return out
 }
 return {apply,out,rest,flags}
}
function assemble(id,detail=true){
 const panels=draft(id,detail),binding=panels.map(p=>bind(p,id));
 const sim={id,panels,binding,update(frames,dt=0,playing=true){
   for(let b of binding)b.apply(frames);
   sim.drape?.update(frames,dt,playing)
 },reset(){sim.drape?.reset()}};
 if(root.SewDrape)sim.drape=SewDrape.build(sim);
 return sim
}
function bakeForm(form){
 let positions=[],normals=[],colors=[],indices=[],v=new T.Vector3();form.group.updateMatrixWorld(true);
 form.group.traverse(m=>{
   if(!m.isMesh)return;
   const g=m.geometry,offset=positions.length/3,c=m.material.color;
   for(let i=0;i<g.attributes.position.count;i++){
     positions.push(...v.fromBufferAttribute(g.attributes.position,i).applyMatrix4(m.matrixWorld).toArray());
     normals.push(...v.fromBufferAttribute(g.attributes.normal,i).transformDirection(m.matrixWorld).toArray());
     const rgb=g.attributes.color;
     if(rgb)colors.push(c.r*rgb.getX(i),c.g*rgb.getY(i),c.b*rgb.getZ(i));
     else colors.push(c.r,c.g,c.b)
   }
   for(let i of g.index.array)indices.push(offset+i)
 });
 let g=new T.BufferGeometry();g.setIndex(indices);
 for(let [k,a] of Object.entries({position:positions,normal:normals,color:colors}))g.setAttribute(k,new T.Float32BufferAttribute(a,3));
 return {geometry:g,material:{}}
}
function display(id,detail,scene){
 const sim=assemble(id,detail),ps=sim.panels,objects=ps.map(sewing);
 objects.forEach((m,i)=>{m.name=ps[i].name;scene.add(m)});
 function update(pose,dt,playing){
   sim.update(pose,dt,playing);
   for(let i=0;i<objects.length;i++){
     const m=objects[i],g=m.geometry,attr=g.attributes.position;attr.array.set(sim.binding[i].out);attr.needsUpdate=true;
     g.computeVertexNormals();m.frustumCulled=false
   }
 }
 function dispose(){
   for(let m of objects){scene.remove(m);m.geometry.dispose();m.material.dispose()}
   texes.forEach(t=>t.dispose());texes.clear()
 }
 function select(i){objects.forEach((m,k)=>{m.visible=i<0||k===i})}
 function exportFile(format,form){
   if(format==='glb')return pack(ps,catalog[id-1],[bakeForm(form),...objects]);
   if(format==='svg')return svg(ps,catalog[id-1]);
   let d=cad(ps);return format==='dxf'?AltCAD.writeDXF(d,d.items):JSON.stringify(d)
 }
 return {update,sim,ps,objects,select,dispose,exportFile,reset:()=>sim.reset?.(),figure:()=>svg(ps,catalog[id-1],true),tris:ps.reduce((s,p)=>s+p.idx.length/3,0)}
}
root.SewWardrobe={catalog,draft,assemble,display,cad,svg,bind};
if(typeof module!=='undefined')module.exports=root.SewWardrobe
})(globalThis,THREE);

