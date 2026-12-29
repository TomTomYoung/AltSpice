let grade=6,fitClass='4H5';
const heading=(num,title)=>'<a class="up" href="#top">入力に戻る ↑</a><div class="eyebrow">検討 '+num+'</div><h2>'+title+'</h2>';
const grid=(cols,rows)=>'<div class="frame" tabindex="0"><table><thead><tr>'+cols.map(v=>'<th scope="col">'+v+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map((v,i)=>i?'<td>'+v+'</td>':'<th scope="row">'+v+'</th>').join('')+'</tr>').join('')+'</tbody></table></div>';
function evaluateSpec(p,r){
 const g=p===3;
 if(r.family==='S'&&r.P<.1&&fitClass.endsWith('6'))fitClass=fitClass.slice(0,2)+'5';
 const t=g?null:threadLimits(r,fitClass),rows=rangeRows(p,r,grade,fitClass);
 const source=g?(r.us?'ANSI/AGMA ISO 1328-1-B14':'JIS B 1702-1:2016')+'　等級 '+grade:t?t.standard+'　'+t.classes.join(' / '):'限界寸法未収録';
 const title=g?'平歯車　'+r.z1+' 歯と '+r.z2+' 歯':r.code;
 let s=heading('01','製造公差　'+title);
 const pick=g?sel('grade','両輪の精度等級　',Array.from({length:11},(_,i)=>[i+1,i+1+' 級']),grade):r.family==='S'?sel('fitClass','めねじの公差域　',['4H5','4H6','3G5','3G6'].filter(x=>r.P>=.1||x.endsWith('5')).map(x=>[x,x]),fitClass):'';
 s+='<div class="inline"><b>'+source+'</b>'+pick+'</div>';
 if(!rows.length)s+='<div class="banner warn">'+(g?'収録した計算の範囲外です。歯幅は 4 mm 以上にしてください。':'このピッチの公差は未収録です。並目を選ぶと限界寸法が出ます。')+'</div>';
 else if(!g){
  const a=t.pairs[1],b=t.pairs[2],span=b[1]-a[0];
  const bar=([x,y])=>'<i style="left:'+100*(x-a[0])/span+'%;width:'+100*(y-x)/span+'%"></i>';
  s+='<div class="banner">有効径の直径差　<b>'+fmt(t.gap[0],3)+' 〜 '+fmt(t.gap[1],3)+' µm</b>　<span class="small">片側の半径差はこの半分</span><div style="margin:10px 0" class="range">'+bar(a)+bar(b)+'</div><div class="small">緑　おねじ d₂ の範囲　／　橙　めねじ D₂ の範囲　　共通の直径軸</div></div>';
  s+=grid(['測定箇所','下限 mm','上限 mm','幅 µm',...(r.family==='UN'?['下限〜上限 in']:[])],rows.map(x=>[x.label,fmt(x.lo,6),fmt(x.hi,6),fmt(1000*(x.hi-x.lo),3),...(r.family==='UN'?[(x.lo/25.4).toFixed(4)+' 〜 '+(x.hi/25.4).toFixed(4)]:[])]));
  s+='<p>最小差は D₂ の下限から d₂ の上限を引き、最大差は D₂ の上限から d₂ の下限を引きます。真円・同軸でピッチ誤差を無視した寸法差です。山の角度、めっき厚、ピッチの累積誤差や通り・止りの検査も確認します。</p>';
  if(t.engage){
   const [l,h]=t.engage;
   s+='<p>この表の標準はめあい長さは '+l+' mm 超、'+h+' mm 以下です。'+(p===2?'入力した Lₑ = '+r.Le+' mm は'+(r.Le>l&&r.Le<=h?'この範囲内です。':'<b class="warn">範囲外です。公差を再指定してください。</b>'):'本体の長さと、相手にかかる長さは異なります。')+'</p>';
  }
  s+='<p class="small">一般用 M は M1 から、ミニチュアは S0.3 と 0.30 UNM から選べます。M1〜M1.4 の中区分は 6h / 5H。S と UNM はそれぞれ別の公差です。ボルト頭やナット外形の寸法公差はこの表に含みません。</p>';
 }else{
  const q=gearLimits(r,grade);
  s+=grid(['歯面の測定項目','入力　µm','出力　µm'],gearTests.map((name,i)=>[name,...q.map(t=>([0,2,5].includes(i)?'±':'≤ ')+fmt(t[i],1))]));
  s+='<p>単一ピッチと勾配は符号付き、全偏差と形状偏差は非負の大きさです。等級が 2 増えると丸め前の許容値は 2 倍になります。歯厚、バックラッシ、軸間距離の公差は別途指定します。</p><details><summary>許容値 8 項目の式を見る</summary><div class="math">d = mz　　q = 2<sup>(A−5)/2</sup><br>fp = 0.001d + 0.4m + 5<br>Fp = 0.002d + 0.55√d + 0.7m + 12<br>fHα = 0.4m + 0.001d + 4　　ffα = 0.55m + 5<br>fHβ = 0.05√d + 0.35√b + 4　　ffβ = 0.07√d + 0.45√b + 4<br>Fα = √(fHα² + ffα²)　　Fβ = √(fHβ² + ffβ²)</div><p>m、d、b は mm。各式の結果に q を掛けて µm 表示にします。5 未満は 0.1、5〜10 は 0.5、10 超は 1 µm 単位で最後に丸めます。A は精度等級です。</p></details>';
 }
 s+='<details><summary>公差の資料と収録範囲</summary><p>参照表から選んだ呼びと公差域だけを収録。発注時は指定版の原規格と図面で照合してください。</p><p><a href="https://kikakurui.com/b0/B0209-2-2001-01.html">JIS 一般用 M</a> ／ <a href="https://sakutto-jis.com/thread-tolerance?d=3&amp;p=0.5">限界寸法の補助表</a> ／ <a href="https://kikakurui.com/b0/B0201-2017-01.html">JIS ミニチュア S</a> ／ <a href="https://www.iso.org/standard/44423.html">ISO 1501</a> ／ <a href="https://www.asme.org/codes-standards/find-codes-standards/b1-10m-unified-miniature-screw-threads">ASME UNM</a> ／ <a href="https://irp.cdn-website.com/dcf97653/files/uploaded/unified-miniature-screw-threads_thread-gage-calibration.pdf">UNM 寸法</a> ／ <a href="https://portal.distone.com/BARNHILLBOLTAPI/Content/PDF/1042721EXTERNALTHREADSPECS.pdf">UN 2A</a> ／ <a href="https://www.asmc.net/product_images/ASMC_reference_full/nutsthreads.pdf">UN 2B</a> ／ <a href="https://kikakurui.com/b1/B1702-1-2016-01.html">JIS 歯面 6.3</a> ／ <a href="https://members.agma.org/ItemDetail?Category=STANDARDS&amp;iProductCode=1328_1_B14">AGMA 歯面</a></p></details>';
 el('tolerance').innerHTML=s;
 if(el('grade'))el('grade').onchange=e=>{grade=+e.target.value;evaluateSpec(p,r)};
 if(el('fitClass'))el('fitClass').onchange=e=>{fitClass=e.target.value;evaluateSpec(p,r)};
 if(typeof fatiguePanel==='function')fatiguePanel(p,r);
 if(typeof inspectionPanel==='function')inspectionPanel(p,r,source,rows,t);
}
