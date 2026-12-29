// Positive, constant-amplitude blocks. Counts refer to the input shaft or to axial loading cycles.
function lifeChannels(p){
 return p===3?['入力歯元','出力歯元','入力歯面','出力歯面']:p===2?['ナット組合せ荷重']:['ねじ部の軸応力'];
}
function demoLife(p){
 const axial=p<2;
 return {example:true,ref:'',mean:axial,ultimate:800,extrapolate:false,hz:2,
   blocks:[[0,100,100000],[0,60,400000],[0,35,0]],
   curves:lifeChannels(p).map((_,j)=>[1e4,p===2?25:p===3?j>=2?1700:300:120,1e8,p===2?1:p===3?j>=2?300:8:5])};
}
function basquin(curve,S,allow){
 const [n1,s1,n2,s2]=curve;
 if(!(n1>0&&n2>n1&&s1>s2&&s2>0&&curve.every(Number.isFinite)))return {issue:'曲線の2点を確認'};
 if(S===0)return {N:Infinity};
 if(!(S>0&&Number.isFinite(S)))return {issue:'荷重が範囲外'};
 const outside=S<s2||S>s1;
 if(outside&&!allow)return {issue:S>s1?'試験範囲より高い':'試験範囲より低い'};
 const m=Math.log(n2/n1)/Math.log(s1/s2),N=n1*Math.pow(s1/S,m);
 if(!Number.isFinite(N)||N<1||N>1e30)return {issue:'計算可能な範囲外'};
 return {N,outside};
}
function calculateLife(p,r,a){
 const gear=p===3,base=gear?r.T:p===1?r.W:r.F;
 const hz=gear?r.n/60:a.hz;
 const issue=msg=>({issue:msg});
 if(!a.example&&!a.ref.trim())return issue('試験条件、材料、出典を記入してください。');
 if(!(Number.isFinite(hz)&&hz>=0&&hz<=1e6))return issue('繰返し周波数を確認してください。');
 if(!a.blocks.every(([l,h,n])=>Number.isSafeInteger(n)&&n>=0&&n<=1e12&&l>=0&&h>=l&&h<=1000&&[l,h].every(Number.isFinite)))return issue('各行は 0 ≦ 下限 ≦ 上限 ≦ 1000 %、回数は 0 〜 10¹² の整数です。');
 const count=a.blocks.reduce((s,b)=>s+b[2],0);
 if(!count)return issue('少なくとも1区間に回数を入れてください。');
 if(p<2&&a.mean&&!(a.ultimate>0&&Number.isFinite(a.ultimate)))return issue('引張強さを確認してください。');
 const warnings=new Set(),channels=lifeChannels(p).map((name,j)=>{
   const ratio=gear&&j%2?1/r.i:1;
   const records=a.blocks.flatMap(([lo,hi,n],i)=>{
     if(!n)return [];
     let L=base*lo/100,H=base*hi/100;
     const force=w=>Math.max(w,r.Fi+r.C*w);
     if(p===1){
       if(H>=r.sep)warnings.add('区間 '+(i+1)+' で接合面が離間します。');
       if(force(H)>=r.Fp)warnings.add('区間 '+(i+1)+' で保証荷重の参考値以上です。弾性モデルの妥当性を確認してください。');
     }
     if(p===2&&r.Sn&&H>=r.Sn)warnings.add('ナットの保証荷重例以上です。');
     let min=0,max=0,S,issue;
     if(gear){
       max=j>=2?r.ph*Math.sqrt(hi/100):(j?r.s2:r.s1)*hi/100;
       S=max;
     }else{
       const value=w=>p===2?w:1000*(p===1?force(w):w)/r.As;
       min=value(L);max=value(H);S=(max-min)/2;
       if(p<2&&a.mean){
         if(max>=a.ultimate)issue='最大応力が引張強さ以上';
         else S/=1-(max+min)/(2*a.ultimate);
       }
     }
     const result=issue?{issue}:basquin(a.curves[j],S,a.extrapolate),cycles=n*ratio;
     const damage=result.issue?null:cycles/result.N;
     return [{i,min,max,S,cycles,damage,...result}];
   });
   const invalid=records.some(x=>x.issue),D=invalid?null:records.reduce((v,x)=>v+x.damage,0);
   // Locate the threshold inside the repeated spectrum, keeping the user's block order.
   let first=null;
   if(D>0){
     const whole=Math.max(0,Math.ceil(1/D)-1);
     let left=1-whole*D;first=whole*count;
     for(const x of records){
       if(left<=0)break;
       const n=a.blocks[x.i][2];
       first+=n*(x.damage>0?Math.min(1,left/x.damage):1);
       left-=x.damage;
     }
   }
   return {name,records,D,first,cycles:first===null?null:first*ratio,hours:first!==null&&hz>0?first/hz/3600:null};
 });
 const complete=channels.every(x=>x.D!==null),critical=channels.filter(x=>x.first!==null).sort((a,b)=>a.first-b.first)[0];
 return {channels,complete,critical:complete?critical?.name:null,warnings:[...warnings],count,hz};
}
const smallNum=n=>n==null?'—':n===Infinity?'変動なし':n!==0&&(n<.001||n>1e8)?n.toExponential(3):fmt(n,5);
const cleanText=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const numBox=(id,label,v,extra='')=>'<label>'+label+'<input type="number" step="any" id="'+id+'" value="'+(Number.isFinite(v)?v:'')+'" '+extra+'></label>';
const valueOfBox=id=>el(id).valueAsNumber;
let lifeKey='',lifeData,lastLife;
function lifePlot(curve,points){
 const [n1,s1,n2,s2]=curve;
 const tx=n=>68+396*Math.log(n/n1)/Math.log(n2/n1),ty=s=>24+116*Math.log(s1/s)/Math.log(s1/s2);
 let svg='<svg role="img" aria-label="両対数で表した寿命曲線と各区間の負荷" width="520" height="186" viewBox="0 0 520 186"><g font-family="sans-serif" font-size="13" fill="#12333f"><path d="M68 16V140H490 M68 24H464V140" stroke="#bed0cb" fill="none"/><path d="M68 24L464 140" stroke="#0b716b" stroke-width="3" fill="none"/>';
 const label=(x,y,t,a='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+a+'">'+t+'</text>';
 svg+=label(60,28,smallNum(s1),'end')+label(60,143,smallNum(s2),'end')+label(68,162,n1.toExponential(1))+label(464,162,n2.toExponential(1))+label(266,176,'N（回）');
 for(const x of points)if(!x.issue&&!x.outside&&x.S>0){
  const u=tx(x.N),v=ty(x.S);
  svg+='<circle cx="'+u+'" cy="'+v+'" r="5" fill="#ce6129"/>'+label(u+9,v-7,x.i+1,'start');
 }
 return svg+'</g></svg>';
}
function customPanel(p,r,panel){
 const key=JSON.stringify([p,r.code,r.us,r.z1,r.z2,r.m,r.b,r.Le,r.E1,r.E2,r.v1,r.v2]);
 if(lifeKey!==key||lifeData?.mode==='published'){
   lifeKey=key;lifeData=demoLife(p);
   if(testMode==='custom'){
     if(customCache)lifeData=structuredClone(customCache);
     else{lifeData.example=false;lifeData.curves=lifeData.curves.map(()=>[null,null,null,null]);if(p<2)lifeData.ultimate=null}
   }
 }
 const a=lifeData,g=p===3,unit=p===2?'kN':'MPa',base=g?r.T:p===1?r.W:r.F;
 let s='<h3>'+(a.example?'架空の教材例':'自分の試験値')+'　／　'+(g?'歯元と歯面':p===2?'ナットの組合せ試験':'引張荷重の繰返し')+'</h3>';
 s+='<p>'+['軸力 F','接合部に働く外力 W','ナットが受ける軸力 F','入力トルク T₁'][p]+' の <b>'+fmt(base,6)+(g?' N·m':' kN')+'</b> を 100% とします。3区間を上から順に繰り返します。0 回の区間は使いません。'+(g?'各歯が1回転につき1回、無負荷から最大負荷まで受ける片振りです。回数は入力軸の回転数です。':'下限と上限を往復すると1回です。')+'</p>';
 const cell=(i,j,label)=>'<input aria-label="区間'+(i+1)+label+'" type="number" step="any" id="bl'+i+j+'" min="0" value="'+(Number.isFinite(a.blocks[i][j])?a.blocks[i][j]:'')+'">';
 s+=grid(['区間',...(g?[]:['下限 %']),g?'トルク %':'上限 %',g?'入力軸の回転数（回）':'回数'],a.blocks.map((b,i)=>[i+1,...(g?[]:[cell(i,0,'下限')]),cell(i,1,'上限'),cell(i,2,'回数')]));
 let state='<div class="fields">'+(g?'':numBox('hz','周波数 Hz',a.hz,'min="0"'))+(p<2?sel('meanRule','平均応力の扱い',[[1,'Goodman 補正'],[0,'対象条件の曲線']],+a.mean)+numBox('ult','引張強さ MPa',a.ultimate,a.mean?'':'disabled'):'')+sel('ext','試験範囲の外',[[0,'算出を保留'],[1,'外挿を表示']],+a.extrapolate)+'</div>';
 s+=state+'<details id="lifeEdit" '+(!a.example?'open':'')+'><summary>寿命曲線を設定　／　2点の試験値を入力</summary><p>横軸は破損までの回数 N。縦軸 S は '+(p<2?'公称応力振幅（MPa）。Goodman 補正時は両振り試験、補正しない場合は各区間の平均応力に対応する試験を使います。':p===2?'同じボルト・ナット・かかり長さで試験した荷重振幅（kN）。区間ごとの平均荷重を再現する曲線が必要です。':'歯元には片振りの最大曲げ応力、歯面には最大 Hertz 圧を入れます（MPa）。各輪の仕上げと材料を合わせます。')+' N₁ &lt; N₂、S₁ &gt; S₂ &gt; 0 とします。</p>';
 s+='<div class="actions"><button id="blankLife">試験値を空欄から入力</button><button id="demoLife">教材例に戻す</button></div>';
 if(!a.example)s+='<label>試験成績書・材料・応力比など<input maxlength="200" id="lifeRef" value="'+cleanText(a.ref)+'"></label>';
 s+=lifeChannels(p).map((name,j)=>'<b>'+name+'</b><div class="fields">'+['N₁ 回','S₁ '+unit,'N₂ 回','S₂ '+unit].map((k,i)=>numBox('sn'+j+i,k,a.curves[j][i])).join('')+'</div>').join('');
 s+='</details><div id="lifeOut" aria-live="polite"></div><details><summary>計算式と使える範囲</summary><div class="math">'+(p<2?(p===1?'Fᵦ(W) = max(Fᵢ + CW, W)　　':'')+'σ = 1000F / Aₛ<br>σₐ = (σmax − σmin)/2　　σₘ = (σmax + σmin)/2<br>Goodman　S = σₐ / (1 − σₘ / Rₘ)<br>':p===2?'S = (Fmax − Fmin)/2<br>':'S歯元 = Fₜ/(bmY)　　S歯面 = p₀<br>出力側の回数 = 入力側の回数 × z₁/z₂<br>')+'k = ln(N₂/N₁) / ln(S₁/S₂)<br>N(S) = N₁ (S₁/S)ᵏ　　D = Σ(nᵢ/Nᵢ)</div><p>両対数の2点を直線で結び、各区間で消費する寿命の割合を足します。各組を繰り返し、D = 1 に到達する区間内まで比例配分して表示します。平均的な繰返し数なので小数も含みます。0 Hz・停止時は時間を出しません。荷重履歴効果、残留応力、塑性、腐食、ばらつき、信頼度を含みません。静的破損や疲労限度は別途確認します。</p><p>ねじ部は同じ加工・谷底・寸法の試験値、ナットは同じ組合せの荷重試験が必要です。平歯車は Lewis と Hertz の近似を使います。ISO 6336 や AGMA の全係数は含みません。寸法・材料が変わったときは曲線の適用性を再確認してください。</p><p><a href="https://webdesk.jsa.or.jp/books/W11M0090/index/?bunsyo_id=JIS+B+1081%3A1997">JIS B 1081</a> ／ <a href="https://help.altair.com/hwdesktop/hlife/topics/solvers/os/analysis_fatigue_stress_life_approach_r.htm">応力寿命法と平均応力補正</a> ／ <a href="https://help.altair.com/hwdesktop/hlife/topics/fatigue/analysis_fatigue_stress_life_approach_r.htm">Miner 則</a> ／ <a href="https://www.iso.org/standard/63823.html">ISO 6336-6</a></p></details>';
 panel.innerHTML=s;
 function updateLife(){
   if(!g)a.hz=valueOfBox('hz');
   if(p<2){a.mean=el('meanRule').value==='1';a.ultimate=valueOfBox('ult');el('ult').disabled=!a.mean}
   a.extrapolate=el('ext').value==='1';
   if(!a.example)a.ref=el('lifeRef').value;
   a.blocks=a.blocks.map((b,i)=>b.map((x,j)=>g&&!j?0:valueOfBox('bl'+i+j)));
   a.curves=a.curves.map((c,i)=>c.map((x,j)=>valueOfBox('sn'+i+j)));
   lastLife=calculateLife(p,r,a);
   const result=lastLife;
   let out='<div class="banner">'+(a.example?'<b>教材用の架空の曲線</b>　数値を編集しても教材例です。実測には「自分の試験値」を選んでください。':'入力した試験曲線による試算　'+cleanText(a.ref))+'</div>';
   if(result.issue)out+='<p class="warn">'+result.issue+'</p>';
   else{
    const anyExt=result.channels.some(t=>t.records.some(x=>x.outside));
    if(anyExt)out+='<p class="warn">外挿を含みます。試験の裏付けがない範囲です。</p>';
    for(const w of result.warnings)out+='<p class="warn">'+w+'</p>';
    out+=grid(['評価箇所','1組の損傷 D','D = 1 までの回数','時間 h'],result.channels.map(c=>[c.name,c.D===null?'保留':smallNum(c.D),c.D===0?'変動なし':smallNum(c.cycles),smallNum(c.hours)]));
    out+='<p>'+(result.critical?'最初に D = 1 となる箇所は <b>'+result.critical+'</b> です。':result.complete?'変動がない条件です。有限寿命は求まりません。':'算出できない区間があります。各行の理由を確認してください。')+(g?' 回数は各歯車の回転数です。':'')+'</p>';
    out+=result.channels.map((c,j)=>'<details '+(j===0||c.D===null?'open':'')+'><summary>'+c.name+'　区間別の計算と寿命曲線</summary>'+grid(['区間','最小 '+unit,'最大 '+unit,'S '+unit,'負荷回数 n','寿命 N','n / N'],c.records.map(x=>[x.i+1,smallNum(x.min),smallNum(x.max),smallNum(x.S),smallNum(x.cycles),x.issue||smallNum(x.N)+(x.outside?' 外挿':''),smallNum(x.damage)]))+(c.D!==null?'<small>縦軸 S（'+unit+'）／ 両対数。番号は試験範囲内の区間。</small>'+lifePlot(a.curves[j],c.records):'')+'</details>').join('');
   }
   el('lifeOut').innerHTML=out;
 }
 panel.oninput=updateLife;
 el('blankLife').onclick=()=>{testMode='custom';a.example=false;a.ref='';a.curves=a.curves.map(()=>[null,null,null,null]);a.extrapolate=false;if(p<2)a.ultimate=null;fatiguePanel(p,r)};
 el('demoLife').onclick=()=>{if(!a.example)customCache=structuredClone(a);testMode='demo';lifeKey='';fatiguePanel(p,r)};
 updateLife();
}
