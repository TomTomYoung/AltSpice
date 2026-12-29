// A test-specific load axis stays in the units of the experiment. No Goodman transformation.
function testLevels(t){
 const groups=new Map();
 for(const [s,...ns] of t.obs)groups.set(s,[...(groups.get(s)||[]),...ns]);
 return [...groups].sort((a,b)=>a[0]-b[0]).map(([s,ns])=>({
   s,ns,n:ns.reduce((a,b)=>a+b,0)/ns.length,min:Math.min(...ns),max:Math.max(...ns)
 }));
}
function calibrateTest(t){
 const levels=testLevels(t);
 if(t.method==='fixed')return {levels,method:'fixed'};
 if(levels.length<2||levels.some(x=>!Number.isFinite(x.n)||x.n<=0||!(x.s>0)))throw Error(t.id);
 const bounds=[levels[0].s,levels.at(-1).s];
 if(t.method==='segments'){
   if(levels.some((x,i)=>i&&x.n>=levels[i-1].n))throw Error(t.id+' non-monotone levels');
   return {levels,bounds,method:t.method};
 }
 // Fit log(cycles) on log(load) with one observation per fracture, not one mean per load.
 const pairs=levels.flatMap(x=>x.ns.map(n=>[Math.log(x.s),Math.log(n)]));
 const mean=j=>pairs.reduce((v,a)=>v+a[j],0)/pairs.length,u=mean(0),v=mean(1);
 const b=pairs.reduce((r,[x,y])=>r+(x-u)*(y-v),0)/pairs.reduce((r,[x])=>r+(x-u)**2,0),a=v-b*u;
 if(!(b<0&&Number.isFinite(a)))throw Error('invalid regression '+t.id);
 const r2=1-pairs.reduce((s,[x,y])=>s+(y-a-b*x)**2,0)/pairs.reduce((s,[,y])=>s+(y-v)**2,0);
 return {levels,bounds,method:t.method,a,b,r2};
}
function testCycles(model,s){
 if(!model.bounds||!Number.isFinite(s)||s<model.bounds[0]-1e-10||s>model.bounds[1]+1e-10)return null;
 if(model.method==='fit')return Math.exp(model.a+model.b*Math.log(s));
 const {levels}=model;
 const exact=levels.find(x=>Math.abs(x.s-s)<1e-10);
 if(exact)return exact.n;
 const j=levels.findIndex(x=>x.s>s),l=levels[j-1],h=levels[j];
 const w=Math.log(s/l.s)/Math.log(h.s/l.s);
 return l.n*Math.pow(h.n/l.n,w);
}
function publicEstimate(t,blocks){
 const model=calibrateTest(t);
 if(t.method==='fixed'){
  const s=blocks[0]?.[0];
  return !Number.isFinite(s)||s<=0?{issue:'正の応力振幅を入力してください。'}:{fixedCycles:t.anchor[1],reference:t.anchor[0],ratio:s/t.anchor[0]};
 }
 if(!blocks.length||!blocks.every(([s,n])=>Number.isSafeInteger(n)&&n>=0&&n<=1e12&&(!n||Number.isFinite(s)&&s>0)))return {issue:'有効区間には正の負荷と整数回数を入力してください。上限は各区間10¹²回です。'};
 const records=blocks.flatMap(([s,n],i)=>{
   if(!n)return [];
   const N=testCycles(model,s);
   return [{i,s,n,N,damage:N===null?null:n/N}];
 });
 if(!records.length)return {issue:'1区間以上の繰返し回数を設定してください。'};
 if(records.some(x=>x.N===null))return {records,issue:'有効な区間に試験範囲外の値があります。外挿せず、全体の寿命を保留します。'};
 const D=records.reduce((sum,x)=>sum+x.damage,0),total=records.reduce((sum,x)=>sum+x.n,0);
 const complete=Math.max(0,Math.ceil(1/D)-1);
 let remaining=1-D*complete,cycles=complete*total;
 for(const {n,damage} of records){
  if(remaining<=0)break;
  cycles+=n*Math.min(1,remaining/damage);remaining-=damage;
 }
 if(records.length===1)cycles=records[0].N;
 return {records,D,total,cycles,hours:t.hz?cycles/t.hz/3600:null};
}
function defaultSeries(p,r){
 if(p===3)return 'nasa10';
 if(r.family==='M'&&r.P===1.25&&r.d===10)return 'lock_89.9';
 if(p===2)return 'A5056_0';
 if(r.family==='M'&&r.d===4)return 's45c_4_42.5';
 if(r.family==='M'&&r.d===5)return 's45c_5_40';
 if(r.us)return 'unr_0';
 return 'm8_88_225_1';
}
const sourceNames={norm:'六角穴付き',small:'小径・転造後焼鈍',light:'非鉄金属',lock:'ナット組合せ',structure:'構造用',bridge:'構造用',nickel:'米国スタッド',anchor:'米国アンカー',tooth:'単歯曲げ',nasa:'歯面寿命'};
const testGroup=t=>t.source+'_'+t.spec+'_'+t.material+'_'+t.grade;
const testLabel=t=>[t.spec,t.material,t.grade,sourceNames[t.source]].join('　');
function newProgram(t){
 if(t.method==='fixed')return [[t.anchor[0],null]];
 const ls=testLevels(t),s=ls[Math.floor(ls.length/2)].s;
 return [[s,10000],[ls[0].s,0],[ls.at(-1).s,0]];
}
function designTestLevel(t,p,r){
 if(t.source==='nasa'&&p===3)return {s:r.ph,caption:'計算した Hertz 圧を使う',note:'Lewis・Hertz 模型での接触圧を、NASA 歯車対の試験負荷として比較します。'};
 if(p===3||!t.d||t.d!==r.d||t.pitch!==r.P||r.family!=='M')return null;
 const F=p===1?r.Fb:r.F;
 const s=t.source==='norm'?F-t.mean:t.source==='small'?1000*F/r.As-t.meanMPa:t.source==='light'?(F-4)*500/36.6:t.source==='lock'?F*1000/r.As*(1-t.ratio)/2:null;
 return s==null?null:{s,caption:'軸力 '+fmt(F,5)+' kN を試験の上限にする',
   note:'上の軸力を最大荷重として、論文の'+(t.source==='light'?'最小荷重':t.source==='lock'?'荷重比':'平均値')+'を固定した比較です。'+(t.source==='small'||t.source==='lock'?'面積は本体の公称有効断面積を使う概算です。':'')};
}
function testSignal(t,s){
 if(!(s>0&&Number.isFinite(s)))return '—';
 if(t.mean)return fmt(t.mean-s,3)+' ～ '+fmt(t.mean+s,3)+' kN';
 if(t.meanMPa)return fmt(t.meanMPa-s,1)+' ～ '+fmt(t.meanMPa+s,1)+' MPa';
 if(t.minForce)return '4 ～ '+fmt(4+s*36.6*2/1000,4)+' kN';
 if(t.kind==='ksi')return fmt(s*.1,3)+' ～ '+fmt(s,3)+' ksi';
 if(t.kind==='spread')return fmt(t.maxKsi-s,3)+' ～ '+t.maxKsi+' ksi';
 if(t.ratio!=null){const max=s*(t.kind==='amp'?2:1)/(1-t.ratio);return (t.source==='structure'||t.id==='m24h10'?'約 ':'')+fmt(max*t.ratio,2)+' ～ '+fmt(max,2)+' MPa'}
 return t.kind==='stbf'?'0 ～ '+fmt(s)+' kN':fmt(s)+' MPa';
}
function testPlot(t,model,records){
 const levels=model.levels,ns=levels.flatMap(x=>[...x.ns,testCycles(model,x.s)]);
 const [lo,hi]=model.bounds,ln=Math.log;
 const min=ln(Math.min(...ns)),max=ln(Math.max(...ns));
 const xx=n=>70+430*(ln(n)-min)/(max-min),yy=s=>178-145*ln(s/lo)/ln(hi/lo);
 const label=(x,y,v,anchor='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'">'+v+'</text>';
 let svg='<svg viewBox="0 0 560 230" aria-label="横軸は繰返し数、縦軸は負荷。両対数表示" role="img" width="560"><g font-family="sans-serif" fill="#113141" font-size="13">';
 svg+=label(8,15,stressKind[t.kind][1],'start');
 for(let i=0;i<5;i++){
   const n=Math.exp(min+i*(max-min)/4),s=lo*Math.pow(hi/lo,i/4);
   svg+='<path d="M'+xx(n)+' 27 V183 M66 '+yy(s)+'H510" stroke="#c1d2d1"/>'+label(xx(n),202,n.toExponential(1))+label(57,yy(s)+4,fmt(s,2),'end');
 }
 svg+=label(288,224,'繰返し数 N（回）');
 const pair=s=>xx(testCycles(model,s))+','+yy(s);
 svg+='<polyline fill="none" stroke="#00746b" stroke-width="2.5" points="'+levels.map(x=>pair(x.s)).join(' ')+'"/>';
 for(const l of levels)for(const n of l.ns)svg+='<circle cx="'+xx(n)+'" cy="'+yy(l.s)+'" r="3.4" fill="#113141"><title>'+fmt(l.s,4)+' / '+fmt(n,0)+' 回</title></circle>';
 for(const x of records||[])if(x.N)svg+='<circle cx="'+xx(x.N)+'" cy="'+yy(x.s)+'" r="7" stroke="#c4571d" stroke-width="3" fill="none"/>'+label(xx(x.N)+13,yy(x.s)-5,x.i+1);
 return svg+'</g></svg>';
}

const countLabel=(x,t)=>!Number.isFinite(x)?'—':(t.approx?'約 ':'')+fmt(+x.toPrecision(t.approx?2:6),x<1?3:0);
let currentTest='',testContext='',testMode='public';
const publicPrograms=new Map();
let customCache=null;
function fatiguePanel(p,r){
 const ctx=JSON.stringify([p,r.code,r.us,r.z1,r.z2,r.m,r.b,r.Le,r.E1,r.E2,r.v1,r.v2]);
 const panel=el('fatigue');
 if(testContext!==ctx){
   testContext=ctx;currentTest=defaultSeries(p,r);testMode='public';customCache=null;
 }
 const t=publicTests.find(x=>x.id===currentTest);
 const selectGroup=[...new Map(publicTests.map(x=>[testGroup(x),testLabel(x)])).entries()];
 const group=testGroup(t),variants=publicTests.filter(x=>testGroup(x)===group);
 panel.oninput=null;
 let nav=heading('02','疲労寿命')+'<div class="lifeSwitch" role="group" aria-label="寿命データの選択">'+
  [['public','公開試験'],['custom','自分の試験値'],['demo','教材の仮定値']].map(([id,label])=>'<button id="life_'+id+'" aria-pressed="'+(testMode===id)+'">'+label+'</button>').join('')+'</div>';
 panel.innerHTML=nav+'<div id="lifeBody"></div>';
 const body=el('lifeBody');
 for(const m of ['public','custom','demo'])el('life_'+m).onclick=()=>{
   if(m===testMode)return;
   if(testMode==='custom')customCache=structuredClone(lifeData);
   testMode=m;lifeKey='';fatiguePanel(p,r);
 };
 if(testMode!=='public'){customPanel(p,r,body);return}
 if(!publicPrograms.has(t.id))publicPrograms.set(t.id,newProgram(t));
 const blocks=publicPrograms.get(t.id),model=calibrateTest(t),fixed=t.method==='fixed',levels=model.levels,[axis,unit]=stressKind[t.kind],transfer=designTestLevel(t,p,r);
 const meta=testSources[t.source];
 const kind=fixed?'試験による時間強度':t.approx?'原図の概読値':t.stat?'試験の統計値':'破断試験の数値表';
 const sourceRow='<b class="dataKind">'+kind+'</b> <a href="'+meta[1]+'" target="_blank" rel="noopener">'+meta[0]+' ↗</a>';
 const title=p===3?'平歯車 '+r.z1+' / '+r.z2+' 歯':r.code+' '+(p===2?'ナット':p===1?'六角ボルト':r.bare?'ねじ部':'なべ小ねじ');
 const testName=t.spec+'　'+t.material+'　'+t.grade;
 let s='<div class="presetFields">'+sel('testGroup','試験片・材質・強度区分',selectGroup,group)+sel('testId','試験条件',variants.map(v=>[v.id,v.variant]),t.id)+'</div>';
 s+='<div class="testMeta">'+sourceRow+'</div><p>'+t.condition+'</p>';
 s+='<div class="scopeNote"><b>計算対象は原論文の試験体です。</b>　画面上部の設計「'+title+'」への適用は未確認です。'+
  (transfer?'材質、形状、加工や試験条件の一致を確認してください。':'設計の荷重や強度区分は自動で転用しません。')+'</div>';
 if(t.note)s+='<p class="small">'+t.note+'</p>';
 if(t.anchor&&!fixed)s+='<div class="anchorFact">表の '+fmt(t.anchor[1],0)+' 回時間強度　<b>'+t.anchor[0]+' MPa</b>　未破断点は寿命曲線に含めません。</div>';
 if(!fixed){
   s+='<p class="readBand"><b>'+axis+'　'+fmt(model.bounds[0],4)+' 〜 '+fmt(model.bounds[1],4)+' '+unit+'</b>　'+(t.method==='fit'?'両対数回帰':'両対数で区間補間')+'　外挿なし</p>';
   s+='<div class="testChips"><span>区間1に代入</span>'+levels.map(x=>'<button data-level="'+x.s+'">'+fmt(x.s,3)+'</button>').join('')+'</div>';
   const entry=(i,j,label)=>'<input type="number" id="trial'+i+j+'" aria-label="区間 '+(i+1)+' '+label+'" step="any" min="0" value="'+(Number.isFinite(blocks[i][j])?blocks[i][j]:'')+'">';
   s+='<div class="trialForm"><b>区間</b><b>'+axis+' ('+unit+')</b><b>回数 n</b><b>寿命 N（回）</b><b>損傷 n / N</b>'+
    blocks.map((b,i)=>'<span>'+(i+1)+'</span>'+entry(i,0,axis)+entry(i,1,'回数')+'<strong id="trialN'+i+'"></strong><span id="trialD'+i+'"></span>').join('')+'</div>';
   s+='<div class="small">回数が0の区間は休止します。初期の1万回は試算用の負荷回数です。'+(t.kind==='range'||t.kind==='spread'?'応力範囲は最大値と最小値の差です。振幅の2倍を入力します。':t.kind==='ksi'||t.kind==='contact'?'最大値を入力します。':t.kind==='stbf'?'試験装置の最大荷重を入力します。':'振幅は最大値と最小値の差の半分です。')+'</div>';
 }else{
   s+='<div class="anchorFact">'+fmt(t.anchor[1],0)+' 回時間強度　<b>'+t.anchor[0]+' MPa</b></div><div class="inline">'+numBox('trial00','比較したい公称応力振幅（MPa）',blocks[0][0])+'</div>';
   s+=grid(['ナットとロッキングトルク','500万回時間強度'],variants.map(x=>[x.variant,x.anchor[0]+' MPa']));
 }
 if(transfer&&(!model.bounds?transfer.s<=0:transfer.s<model.bounds[0]||transfer.s>model.bounds[1])){
   s+='<p class="small">設計からの転記は保留　'+(transfer.s>0?'換算すると '+fmt(transfer.s,4)+' '+unit+' で試験範囲外です。':'設計の荷重を上限にすると、試験の固定条件を満たしません。')+'</p>';
 }else if(transfer)s+='<div class="transferTest"><button id="readDesign">'+transfer.caption+'</button><span class="small">'+transfer.note+'</span></div>';
 s+='<div id="trialResult" role="status"></div><div class="actions"><button id="resetTest">この条件を初期化</button><button id="saveTest">試算と出典を保存 · JSON</button></div>';
 if(!fixed){
  const daily=t.method==='segments'?'各水準の破断回数の算術平均を使い、隣り合う2点を両対数で直線補間します。':'破断した各試験を1点として ln N = a + b ln S を最小二乗法で当てはめます。水準の平均と回帰値は異なります。';
  s+='<div class="trialViz"><div><h3>負荷と寿命</h3><div id="trialPlot"></div><div class="small">黒点は'+(t.stat?'試験から推定した分位値':t.approx?'原図からの概読値':'破断記録')+'、緑線は計算曲線、橙の輪は入力区間です。</div></div><div><h3>試験結果　'+levels.length+' 水準</h3>'+
   (t.stat?grid(['MPa',t.stat+'（万回）','90%信頼区間（万回）'],levels.map(({s,n},i)=>[s,fmt(n/1e4),t.ci[i].map(v=>Math.round(v*100)).join('〜')])):
   grid([unit,'点数','平均回数','最小〜最大'],levels.map(({s,n,ns,min,max})=>[fmt(s,4),ns.length,countLabel(n,t),ns.length===1?'—':fmt(min,0)+'〜'+fmt(max,0)])))+'</div></div>';
  s+='<details><summary>寿命と累積損傷の計算方法</summary><p>'+(t.stat?'NASA が試験から推定した累積故障率別の寿命を両対数補間します。信頼区間は原表の値だけを表示します。':daily)+'</p><div class="math">'+(t.method==='fit'?'ln N = '+fmt(model.a,5)+' − '+fmt(-model.b,5)+' ln S　　R² = '+fmt(model.r2,4):'w = ln(S / S₁) / ln(S₂ / S₁)<br>N = N₁ (N₂ / N₁)ʷ')+'<br>D = Σ(nᵢ / Nᵢ)</div><p>S はこの試験の負荷軸です。平均値・応力比等は試験の前提に固定し、追加の Goodman 補正を行いません。上から順に区間を繰り返し、D が 1 になる組の最後の区間まで進めて比例配分します。負荷順序の影響を表す損傷モデルは使いません。'+(t.stat?'異なる負荷の分位寿命を合算した結果に一定の故障確率は保証されません。':'')+'試験のばらつきや寸法効果、環境を含めた保証値ではありません。</p></details>';
 }
 body.innerHTML=s;
 const select=id=>{currentTest=id;fatiguePanel(p,r)};
 el('testGroup').onchange=e=>select(publicTests.find(x=>testGroup(x)===e.target.value).id);
 el('testId').onchange=e=>select(e.target.value);
 el('resetTest').onclick=()=>{publicPrograms.delete(t.id);select(t.id)};
 let imported=!!blocks.imported;
 function update(){
   blocks.forEach((b,i)=>{b[0]=valueOfBox('trial'+i+'0');if(!fixed)b[1]=valueOfBox('trial'+i+'1')});
   const result=publicEstimate(t,blocks);
   for(const b of body.querySelectorAll('[data-level]'))b.classList.toggle('active',+b.dataset.level===blocks[0][0]);
   blocks.imported=imported;
   lifeData={mode:'published',example:false,appliesToDesign:false,source:meta[0],url:meta[1],series:t,blocks:structuredClone(blocks),model,axis,unit,importedDesignLoad:imported};
   lastLife=result;
   if(!fixed){
     for(let i=0;i<3;i++){
       const x=result.records?.find(y=>y.i===i);
       el('trialN'+i).textContent=x?x.N==null?'範囲外':countLabel(x.N,t):'—';
       el('trialD'+i).textContent=x&&x.damage!=null?smallNum(x.damage):'—';
     }
     el('trialPlot').innerHTML=testPlot(t,model,result.records);
   }
   const signal=blocks[0][0]>0&&(fixed||blocks[0][1]>0&&testCycles(model,blocks[0][0])!=null)?'<div class="small">'+(fixed?'試験に対応する応力':'区間1の負荷')+'　'+testSignal(t,blocks[0][0])+(unit==='ksi'?'　入力換算 '+fmt(blocks[0][0]*6.894757293,2)+' MPa':'')+'</div>':'';
   let html=signal;
   if(result.issue)html+='<div class="banner warn">'+result.issue+'</div>';
   else if(fixed)html+='<div class="banner">入力振幅 / 時間強度　<b>'+fmt(result.ratio,4)+'</b>　1点の比較のため、破断回数は推定しません。</div>';
   else html+='<div class="banner"><b>試験体の試算　'+countLabel(result.cycles,t)+' 回</b>'+(result.hours!=null?'　'+(t.approx?'約 ':'')+fmt(result.hours,t.approx?1:2)+' h':'')+'　1組の損傷 D = '+smallNum(result.D)+'<div class="small">'+(t.stat?'歯車対の '+t.stat+' を基に算出。':'')+'1組 '+fmt(result.total,0)+' 回を繰り返した場合に D = 1 となる回数です。実験の観測回数と区別してください。</div></div>';
   if(imported)html+='<p class="warn">設計の最大負荷だけを区間1に転記した値です。設計変更後は再度転記してください。結果は選択した試験体での比較です。'+(transfer.s<=0?'最大荷重が試験の固定条件を満たしません。':'')+'</p>';
   el('trialResult').innerHTML=html;
 }
 body.oninput=e=>{if(e.target.id.startsWith('trial')){if(e.target.id==='trial00')imported=false;update()}};
 for(const b of body.querySelectorAll('[data-level]'))b.onclick=()=>{imported=false;el('trial00').value=b.dataset.level;update()};
 if(el('readDesign'))el('readDesign').onclick=()=>{imported=true;el('trial00').value=transfer.s>0?transfer.s:'';update()};
 el('saveTest').onclick=()=>{
   const a=document.createElement('a'),data={format:'AltSpice-published-fatigue-1',settings:lifeData,result:lastLife,notice:'原試験の条件での試算。選択した設計の保証寿命ではありません。'};
   a.download='AltSpice-fatigue-'+t.id+'.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
 };
 update();
}
