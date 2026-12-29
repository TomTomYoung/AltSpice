// Closed intervals. U is the expanded uncertainty in the same unit as x.
// Conservative three-way decision used in this lab. Not a universal acceptance rule.
function checkReading(row,x,U){
 if(x==null||U==null||x===''||U==='')return '未測定';
 const {lo,hi}=row;
 if(![lo,hi,x,U].every(Number.isFinite)||lo>hi||U<0||
    (row.unit==='mm'&&x<=0)||(row.unit==='µm'&&lo===0&&x<0))return '入力エラー';
 const eps=Number.EPSILON*8*Math.max(1,Math.abs(x),U,Math.abs(lo),Math.abs(hi));
 const left=row.unit==='µm'&&lo===0?Math.max(0,x-U):x-U;
 if(left>=lo-eps&&x+U<=hi+eps)return '適合';
 if(left>hi+eps||x+U<lo-eps)return '不適合';
 return '境界保留';
}
function inspect(rows,data,scope,checks){
 const measurements=rows.map(row=>{
   const [x,U]=data.readings[row.id]||[null,null];
   return {...row,x,U,result:checkReading(row,x,U)};
 });
 const evidence=checks.map((label,i)=>({label,result:data.evidence[i]||'未確認'}));
 const trace=!!(data.lot.trim()&&data.record.trim());
 const dimensions=scope?measurements.some(x=>x.result==='不適合')?'不適合':
   measurements.length&&measurements.every(x=>x.result==='適合')?'適合':'保留':'適用外';
 const result=!scope?'適用外':dimensions==='不適合'||evidence.some(x=>x.result==='不適合')?'不適合':
   dimensions==='適合'&&trace&&evidence.every(x=>x.result==='確認済')?'適合':'保留';
 return {dimensions,result,measurements,evidence,trace,example:data.example};
}
function evidenceNames(p,r,side){
 const x=['適用規格の版・図面・検査方法','測定器の校正・不確かさの根拠'];
 if(p===3)x.push('測定歯数・左右歯面・評価長さ','歯厚・振れ・組立時のすきま','材料・熱処理・硬さ');
 else{
   if(side!=='female')x.push('おねじの機能検査（通り・止り等）');
   if(side!=='male')x.push('めねじの機能検査（通り・止り等）');
   x.push('ピッチ・山角・表面処理後の状態');
   if(p===1||p===2||!r.bare)x.push('頭部またはナット外形・長さ');
   x.push('材料・強度区分・適用する機械試験');
 }
 x.push('抜取条件・表示・残る指定項目');
 return x;
}
let inspectKey='',inspectData,inspectScope,inspectSide;
const blankReport=()=>({example:false,lot:'',record:'',length:null,readings:{},evidence:[]});
function inspectionPanel(p,r,source,all,t){
 const g=p===3,key=JSON.stringify([p,source,r.code,r.len,r.Le,r.dh,r.Dw,r.z1,r.z2,r.m,r.b,r.E1,r.E2,r.v1,r.v2]);
 if(key!==inspectKey){
  inspectKey=key;inspectData=blankReport();inspectSide=g?'gears':p===2?'female':'male';
 }
 const panel=el('inspection'),a=inspectData,side=inspectSide,rows=all.filter(x=>g||side==='pair'||x.side===side);
 const checks=evidenceNames(p,r,side);
 const title=g?'平歯車 '+r.z1+' / '+r.z2+' 歯　歯幅 '+r.b+' mm':r.code;
 let s=heading('03','規格適合判定　'+title)+'<p><b>'+source+'</b>　収録した測定項目と検査記録を照合します。製品全体の規格認証や安全性の保証は行いません。</p>';
 if(!rows.length){
   panel.innerHTML=s+'<div class="banner warn">適用外　参照できる許容値がありません。製造公差の条件を確認してください。</div>';panel.oninput=null;
   return;
 }
 if(!g)s+='<div class="inline">'+sel('testSide','測定する側　',[['male','おねじ'],['female','めねじ'],['pair','組合せ']],side)+'</div>';
 s+='<p>測定値 x と拡張不確かさ U を同じ単位で入力します。'+(g?'各項目で最も厳しい測定点を入力します。負の勾配もそのまま記入できます。':'ねじの測定単位は mm です。1 µm は 0.001 mm です。')+' 寸法・等級・測定対象を変更すると入力を初期化します。変更前に記録を保存してください。</p>';
 s+='<div class="actions"><button id="case0">実測を新規入力</button><button id="case1">中央の例</button><button id="case2">境界の例</button><button id="case3">超過の例</button></div>';
 if(a.example)s+='<div class="banner warn">教材の模擬測定です。編集後も教材扱いです。実測には「実測を新規入力」を使います。</div>';
 const num=(id,v,label)=>'<input id="'+id+'" type="number" step="any" value="'+(Number.isFinite(v)?v:'')+'" aria-label="'+label+'">';
 if(t?.engage){
   const [l,h]=t.engage;
   s+='<div class="inline">'+(p===2?'有効かみ合い長さ Lₑ = '+fmt(r.Le,6)+' mm':'<label>はめあい長さ mm '+num('actualLen',a.length,'はめあい長さ')+'</label>')+'　表の条件　'+l+' mm 超 〜 '+h+' mm 以下</div>';
 }
 s+='<div class="banner" role="status" id="dimensionResult"></div>';
 s+=grid(['項目','許容範囲 '+rows[0].unit,'測定値 x','± U','判定'],rows.map(x=>{
   const [v,u]=a.readings[x.id]||[];
   return [x.label,fmt(x.lo,6)+' 〜 '+fmt(x.hi,6),num('v'+x.id,v,x.label+' 測定値'),num('u'+x.id,u,x.label+' 不確かさ'),'<b id="r'+x.id+'"></b>'];
 }));
 s+='<details><summary>判定の式と境界の読み方</summary><p>この実験では許容範囲を閉区間 [L, H] とします。測定区間 [x − U, x + U] が全て入れば適合、全て外れれば不適合、一部だけ重なる場合は境界保留です。物理的に非負の歯車偏差では下側を 0 で切ります。符号付き偏差はそのまま使います。</p><p>U は校正記録や測定手順をもとに評価した値です。空欄と 0 は区別します。実際の受渡しでは、採用する規格や顧客と合意した判定ルールを照合してください。<a href="https://ilac.org/latest_ilac_news/revised-ilac-g8-published/">ILAC G8</a> ／ <a href="https://www.iso.org/standard/70137.html">ISO 14253-1</a></p></details>';
 s+='<h3>検査記録との照合</h3><p>下の項目は、対象の図面と検査成績書に基づいて人が選びます。適用しない項目は、根拠を記録した場合に限り確認済とします。規格の版と該当する検査方法は発注仕様で確認してください。</p>';
 if(!g){
  const guide=r.family==='M'?'<a href="https://webdesk.jsa.or.jp/books/W11M0090/?bunsyo_id=JIS+B+0251%3A2008">JIS B 0251</a> の限界ゲージ':r.family==='UN'?'<a href="https://www.asme.org/codes-standards/find-codes-standards/b1-2-gages-gaging-unified-inch-screw-threads">ASME B1.2</a> と <a href="https://www.asme.org/codes-standards/find-codes-standards/b1-3m-screw-thread-gaging-systems-dimensional-acceptability-inch-metric-screw-threads-un-unr-unj-m-mj">B1.3</a> の指定方式':r.family==='S'?'S の図面に指定した検査方法':'UNM の図面に指定した検査方法';
  s+='<p class="small">機能検査は '+guide+' を確認します。'+(p===1||p===2?'保証荷重は試験成績書で確認します。運転時の軸力比や上の寿命試算では判定できません。':'')+'</p>';
 }
 s+='<div class="fields"><label>対象品・ロット<input id="lotId" maxlength="120" value="'+cleanText(a.lot)+'"></label><label>図番・検査成績書・判定ルールの記録先<input id="reportId" maxlength="240" value="'+cleanText(a.record)+'"></label></div>';
 s+='<div class="fields">'+checks.map((label,i)=>sel('ev'+i,label,['未確認','確認済','不適合'].map(v=>[v,v]),a.evidence[i]||'未確認')).join('')+'</div>';
 s+='<div class="banner" role="status" id="finalResult"></div><div class="actions"><button id="saveReport">検査記録を保存 · JSON</button><small>入力値・限界寸法・判定・疲労試算の条件と結果を保存します。</small></div>';
 panel.innerHTML=s;
 function update(){
   const length=t?.engage?(p===2?r.Le:valueOfBox('actualLen')):null;
   const scope=!t?.engage||length>t.engage[0]&&length<=t.engage[1];
   const waiting=!!t?.engage&&!Number.isFinite(length);
   a.length=Number.isFinite(length)?length:null;
   a.lot=el('lotId').value;a.record=el('reportId').value;
   a.evidence=checks.map((_,i)=>el('ev'+i).value);
   a.readings=Object.fromEntries(rows.map(x=>[x.id,['v','u'].map(prefix=>{
    const input=el(prefix+x.id);return input.validity.badInput?NaN:input.value===''?null:input.valueAsNumber;
   })]));
   const result=inspect(rows,a,scope||waiting,checks);
   if(waiting){result.dimensions='保留';result.result='保留'}
   inspectScope={format:'AltSpice-inspection-1',part:title,side,source,design:r,engagementRange:t?.engage,scope,length:a.length,lot:a.lot,record:a.record,decisionRule:'[x-U,x+U] contained / disjoint / overlap. Unsigned gear errors truncated at zero.',...result};
   const style=v=>v==='適合'?'good':v==='不適合'||v==='入力エラー'?'bad':'hold';
   const prefix=a.example?'教材例　':'';
   for(const x of result.measurements){
    const b=el('r'+x.id);b.textContent=scope?x.result:waiting?'長さ未入力':'適用外';b.className=style(b.textContent);
   }
   const tally=v=>result.measurements.filter(x=>x.result===v).length;
   el('dimensionResult').innerHTML=prefix+'寸法　<b class="'+style(result.dimensions)+'">'+result.dimensions+'</b>　'+(waiting?'はめあい長さを入力してください。':!scope?'はめあい長さが表の範囲外です。':'適合 '+tally('適合')+' / '+rows.length+'　不適合 '+tally('不適合')+'　境界 '+tally('境界保留')+'　未測定 '+tally('未測定')+'　入力エラー '+tally('入力エラー'));
   el('finalResult').innerHTML=prefix+'指定項目の総合判定　<b class="'+style(result.result)+'">'+result.result+'</b><br><small>検査記録 '+a.evidence.filter(x=>x==='確認済').length+' / '+checks.length+' 確認済　'+(result.trace?'対象品・記録先の入力あり':'対象品・記録先を入力してください。')+'　自動照合は上の寸法のみです。</small>';
 }
 panel.oninput=e=>{if(e.target.id!=='testSide')update()};
 if(!g)el('testSide').onchange=e=>{inspectSide=e.target.value;inspectData=blankReport();inspectionPanel(p,r,source,all,t)};
 for(let i=0;i<=3;i++)el('case'+i).onclick=()=>{
   const d=blankReport();
   if(i){
    d.example=true;
    if(t?.engage)d.length=(t.engage[0]+t.engage[1])/2;
    rows.forEach(({id,lo,hi},j)=>{
     const u=round6((hi-lo)/20);
     const x=j===0&&i===2?hi:j===0&&i===3?hi+2*u:(lo+hi)/2;
     d.readings[id]=[round6(x),u];
    });
   }
   inspectData=d;inspectionPanel(p,r,source,all,t);
 };
 el('saveReport').onclick=()=>{
  update();
  const obj={...inspectScope,created:new Date().toISOString(),fatigue:{settings:lifeData,result:lastLife},notice:'指定寸法の自動照合と入力した検査記録の集計。製品全体の認証・保証には使えません。'};
  const data=JSON.stringify(obj,(k,v)=>v===Infinity?'no alternating load':v,2);
  const link=document.createElement('a');link.download='AltSpice-'+(a.example?'demo-':'')+'inspection.json';link.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1e4);
 };
 update();
}
