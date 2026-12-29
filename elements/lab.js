const el=id=>document.getElementById(id),press=(id,i)=>[...el(id).children].forEach((b,j)=>b.setAttribute('aria-pressed',j===i));
let page=0,us=false,gus=false,size=1,fine=false,states=structuredClone(start),active,mode=0,angle=0,playing=false,raf,signature='';
const sel=(name,label,options,value,wide=false)=>'<label '+(wide?'class="wide"':'')+'>'+label+'<select id="'+name+'">'+options.map(([x,t])=>'<option value="'+x+'" '+(x==value?'selected':'')+'>'+t+'</option>').join('')+'</select></label>';
function nutDefaults(){
 const t=thread(size,fine),s=states[2];s.Le=size===1?5.5:+(t.h*.8).toFixed(2);s.Dw=size===1?12:+(t.s*.92).toFixed(2);s.dh=size===1?9:+(t.d*1.12).toFixed(2);
}
function resizeSpec(i){
 size=i;
 const r=thread(i,false),q=r.d/8;
 if(!r.dual)fine=false;
 states[0].len=round6(25*q);states[0].F=round6(3*q*q);
 if(r.k)Object.assign(states[1],{len:round6(35*q),T:round6(16*q**3),W:round6(5*q*q)});
 if(r.h){nutDefaults();states[2].F=round6(11*q*q)}
}
function controls(){
 pause();
 if(page<3&&!choices(page,us).some(([i])=>i===size)){
   resizeSpec(choices(page,us)[0][0]);fine=false;
   el('switchNote').textContent='前の径はこの製品の外形データがないため、収録した最小径に切り替えました。';
 }else el('switchNote').textContent='';
 const p=page,g=p===3,o=states[p],U=g?gus:us;
 press('chap',p);press('country',Number(U));press('view',mode);
 el('country').firstElementChild.textContent=g?'日本 ・ モジュール':'日本 M / S';
 el('country').lastElementChild.textContent=g?'米国 ・ DP':'米国 UN / UNM';
 el('task').textContent=['１回転で進む距離','板を挟む力','ナットが受ける力','歯から歯への伝達'][p];
 const inp=(key,title,min,max,step='any')=>'<label>'+title+'<input type="number" id="f_'+key+'" data-key="'+key+'" required min="'+min+'" max="'+max+'" step="'+step+'" value="'+o[key]+'"></label>';
 let s='';
 if(!g){
    const row=opts[size],r=thread(size,fine);
    const ps=r.mini?[[0,r.P]]:[[0,row[2]+(us?(row[0]==='#0'?' UNF':' UNC'):' 並目')]];
    if(row[3])ps.push([1,row[3]+(us?' UNF':' 細目')]);
    s=sel('size','呼び径・系列',choices(p,us).map(([i,t])=>[i,t.name+(p===0&&t.bare?' ねじ部':'')]),size)+sel('pitch',us&&!r.mini?'山数（TPI）':'ピッチ P（mm）',ps,Number(fine));
    if(p<2)s+=inp('len',r.bare?'軸長 L（mm）':'首下 L（mm）',.1,Math.min(80,round6(row[3]?(us?25.4/row[3]:row[3])*62:r.P*62)));
    if(p===0)s+=inp('turns','回転数 N（回）',0,100)+inp('F','引張力 F（kN）',0,100);
    if(p===1)s+=inp('T','締付 T（N·m）',0,150)+inp('K','トルク係数 K',.05,.6)+inp('W','外力 W（kN）',0,100)+inp('C','内力係数 C',0,.99);
    if(p===2)s+=inp('F','軸力 F（kN）',0,1000)+inp('Le','有効長 Lₑ（mm）',.01,short(thread(size,fine).h))+inp('Dw','座面外径 Dw（mm）',.01,short(thread(size,fine).s))+inp('dh','通し穴 dₕ（mm）',.01,short(thread(size,fine).s));
 }else{
   s=sel('module',gus?'径節 DP（歯/in）':'モジュール m（mm）',(gus?[6,8,10,12,16]:[1,1.25,1.5,2,2.5,3,4]).map(x=>[x,x]),o.m)+inp('b','歯幅 b（mm）',1,100);
   s+=inp('z1','入力歯数 z₁',18,48,2)+inp('z2','出力歯数 z₂',18,48,2)+inp('T','トルク T₁（N·m）',0,200)+inp('n','回転 n₁（rpm）',0,30000);
   s+='<details class="wide" id="material"><summary>材料の弾性係数とポアソン比</summary><div class="fields">'+inp('E1','E₁（GPa）',1,600)+inp('v1','ν₁',0,.49)+inp('E2','E₂（GPa）',1,600)+inp('v2','ν₂',0,.49)+'</div></details>';
 }
 el('fields').innerHTML=s;
 if(!g){
   el('size').onchange=e=>{resizeSpec(+e.target.value);controls()};
   el('pitch').onchange=e=>{fine=!!+e.target.value;controls()};
 }else el('module').onchange=e=>{states[3].m=+e.target.value;refresh()};
 refresh(true)
}
function err(msg){
 el('err').hidden=!msg;el('err').textContent=msg;
 ['json','svg','glb'].forEach(k=>el(k).disabled=!!msg);
 el('analysis').hidden=el('metrics').hidden=el('lesson').hidden=el('output').hidden=!!msg;
 el('saved').textContent='';
 if(msg){pause();el('spec').textContent='図は直前に計算できた条件です。';el('sku').textContent='入力を確認してください';el('spin').hidden=true;}
}
function refresh(reset=false){
 el('transfer').hidden=true;
 const o={...states[page]};
 for(const f of el('fields').querySelectorAll('input')){
  if(!f.validity.valid){
   if(f.closest('details'))f.closest('details').open=true;
   err(f.parentNode.textContent+' は '+f.min+'〜'+f.max+(f.step==='2'?' の偶数':' の数値')+'を指定してください。');return
  }
  o[f.dataset.key]=+f.value;
 }
 const p=page,r=calc(p,o,size,fine,gus);
 if(p===2 && !(o.Dw>o.dh && o.dh>r.d)){err('通し穴は呼び径 '+fmt(r.d)+' mm より大きく、座面外径より小さくしてください。');return}
 err('');states[p]=o;active=r;
 el('sku').textContent=p===3?(gus?fmt(r.DP)+' DP':'m '+fmt(r.m))+'   ·   '+r.z1+' → '+r.z2+' 歯':r.code+(p<2?'   /   L '+fmt(r.len):'   /   六角');
 const tableInfo=fine?'<br>細目での外形は並目と同じとした比較模型です。':'';
 const labelUS=['ASME B18.6.3','ASME B18.2.1','ASME B18.2.2'],labelJ=['JIS B 1111 本体','JIS B 1180 本体','JIS B 1181 本体・スタイル1'];
 const spec=p===3?'圧力角 20°、転位なし、標準中心距離。歯数は模型の都合で18〜48の偶数。'+(gus?' DP は径節。歯形の仮定は日本側と共通です。':''): (us?labelUS:labelJ)[p]+' の寸法例<br>'+['頭径 '+fmt(r.pan)+'、高さ '+fmt(r.pk)+' mm（上限）','二面幅 '+fmt(r.s)+'、頭高さ '+fmt(r.k)+' mm','二面幅 '+fmt(r.s)+'、高さ '+fmt(r.h)+' mm'][p]+tableInfo;
 el('spec').innerHTML=r.bare?'頭部のないねじ部の模型。軸長・荷重は実験用の仮定です。':spec;
 if(p<3&&r.d<6)el('spec').innerHTML+='<br>径の変更時は荷重を径の2乗、トルクを3乗で仮設定します。推奨値ではありません。';
 const cells=p===0?[['１回転の送り',r.P,'mm',4],[fmt(r.turns)+' 回の送り',r.advance,'mm'],['引張応力',r.sigma,'MPa',1]]:
 p===1?[['初期軸力',r.Fi,'kN'],['ボルト軸力',r.Fb,'kN'],['残留締付力',r.clamp,'kN']]:
 p===2?[['かかり山数相当',r.Ne,'山',2],['有効座面積',r.Ab,'mm²',2],['平均座面圧',r.pb,'MPa',1]]:
 [['出力回転数',r.n2,'rpm',1],['正面かみ合い率',r.eps,''],['円周力',r.Ft,'N',1]];
 el('metrics').innerHTML=cells.map(([label,v,u,k])=>'<div><small>'+label+'</small><strong>'+fmt(v,k)+'<em>'+u+'</em></strong></div>').join('');
 let msg='',action='',warn=false;
 if(p===0){
   const alt=thread(size,!fine);
   msg='同じ '+r.name+' で'+(fine?'並目':'細目')+'にすると、'+fmt(r.turns)+' 回の送りは <b>'+fmt(r.advance)+' → '+fmt(alt.P*r.turns)+' mm</b>、有効断面積は <b>'+fmt(r.As,2)+' → '+fmt(alt.As,2)+' mm²</b>。';
   action=fine?'並目に替える':'細目に替える';
   if(!r.dual){msg='1 回転の送りは '+fmt(r.P,5)+' mm。長さ 1 mm には '+fmt(1/r.P,3)+' 回転が必要です。';action='1回転にする'}
   if(r.advance>r.len)msg+=' 送りは理論値で、軸の長さを超えます。';
 } else if(p===1){
   warn=r.W>=r.sep||r.eta>=1;msg='外力が <b>'+fmt(r.sep)+' kN</b> に達すると接合面が離れます。'+(r.W>=r.sep?'現在は締付力が消え、ボルトが外力を全て受けます。':'今は板が押し合い、ボルトには外力の '+fmt(r.C*100)+'% が加わります。');
   if(r.eta>=1)msg+=' 保証荷重の参考値以上です。弾性計算の適用に注意してください。';action='軸力をナットへ渡す';
 } else if(p===2){
   warn=r.eta>=1||r.Ne<1;msg='同じ軸力で座面を広げると平均座面圧は下がります。'+(r.Sn?'ナットの保証荷重例 '+fmt(r.Sn,2)+' kN に対する軸力の比は <b>'+fmt(r.eta*100,1)+'%</b>。':'この条件の保証荷重は未収録です。');
   if(r.Ne<1)msg+=' 有効長が1ピッチ未満です。平均値の扱いに注意してください。';action=r.k?'ボルトの条件を見る':'小ねじの条件を見る';
 }else{
   msg='歯幅を '+fmt(r.b)+' → '+fmt(r.b*(r.b<=50?2:.5))+' mm とすると、入力側の曲げ応力は <b>'+fmt(r.s1,1)+' → '+fmt(r.s1/(r.b<=50?2:.5),1)+' MPa</b>、接触圧は <b>'+fmt(r.ph,1)+' → '+fmt(r.ph/root(r.b<=50?2:.5),1)+' MPa</b>。';
   action=r.b<=50?'歯幅を２倍にする':'歯幅を半分にする';
 }
 el('lesson').className=warn?'warn':'';
 el('lesson').innerHTML='<div>'+msg+'</div><button id="tryIt">'+action+'</button>';
 el('transfer').replaceChildren();
 el('transfer').hidden=p!==1;
 if(p===1){const bt=el('tryIt');bt.textContent=fmt(r.Fb)+' kN をナットへ渡す';el('transfer').appendChild(bt)}
 el('tryIt').onclick=()=>{
   if(p===0){if(r.dual)fine=!fine;else o.turns=1}
   if(p===1){states[2].F=+r.Fb.toFixed(6);page=2}
   if(p===2)page=r.k?1:0;
   if(p===3)o.b*=o.b<=50?2:.5;
   controls();
 };
 if(p===1 && us)el('spec').innerHTML+='<br>首下長とねじ部長さは説明用に簡略化。';
 el('note').textContent='設計JSONは AltSpice の「3D設計」→「開く」で編集できます。'+(p===3?'JSONは歯形の点数を減らした模型です。GLBは曲線を細かく分割しています。両方とも初期角度で出力します。':'JSONはねじ山を省いた外径・内径の模型です。GLBは右一条ねじの基準山形をらせん状に近似します。'+(p===0&&!r.bare?'十字穴はGLBでは概形、JSONでは省略しています。':''))+' 加工用の形状ではありません。';
 explain(p,r);evaluateSpec(p,r);
 updateDrawing(reset)
}
function updateDrawing(reset=false){
 const p=page,r=active;
 el('visual').hidden=!!mode;el('solid').hidden=!mode;el('spin').hidden=!(p===3&&!mode);
 press('view',mode);
 const key=JSON.stringify([p,size,fine,r.len,r.z1,r.z2,r.m,r.b,gus]);
 if(mode){
   pause();
   try{if(signature!==key||reset){show3(p,r,reset);signature=key}else render3();
     el('spec').innerHTML+='<br>ドラッグで回転、ホイールで拡大縮小。';
   }catch(e){mode=0;el('saved').textContent='3D表示には WebGL が必要です。GLB の保存は利用できます。';updateDrawing();console.error(e)}
 }else draw()
}
function draw(){
 el('visual').innerHTML=diagram(page,active,angle*deg);
 if(page===3){const i=el('spin').querySelector('input');i.value=angle;el('degrees').textContent=Math.round(angle)+'° → '+fmt(-angle/active.i,1)+'°'}
}
function pause(){playing=false;cancelAnimationFrame(raf);el('play').textContent='再生'}
function play(){
 if(playing)return pause();
 playing=true;el('play').textContent='停止';
 let last=performance.now();
 function frame(tm){if(!playing)return;if(tm-last>=32){angle+=(tm-last)*.024;last=tm;if(angle>=360){angle=360;pause()}draw()}if(playing)raf=requestAnimationFrame(frame)}
 if(angle>=360)angle=0;raf=requestAnimationFrame(frame)
}
el('play').onclick=play;el('spin').querySelector('input').oninput=e=>{pause();angle=+e.target.value;draw()};
el('fields').oninput=e=>{if(e.target.dataset.key)refresh()};
[...el('chap').children].forEach((button,i)=>button.onclick=()=>{pause();page=i;angle=0;controls()});
[...el('country').children].forEach((b,i)=>b.onclick=()=>{
 if(page===3){if(gus!==!!i){gus=!!i;states[3].m=gus?12:2}}
 else if(us!==!!i){us=!!i;const old=thread(size,fine);resizeSpec(old.mini&&old.d<1?opts.findIndex(v=>v[0]===(us?old.d.toFixed(2)+' UNM':'S'+old.d)):size<6?size%3+(us?3:0):us?3:0)}
 controls()
});
[...el('view').children].forEach((b,i)=>b.onclick=()=>{mode=i;refresh(true)});
el('reset').onclick=()=>{pause();angle=0;mode=0;
 grade=6;fitClass='4H5';lifeKey='';inspectKey='';testContext='';publicPrograms.clear();
 if(page===3){gus=false;states[3]=structuredClone(start[3])}
 else{us=false;fine=false;size=1;for(let j=0;j<3;j++)states[j]=structuredClone(start[j])}
 controls()
};
function save(kind){
 const n='AltSpice-'+['Screw','Bolt','Nut','Gears'][page]+'-'+(page===3?active.z1+'-'+active.z2:active.code.replace(/[^a-zA-Z0-9]+/g,'-'));
 try{
  let data,type;
  if(kind==='svg'){data=diagram(page,active,angle*deg);type='image/svg+xml'}
  if(kind==='json'){const doc=design(page,active);for(const q of AltSolid.build(doc))q.g.dispose();data=JSON.stringify(doc,null,2);type='application/json'}
  if(kind==='glb'){const rows=models(page,active);data=AltSolid.glb(rows);for(const q of rows)q.g.dispose();type='model/gltf-binary'}
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=n+'.'+kind;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  el('saved').textContent=a.download+' を書き出しました。';
 }catch(e){el('saved').textContent='保存できませんでした。'+e.message;console.error(e)}
}
for(const k of ['svg','glb','json'])el(k).onclick=()=>save(k);
function explain(p,r){
 let body='',f=fmt;
 const eq=(formula,answer='')=>'<div class="math">'+formula+(answer?'<br><b>'+answer+'</b>':'')+'</div>';
 const box=(t,s)=>body+='<article><h3>'+t+'</h3><p>'+s.replace(/<div class="math">/g,'</p><div class="math">').replaceAll('</div>','</div><p>')+'</p></article>';
 const title=['らせんをほどくと、斜面になる','トルクから板を押す力まで','どこで荷重を受けているか','歯数から回転、歯幅から応力へ'][p];
 const lead=[
 'ここで扱う右一条の60°ねじなら、呼び径 d とピッチ P の2量から基本断面が決まります。なべ小ねじの外形に首下長さ L、頭径 dₖ、頭高さ k を足して5量。送りの計算に回転数 N、応力に単軸引張力 F を使います。',
 'ねじ部を首下全長に描く略図の5量は d、P、首下長さ L、二面幅 s、頭高さ k。締結の計算にはトルク T、トルク係数 K、外力 W、内力係数 C と、比較する保証荷重応力 Sₚ の5量を加えます。板を引き離す方向の静荷重を1本で受ける場合です。',
 '外形4量は呼び径 D、P、二面幅 s、高さ mₙ。評価に軸力 F、有効かみ合い長さ Lₑ、接触円環の外径 Dw、通し穴径 dₕ の4量を使い、保証荷重は別表で調べます。ボルトから渡した軸力はその時点の値です。',
 '一対の形を決める5量は m、z₁、z₂、共通歯幅 b、固定の圧力角 α。運転は T₁ と n₁ の2量、材料は両輪のヤング率 E とポアソン比 ν の4量。歯形係数は歯数から表を引きます。外歯の平歯車、標準歯たけ、転位なし、バックラッシなし、損失なしの計算です。'
 ][p];
 if(p<3){
 const U=r.us;
 if(r.mini){
  box('01　ミニチュアねじの呼び方','S と UNM はどちらもミリ表示です。'+eq('d = '+f(r.d)+' mm　　P = '+f(r.P)+' mm')+'同じ呼び径でも谷底形状や公差が異なります。相互に交換できるとは限りません。');
  box('02　谷径の違いを見る','60°の基準山形から求めます。表示は mm。'+eq('H = √3 P/2　　d₂ = d − 3H/4 = '+f(r.d2,5)+'<br>D₁ = d − 0.96P = '+f(r.D1,5)+'<br>d₃ ≈ d − '+(U?'1.1451814':'1.12')+'P = '+f(r.rootD,5)));
  box('03　谷径円での参考応力','谷底の丸み、公差や切欠き効果は省略しています。次の Aₛ はこの模型用の谷径円面積です。'+eq('Aₛ = π d₃²/4 ≈ '+f(r.As,6)+' mm²')+'強度区分の保証荷重には使いません。');
 }else{
 box('01　'+(U?'1インチの山数を読む':'山の間隔を読む'),(U?'番号ねじは d[in] = 0.060 + 0.013 × 番号。分数は外径のインチ値、次の数字は1インチ当たりの山数です。UNC が並目、UNF が細目です。':'Mに続く数字は呼び径です。軸に平行に測った隣り合う山の間隔がピッチ P です。')+eq(U?'d = '+r.d0+' × 25.4　　P = 25.4 / '+r.pf:'d = '+f(r.d)+'　　P = '+f(r.P),'d = '+f(r.d,5)+' mm　　P = '+f(r.P,5)+' mm')+(U?'1 in = 25.4 mm。以後は mm で計算します。':'細目では呼び径が同じでも山の間隔が変わります。')+' ねじの公差指定例は '+(U?'おねじ 2A、めねじ 2B。':r.d<=1.4?'おねじ 6h、めねじ 5H。':'おねじ 6g、めねじ 6H。')+' 図は公差を加える前の形です。');
 box('02　外径、有効径、内径','山角が60°なら、尖った仮想三角形の高さは底辺の √3/2 倍です。有効径では山と溝の幅が等しくなります。'+eq('H = √3 P / 2 = '+f(r.H,5)+' mm<br>d₂ = D₂ = d − 3H/4 = '+f(r.d2,5)+' mm<br>D₁ = d − 5H/4 = '+f(r.D1,5)+' mm')+'大文字 D₁ はめねじの基準内径です。おねじの実際の谷径には谷底の丸みや公差も関係します。');
 if(p<2)box('03　引張りを受け持つ断面','ねじ山の谷には外径いっぱいの金属がありません。ねじ部に働く引張応力には、規格系に応じた有効断面積を使います。'+eq('Aₛ ≈ (π/4)(d − '+(U?'0.9743':'0.9382')+' P)²',f(r.As,4)+' mm²'+(U?' = '+f(r.As/645.16,6)+' in²':''))+'外径から求める丸棒の面積 '+f(PI*r.d*r.d/4,2)+' mm² の '+f(r.As/(PI*r.d*r.d/4)*100,1)+'% です。'+(U?' UNの通常の引張応力面積を使用。材料・用途で指定式がある場合はそちらを優先します。':''));
 }
 if(p===0){
  box('04　何回でどこまで進むか','有効径の円筒を一周だけ開くと、底辺が πd₂、縦がリード ℓ の直角三角形になります。条数を j とすれば'+eq('ℓ = jP　　λ = arctan(ℓ / πd₂)<br>移動量 = Nℓ = '+r.turns+' × '+f(r.P,5),'一条で '+f(r.advance,4)+' mm、リード角 '+f(r.lam,3)+'°')+'二条なら隣の山の間隔 P を保ったまま、1回転で進む量は2倍です。');
  box('05　軸力を応力に換算する',eq('σ = F / Aₛ = '+f(r.F*1000)+' / '+f(r.As,4),f(r.sigma,2)+' MPa')+'1 kN は1,000 N。これは軸方向の平均的な引張応力です。頭の付け根の応力集中、十字穴のつぶれ、締付け時のねじりは別の評価です。');
  if(r.bare)box('06　軸の長さと山数',eq('L / P = '+f(r.len/r.P,3))+'全長の両端には不完全なねじ山ができるため、有効にかみ合う山数は別途確認します。');else box('06　なべ小ねじを図面にする','今回の頭は十字穴付きなべ形。'+eq('dₖ = '+f(r.pan,4)+' mm　　k = '+f(r.pk,4)+' mm<br>L = '+f(r.len)+' mm　　全長 ≈ '+f(r.len+r.pk,4)+' mm')+'頭の座面から先端までを L とします。十字穴 No.'+r.drive+' は選択した寸法例です。穴の輪郭と深さ、首下丸み、不完全ねじ部、先端形状は製品図で追加します。');
 }
 if(p===1){
  box('04　トルクを軸力に換算する','ボルトの伸びが、板を押す力を生みます。おねじとめねじ、座面の摩擦などを係数 K にまとめた経験式です。'+eq('T ≈ K d Fᵢ　　Fᵢ ≈ '+r.T+' / ('+r.K+' × '+f(r.d,4)+')',f(r.Fi)+' kN')+'N·m を mm で割ると kN になります。K は摩擦係数そのものとは異なり、潤滑や表面処理で動きます。入力値は実験条件です。');
  box('05　外力を二つのばねに分ける','ボルトの引張剛性 kᵦ と板の圧縮剛性 kᴄ を使い、端面から軸方向に荷重をかける場合を考えます。'+eq('C = kᵦ / (kᵦ + kᴄ)　　Wₛ = Fᵢ / (1 − C)<br>Fᴄ = max(0, Fᵢ − (1 − C)W)<br>Fᵦ = W + Fᴄ','離間外力 '+f(r.sep)+' kN<br>軸力 '+f(r.Fb)+' − 圧縮力 '+f(r.clamp)+' = 外力 '+f(r.W)+' kN')+'接触中は Fᵦ = Fᵢ + CW。板が離れた後は Fᴄ = 0、Fᵦ = W です。片当たり、偏心や曲げは含みません。');
  box('06　保証荷重と比較する',(U?'SAE J429 Grade 5 の対象径で Sₚ = 85,000 psi ≈ 586.1 MPa。':'一般機械用の強度区分8.8、呼び径16 mm以下の例で Sₚ = 580 MPa。')+eq('Fₚ ≈ Sₚ Aₛ = '+f(r.Fp,3)+' kN<br>σ = Fᵦ / Aₛ = '+f(r.sigma,2)+' MPa','Fᵦ / Fₚ = '+f(r.eta*100,2)+'%')+'規格表では丸めが入ります。保証荷重は規定試験の基準です。この比が100%未満でも疲労破壊、ゆるみ、座面陥没や離間が起こり得ます。');
 }
 if(p===2){
  box('03　何山がかかるか','面取りと両端の不完全な山を除いた、有効にかみ合う長さを Lₑ とします。'+eq('Nₑ = Lₑ / P = '+f(r.Le)+' / '+f(r.P,5),f(r.Ne,3)+' 山相当')+'高さ '+f(r.h,4)+' mm 全てを有効と仮定した上限は '+f(r.h/r.P,3)+' 山相当です。端数を含む長さの比で、各山の荷重は均等ではありません。');
  box('04　座面の陥没を考える','板の穴を除いた円環が全面で接触すると仮定します。二面幅 s と座面の接触外径 Dw は区別します。'+eq('Aᵦ = π(Dw² − dₕ²)/4 = '+f(r.Ab,3)+' mm²<br>pᵦ = F / Aᵦ',f(r.F*1000)+' / '+f(r.Ab,3)+' = '+f(r.pb,2)+' MPa')+'板材の許容面圧と比較する出発点です。座金を挟むと接触相手や外径が変わるため、接触面ごとに調べます。');
  box('05　ねじ面の荷重を見積もる','1山の接触面を軸方向に投影し、基準外径と内径の間の円環で近似します。'+eq('A′ ≈ π(d² − D₁²)Nₑ / 4 = '+f(r.Af,3)+' mm²<br>p′ ≈ F / A′',f(r.pfmean,2)+' MPa')+'全山均等負担を仮定した教材値です。実物の最初の山への集中や、ねじ山がせん断されて抜ける破壊の判定には、はめあいの限界寸法と双方の材料強度が要ります。');
  box('06　ナットの保証荷重',r.Sn?(U?'SAE J995 Grade 5、対象径の UNC で保証荷重応力120,000 psi を使った換算例です。':'JIS B 1052-2:2025 対応の ISO 898-2:2022 表5、並目・強度区分8の保証荷重例です。')+eq('Fₚₙ '+(U?'≈ 827.37 Aₛ N ≈ ':'= ')+f(r.Sn,3)+' kN','F / Fₚₙ = '+f(r.eta*100,2)+'%')+'試験用マンドレルでの保証荷重と、板が耐える座面圧は別々に調べます。':'この径とピッチは保証荷重例の対象外です。適用する製品規格・材料・強度区分で確認します。');
 }
 }else{
 box('01　円周を歯数で分ける','モジュール m は基準円直径を歯数で割った値。インチの径節 DP は直径1インチ当たりの歯数です。'+eq('m = 25.4 / DP = '+f(r.m,5)+' mm　　DP = '+f(r.DP,4)+'<br>p = πm = '+f(PI*r.m)+' mm　　s = p/2 = '+f(PI*r.m/2)+' mm<br>d = mz　　a = (d₁ + d₂) / 2','基準円径 '+f(r.d1)+'・'+f(r.d2)+' mm　軸間 '+f(r.a)+' mm')+'s は基準円上の歯厚。歯の大きさと圧力角を両輪で揃えます。');
 box('02　歯先と歯底を決める','基礎円に巻いた糸を張ってほどくと、先端がインボリュートを描きます。t は糸をほどいた角度（rad）、rᵦ = dᵦ/2。'+eq('x = rᵦ(cos t + t sin t)<br>y = rᵦ(sin t − t cos t)<br>dᵦ = d cos α　　dₐ = d + 2m　　d<sub>f</sub> = d − 2.5m')+'入力・出力の順で、基礎円径 '+f(r.db1)+'・'+f(r.db2)+'、歯先円径 '+f(r.da1)+'・'+f(r.da2)+'、歯底円径 '+f(r.df1)+'・'+f(r.df2)+' mm。工具が描く歯元の隅肉は省略しています。');
 box('03　回転とトルクを交換する','同じ時間に通る歯数は双方で同じです。外歯同士では回転方向が反転します。'+eq('i = z₂ / z₁ = '+f(r.i,4)+'　　n₂ = −n₁/i<br>|T₂| = iT₁　　動力 = 2π n₁T₁ / 60',f(r.n2,2)+' rpm　'+f(r.T2,2)+' N·m　'+f(r.power/1000,3)+' kW')+'出力回転数の負号は入力と逆回転という意味です。図の再生は観察用の低速で、両輪の角度比を保っています。モーターの回転数は動力と周速に反映します。');
 box('04　次の歯へ途切れずに渡せるか','作用線上の接触区間を、隣の歯との間隔である基礎円ピッチ pᵦ で割ります。rₐ と rᵦ は歯先円と基礎円の半径です。'+eq('pᵦ = πm cos α = '+f(r.pb,4)+' mm<br>g = √(rₐ₁² − rᵦ₁²) + √(rₐ₂² − rᵦ₂²) − a sin α<br>εα = g / pᵦ = '+f(r.approach+r.recess,4)+' / '+f(r.pb,4),f(r.eps,4)+'　　2対が接触する割合 '+f((r.eps-1)*100,1)+'%')+'1 < εα < 2 では、一周期のうち εα − 1 の割合で2対が接触します。幾何学的に連続する境目は1です。');
 box('05　力を三方向に読み分ける','トルクは力と腕の長さの積です。入力の基準円半径は d₁/2 mm。T₁ を N·mm に直してから割ります。'+eq('Fₜ = 2000 T₁ / d₁ = '+f(r.Ft,2)+' N<br>Fᵣ = Fₜ tan α = '+f(r.Fr,2)+' N<br>Fₙ = Fₜ / cos α = '+f(r.Fn,2)+' N','周速 πd₁n₁ / 60,000 = '+f(r.v,3)+' m/s')+'円周力 Fₜ が回転を伝え、半径方向の Fᵣ が軸を押し広げます。歯面法線力 Fₙ はこの二成分の合力です。平歯車の理想軸方向力は0です。');
 box('06　歯元が折れる方向の応力','Lewis 式は歯を片持ちはりとみなします。矩形断面の幅 b、厚さ t、力の腕 h なら σ = 6Fₜh/(bt²)。歯形の寄与を Y にまとめます。'+eq('σF ≈ Fₜ / (bmY)<br>Y₁ = '+f(r.Y1,5)+'　　Y₂ = '+f(r.Y2,5),'入力 '+f(r.s1,2)+' MPa　　出力 '+f(r.s2,2)+' MPa')+'20°全歯たけの Y は UNC Charlotte の表を線形補間。円ピッチを分母に使う定義 y とは Y = πy の関係です。動荷重と応力集中の補正は含みません。');
 box('07　歯面が押し合う圧力','ピッチ点で曲率半径 ρ = (d/2)sin α の二円筒に置き換え、1対が全荷重を受ける Hertz 線接触で見積もります。'+eq('1/R′ = 1/ρ₁ + 1/ρ₂<br>1/E′ = (1−ν₁²)/E₁ + (1−ν₂²)/E₂<br>p₀ = √[Fₙ E′ / (π b R′)]','R′ = '+f(r.R,4)+' mm　E′ = '+f(r.E/1000,3)+' GPa<br>最大接触圧 '+f(r.ph,2)+' MPa')+'計算では E を MPa に換算します。滑り、油膜、端部、複数歯への荷重分担は省きます。接触圧の大小だけでは寿命は決まりません。');
 box('08　模型から実用設計へ','標準ラック歯切りで転位を入れない場合、切下げの理論境界は'+eq('z ≥ 2 / sin² α ≈ 17.10　　α = 20°')+'この模型の最小歯数は18。さらに歯形・ピッチ・歯すじ誤差、歯当たり、歯面硬さ、潤滑、負荷変動、繰返し数と信頼度を決め、指定の JGMA または AGMA の手順で曲げと面圧を別々に評価します。');
 }
 el('output').innerHTML='<a class="up" href="#top">入力に戻る ↑</a><div class="eyebrow">CALCULATION　/　0'+(p+1)+'</div><h2>'+title+'</h2><p class="intro">'+lead+'</p><div class="eqs">'+body+'</div><p class="data">ここでの数は模型を記述する量の数です。規格の指定で一緒に決まる寸法や固定値を含みます。製造・検査でさらに必要になる情報は、下の<a href="#counts">項目数の一覧</a>と<a href="#standards">日米規格</a>で確認してください。</p>';
}
function setMini(american){
 page=0;us=american;fine=false;resizeSpec(opts.findIndex(x=>x[0]===(us?'0.30 UNM':'S0.3')));controls();
}
el('miniJP').onclick=()=>setMini(false);
el('miniUS').onclick=()=>setMini(true);
if(location.hash==='#mini')setMini(false);else controls();
