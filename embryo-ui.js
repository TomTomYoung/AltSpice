(function(M,R){
  'use strict';
  const $=id=>document.getElementById(id);
  const {min,max,floor,round,hypot,abs}=Math;
  const steps=['実配列 ↗','受精卵','核分裂','遺伝子発現','細胞化','折り込み','胚帯伸長','胚帯短縮','背側閉鎖','筋と神経','前進運動','孵化'];
  const jumps=[null,0,82,145,166,200];
  const mint='#64e7d2',amber='#ffc26e',gray='#95adbe';
  const calc='<b class="calc">● 計算</b>',obs='<b class="obs">◆ 実測由来</b>',hyp='<b class="hyp">▲ 仮定</b>';
  let sim,view,t=166,s,field='eve',phase=0,playing=false,frame,last,need=true,probe=null,manual=false;
  const lab=M.product;
  $('source').href=R.source;
  $('summary').innerHTML='dm3　2R　  5,862,089 – 5,875,238<br>13,150 bp　GC含量 '+(100*lab.gc).toFixed(2)+'%<br>転写区間 '+lab.bp.toLocaleString('en-US')+' bp　Eve '+lab.peptide.length+' アミノ酸<br>計算した伸長時間　約 '+lab.delay.toFixed(2)+' 分';
  $('dna').textContent=R.dna.match(/.{1,60}/g).map((str,i)=>(R.start+i*60)+'   '+str).join('\n');
  $('stages').innerHTML=steps.map((v,i)=>'<button data-step="'+i+'"><b>'+String(i+1).padStart(2,'0')+'</b>'+v+'</button>').join('');
  const screen=(id)=>{
    const c=$(id),w=c.clientWidth,h=c.clientHeight,r=min(2,devicePixelRatio||1);
    if(c.width!==round(w*r)||c.height!==round(h*r)){c.width=round(w*r);c.height=round(h*r);}
    const a=c.getContext('2d');a.setTransform(r,0,0,r,0,0);a.clearRect(0,0,w,h);
    a.font='11px system-ui,sans-serif';a.lineWidth=1;
    return [a,w,h];
  };
  let solution,baseline,changes,end,earlyOnly=false,lock=false,report,reference;
  const fmt=(v,d=2)=>v==null?'未到達':Number(v.toFixed(d)).toString();
  const timeOf=t=>t==null?'未到達':Math.floor(t/60)+'時間'+String(Math.floor(t%60)).padStart(2,'0')+'分';
  const idx=i=>String(i).padStart(2,'0');
  function timeline(){
    end=earlyOnly?240:solution.late.end;
    $('time').max=end;
    $('span').textContent=earlyOnly?'全期間':'0〜4h';
    $('span').setAttribute('aria-pressed',earlyOnly);
    $('times').innerHTML=Array.from({length:5},(_,k)=>'<span>'+(k?(k===4&&solution.late.events.hatch&&!earlyOnly?'孵化':fmt(end*k/240,1)+'h'):'受精')+'</span>').join('');
    if(t>end)t=end;
  }
  function schedule(){
    const l=solution.late,v=l.events;
    jumps[6]=340;jumps[7]=(v.turn+v.retraction)/2;
    jumps[8]=(v.open+v.closed)/2;
    jumps[9]=Math.min(l.end,v.closed+85);
    jumps[10]=v.air!=null?Math.min(l.end,v.air+4):Math.min(l.end,Math.max(v.closed+150,1130));
    $('finish').textContent=v.hatch?'孵化完了':'24時間時点';
    jumps[11]=v.hatch!=null?v.hatch-9:l.end;
    document.querySelector('[data-step="11"]').innerHTML='<b>12</b>'+(v.hatch?'孵化':'24h 時点');
  }
  function runModel(){
    const force=+$('force').value/100,D=+$('diff').value;
    solution=sim.solve(force,D,+$('flow').checked);
    if(!baseline)baseline=sim.solve(1,210,1);
    changes=FlyAudit.transfer(baseline,solution);
    reference=FlyLocal.layer(solution.mech[60].pos,solution.mech[60].net.tris,solution.mesh.normal);
    report=FlyAudit.audit(solution);schedule();timeline();
    $('strength').textContent=round(100*force)+'%';$('dval').textContent=D;
    $('simstate').textContent='孵化の計算結果　'+(solution.late.events.hatch?timeOf(solution.late.events.hatch):'24時間で未到達');
    $('transfer').open=!!(D!==210||force!==1||!solution.flow);
    need=true;phase=0;
  }
  function updateParams(){
    if(lock)return;
    pause();lock=true;
    $('waiting').textContent='濃度・組織・孵化を再計算中…';$('waiting').hidden=false;
    $('simstate').textContent='再計算中…';
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      try{runModel();paint();$('waiting').hidden=true;}
      catch(error){$('waiting').textContent='計算を中止しました。標準設定に戻してください。';throw error;}
      finally{lock=false;}
    }));
  }
  function phaseOf(){
    if(t<=240)return t<8?2:t<120?3:t<150?4:t<180?5:6;
    const v=solution.late.events;
    if(t>=v.breach||(!v.hatch&&t===end))return 12;
    if(t>=v.wave||(!v.wave&&t>=jumps[10]))return 11;
    if(t>=v.closed)return 10;
    if(t>=v.open)return 9;
    if(t>=v.turn)return 8;
    return 7;
  }
  function laterChart(){
    const [a,w,h]=screen('plot'),l=solution.late;
    const X=i=>29+(w-44)*(i-240)/(l.end-240),Y=v=>h-25-v*(h-40);
    a.lineWidth=1;a.textAlign='right';
    for(const v of [0,.5,1]){
      a.fillStyle=gray;a.fillText(v*100+'',23,Y(v)+4);
      a.beginPath();a.moveTo(29,Y(v));a.lineTo(w-15,Y(v));a.strokeStyle='#2d4455';a.stroke();
    }
    a.textAlign='center';
    for(let m=240;m<=l.end;m+=240){a.fillText(m/60+'h',X(m),h-6);}
    for(const [key,color] of [['retract',mint],['zip','#70b8ff'],['coord','#e798b4'],['exit','#f7efce']]){
      a.beginPath();a.strokeStyle=color;a.lineWidth=1.7;
      l.frames.forEach((x,i)=>a.lineTo(X(i+240),Y(x[key])));a.stroke();
    }
    a.strokeStyle='white';a.lineWidth=1;a.beginPath();a.moveTo(X(t),Y(1)-4);a.lineTo(X(t),Y(0));a.stroke();
    $('probe').style.display='none';
  }
  function table(){
    const {rows,b,e,peak,vol,swaps,ap}=report;
    $('metrics').innerHTML='<h2>現在の設定で全期間を比較</h2><p>拡散係数 '+solution.D+' µm²/分　腹側荷重 '+round(100*solution.force)+'%　孵化 '+timeOf(report.hatch)+'</p>'+
    '<div class="metricGrid">'+[['Bcd 分布のRMSE',fmt(b.rmse,3),'99点'],['Eve 分布のRMSE',fmt(e.rmse,3),'58点'],['縞の位置の平均絶対差',peak?fmt(peak.mae)+'%':'本数不一致','胚長に対する差'],['体積の最大偏差',fmt(vol)+'%','180〜240分']].map(q=>'<section><small>'+q[0]+'</small><strong>'+q[1]+'</strong>'+q[2]+'</section>').join('')+'</div>'+
    '<p>166分時点で、各系列を比較区間の最大値で正規化。二乗平均平方根誤差（RMSE）は0に近いほど一致します。相関係数はBcd '+fmt(b.corr,3)+'、Eve '+fmt(e.corr,3)+'。比較用のタンパク質は固定分布です。Eveは同じ研究のRNAを入力し、第2〜7縞を照合します。位置の一致はDNA単独の予測精度を示しません。</p>'+
    '<p>240分の胚帯の平均前後変位 '+fmt(ap)+' µm　格子の隣接交換 '+swaps+'回。いずれも計算値です。体積偏差は初期形状を基準にした数値検査です。</p>';
    const val=x=>x!=null&&x!==0&&abs(x)<.0001?x.toExponential(2):fmt(x,4);
    $('impact').innerHTML='<p>標準設定は流動あり、拡散係数210、荷重100%です。流動 '+(solution.flow?'あり':'なし')+' の今回の計算と比較します。RMS差は各点の差の二乗平均平方根です。標準同士なら0です。値は実測との誤差とは別です。</p>'+
      '<div class="result"><span>工程 / 単位</span><span>標準</span><span class="calc">現在</span><span>差</span></div>'+
      changes.map(c=>'<div class="result"><span>'+c.name+'<small>'+c.unit+'</small></span><span>'+val(c.base)+'</span><span class="calc">'+val(c.value)+'</span><span>'+(c.delta==null?'—':(c.delta>0?'+':'')+val(c.delta))+'</span></div>').join('');
    $('reportText').innerHTML='<div class="result"><span>項目 / 単位</span><span class="calc">計算</span><span class="obs">参照</span><span>差</span></div>'+
    rows.map(r=>'<div class="result"><span>'+r.name+'<small>'+r.unit+' · '+r.type+' ['+(1+r.source)+']</small></span><span class="calc">'+fmt(r.value)+'</span><span class="obs">'+fmt(r.low)+(r.low===r.high?'':'–'+fmt(r.high))+'</span><span>'+(r.delta==null?'—':r.low!==r.high&&r.delta===0?'範囲内':(r.delta>0?'+':'')+fmt(r.delta))+'</span></div>').join('')+
    '<p>差は計算値から参照値を引いた値です。区間は最寄りの端までの差を示します。後期の形と時期には文献由来の補間が含まれ、初回前進波は校正に使っています。受精と産卵の時間差をゼロと仮定しているので、後半の分単位の差は参考値です。</p>'+
    '<p>表層核数は別標本の推定値の平均と照合。膜の変速時は最初に平均伸長速度が0.5 µm/分を上回る区間の始点。陥入は胚中央の腹側表面の変位を論文の概数（32 µmの0.4倍・1.8倍）と比較しました。入力と同一の実験系列も含み、独立個体での精度保証はありません。</p><h2>参照した研究・資料</h2><ol>'+
    FlyAudit.refs.map(([name,url])=>'<li><a target="_blank" rel="noopener" href="'+url+'">'+name+'</a></li>').join('')+'</ol>';
  }
  function download(rows,id){
    const a=document.createElement('a');a.download='AltSpice-Embryo-'+id+'.csv';
    a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  }
  function saveReport(){
    const {D,force}=solution;
    const rows=[['項目','単位','計算','文献下限','文献上限','差','区分','出典','拡散係数','荷重比']];
    for(const r of report.rows)rows.push([r.name,r.unit,r.value,r.low,r.high,r.delta,r.type,FlyAudit.refs[r.source][1],D,force]);
    for(const k of ['b','e','peak'])if(report[k])for(const m of ['mae','rmse','corr']){
      rows.push([{b:'Bcd',e:'Eve',peak:'縞の位置'}[k]+' '+m,k==='peak'&&m!=='corr'?'胚長%':'比',report[k][m],'','','','比較',FlyAudit.refs[1][1],D,force]);
    }
    rows.push(['体積の最大偏差','%',report.vol,'','','','数値検査','',D,force]);
    rows.forEach((row,i)=>row.push(i?'':'標準計算',i?'':'標準計算からの差'));
    for(const c of changes)rows.push([c.name,c.unit,c.value,'','','','標準計算との比較','',D,force,c.base,c.delta]);
    download(rows.map((row,i)=>[...row,i?solution.flow:'初期流動']),'audit');
  }
  function save(){
    if(s.late){
      const keys=Object.keys(solution.late.frames[0]).filter(k=>k!=='offsets');
      download([['minute',...keys,'D','force','flow'],...solution.late.frames.map((v,i)=>[240+i,...keys.map(k=>v[k]),s.D,s.force,s.flow])],'240min-hatch');return;
    }
    const rows=[['minute','material_AP_percent','computed_Bcd','computed_Eve','ref_Bcd','ref_Eve','input_RNA','adjusted_RNA','points','membrane_um','ventral_um','AP_um','neighbor_swaps','volume_ratio','load','D','DNA_delay_min']];
    for(let i=0;i<99;i++){
      const x=i+1.5,ok=i>=34&&i<=91;
      rows.push([t,x,M.sample(s.b,x),ok?s.e[i-34]:'',M.bcd[i],M.eve[i],ok?M.rna[i-34]:'',ok&&t>=120?s.adjusted[i-34]:'',s.count,s.h,s.inv,s.ap,s.swaps,s.volume,s.force,s.D,lab.delay]);
    }
    download(rows.map((row,i)=>[...row,i?s.flow:'flow']),t.toFixed(2)+'min');
  }
  function section(){
    const [a,w,h]=screen('slice'),r=min(.415*h,.395*w),u=r/M.B;
    a.translate(w/2,h/2);a.setLineDash([3,3]);a.strokeStyle='#637785';
    a.beginPath();a.arc(0,0,r,0,2*Math.PI);a.stroke();a.setLineDash([]);
    if(s.late)return FlySections.plot(a,s,u,$('organs').checked);
    const ring=sim.mesh.rings[41].ids;
    if(t>=120){
      a.beginPath();
      const gap=s.skin?ring.findIndex(id=>!s.skin[id]):-1;
      let start=true;
      for(let i=0;i<ring.length;i++){
        const id=ring[(i+max(0,gap))%ring.length];
        if(s.skin&&!s.skin[id]){start=true;continue;}
        const x=u*s.tissue[3*id+2],y=-u*s.tissue[3*id+1];
        if(start)a.moveTo(x,y);else a.lineTo(x,y);
        start=false;
      }
      if(gap<0)a.closePath();
      a.strokeStyle=mint;a.lineWidth=1.7;a.stroke();a.fillStyle='#17384a85';a.fill();
      if(s.h){
        a.beginPath();
        for(const id of ring){
          if(s.skin&&!s.skin[id])continue;
          const j=3*id,x=u*s.tissue[j+2],y=-u*s.tissue[j+1];
          // Sidewalls of the layer, clipped to the local normal depth.
          a.moveTo(x,y);a.lineTo(x-u*s.wall[id]*sim.mesh.normal[j+2],y+u*s.wall[id]*sim.mesh.normal[j+1]);
        }
        a.strokeStyle='#5dc8d273';a.lineWidth=.8;a.stroke();
      }
    }else {
      a.beginPath();a.arc(0,0,r,0,2*Math.PI);a.fillStyle='#19415160';a.fill();
    }
    a.fillStyle=mint;
    for(let i=0;i<s.count;i++){
      if(s.skin&&!s.skin[i])continue;
      if(t>=128?abs(sim.mesh.pos[i*3])>3.55:abs(s.core[i*3])>6)continue;
      a.beginPath();a.arc(u*s.core[3*i+2],-u*s.core[3*i+1],t<64?2.7:1.35,0,Math.PI*2);a.fill();
    }
    a.globalAlpha=1;
    if(t<64){a.fillStyle=gray;a.textAlign='center';a.fillText('中央 ±6 µm',0,Math.min(h/2-2,r+11));}
    if(t>180&&t<=240&&s.inv>1){
      a.strokeStyle='#c5adff';a.beginPath();a.moveTo(0,r);a.lineTo(0,r-u*s.inv);a.stroke();
    }
  }
  function chart(){
    if(s.late)return laterChart();
    const [a,w,h]=screen('plot'),x0=32,y0=13,sw=w-48,sh=h-39;
    const isEve=field==='eve', val=isEve?s.e:s.b, measured=isEve?M.eve:M.bcd;
    const ymax=max(1.06,1.05*Math.max(...val)),X=i=>x0+sw*i/100,Y=v=>y0+sh*(1-v/ymax);
    const lo=isEve?35.5:0, hi=isEve?92.5:100;
    a.fillStyle='#8396ad12';
    if(isEve){a.fillRect(x0,y0,X(lo)-x0,sh);a.fillRect(X(hi),y0,X(100)-X(hi),sh);}
    a.textAlign='right';
    for(const v of [0,.5,1]){
      a.fillStyle=gray;a.fillText(v.toFixed(1),x0-8,Y(v)+4);
      a.beginPath();a.moveTo(x0,Y(v));a.lineTo(X(100),Y(v));a.strokeStyle='#2c404f';a.stroke();
    }
    for(let i=0;i<=100;i+=20){
      a.fillStyle=gray;a.textAlign=i===0?'left':i===100?'right':'center';
      a.fillText(i===0?'前端 0%':i===100?'100% 後端':i+'%',X(i),h-6);
    }
    const path=new Path2D();
    for(let i=0;i<val.length;i++)path.lineTo(X(i+lo),Y(val[i]));
    a.strokeStyle=mint;a.lineWidth=2;a.stroke(path);
    path.lineTo(X(hi),Y(0));path.lineTo(X(lo),Y(0));path.closePath();
    const grad=a.createLinearGradient(0,y0,0,y0+sh);grad.addColorStop(0,'#52dfc548');grad.addColorStop(1,'#52dfc507');
    a.fillStyle=grad;a.fill(path);
    const show=$('showObs').checked;
    if(show)measured.forEach((v,i)=>{
      a.beginPath();a.arc(X(i+1.5),Y(v),w<500?1.45:2,0,Math.PI*2);a.fillStyle=amber;a.fill();
    });
    if(t>=120&&isEve&&$('showRNA').checked){
      a.beginPath();a.setLineDash([3,4]);a.strokeStyle='#bfafff';a.lineWidth=1.6;
      s.adjusted.forEach((v,i)=>a.lineTo(X(i+35.5),Y(v)));a.stroke();a.setLineDash([]);
    }
    if(isEve&&$('showRNA').checked)M.rna.forEach((v,i)=>{
      a.strokeStyle=amber;a.lineWidth=1.4;
      a.strokeRect(X(i+35.5)-2.6,Y(v)-2.6,5.2,5.2);
    });
    const read=$('probe');
    if(probe!==null){
      const i=probe,m=i<lo||i>hi?'対象外':M.sample(val,i-lo).toFixed(2);
      a.beginPath();a.moveTo(X(i),y0);a.lineTo(X(i),y0+sh);a.strokeStyle='#e1eeee';a.lineWidth=.8;a.stroke();
      read.textContent=i.toFixed(1)+'%　計算 '+m+(show?'　実測 '+measured[i-1.5].toFixed(2):'');
      read.style.display='block';read.style.left=min(w-read.offsetWidth-3,max(0,X(i)-read.offsetWidth/2))+'px';
    } else read.style.display='none';
  }
  function describe(){
    const texts=[
      ['受精卵の内部','卵の前端でBcdが作られ、拡散と分解で濃度差が生じます。初期の矢印は細胞質の流れを示します。','卵の長さは約500 µm。','直径170 µmと前端での供給。','密度に応じた分解と移流。'],
      ['核分裂と表層への移動','同じ細胞質の中で核が増えます。実際に計算した移動後の位置と密度を、濃度と膜の計算に使います。','核周期10〜13の平均時間と最終核数。','表層へ残る系譜と流れの形。','移流・核間の反発・表層への移動。'],
      ['Eveの縞が現れる','120分時点のBcdの分布から、RNAの位置と強度を補正し、実配列から求めた遅れを加えてEveの蓄積を計算します。','RNA 58点、比較用のタンパク質。','濃度差を位置のずれに換算する式。','伸長時間 '+lab.delay.toFixed(2)+' 分とEveの分布。'],
      ['核を膜が包む','核間隔とEveの勾配によって、場所ごとに膜の伸びが変わります。横断面で内側に伸びる線が膜です。','表層の核数と膜の成長の二相性。','基本速度と成長の上限35 µm。','各点の膜の深さと成熟度。'],
      ['腹側の折り込み','腹側の力で溝が生じ、縞の勾配が胚帯の伸びに影響します。荷重を変えると後半も再計算します。','腹溝の深さは比較用。','腹側荷重と前後方向の力を区別。','変形と格子の隣接関係の変化。'],
      ['胚帯の伸長','4時間時点の折り込みが緩み、同じ6,078点が移動を続けます。格子の接続と各点の濃度履歴を保ちます。','胚帯末端の短縮開始位置。','折り込みが緩む速さ。','伸長量と体節化の進行度。'],
      ['胚帯が短縮する','背側の標識点が後端へ移ります。胚帯の短縮とともに背側の開口が広がり、中腸と気管の原基が伸びます。','胚帯末端3時点の位置。','原基の初期寸法と経路。','標識点の移動と開口の広がり。'],
      ['背側の表皮が閉じる','背側に残った隙間が両側から狭くなります。背側から見ると開口を優先します。斜めに戻すと内部の中腸と気管も見えます。','開口の短縮速度と初期寸法。','開口輪郭の曲率。','現在の体表上の開口位置。'],
      ['中腸・気管と筋の発達','橙の中腸は折り畳まれ、水色の気管は太くなります。中腸の伸びは運動の開始に、気管の太さは充填速度に影響します。','中腸の長さ・体積と気管の形。','形と運動を結ぶ係数。','筋の張力と器官の変形。'],
      ['筋収縮の波と気管充填','筋の収縮波が体の後ろから前へ進みます。気管の充填と筋の張力から殻を押す仕事を積算します。','気管充填を産卵後の時刻と照合。','収縮周期と殻の抵抗。','12区間の張力と殻への仕事。'],
      ['幼虫が殻から出る','仕事が閾値に達すると殻が開き、収縮波で幼虫が前へ進みます。最後まで抜けた時点を孵化とします。','標準時期は約21〜22時間。','殻が開く条件と移動抵抗。','殻の開き方と脱出率。']
    ];
    if(phase===11&&!solution.late.events.wave)texts[9]=['前進波の形成前','現在の設定では、協調した前進波の開始条件に達していません。','気管の充填時刻を比較。','運動を始める成熟度は仮定。','運動の協調度と気管の充填率。'];
    if(phase===12&&!solution.late.events.hatch)texts[10]=['24時間で未到達','現在の条件では制限時間までに脱出が完了しませんでした。実際の生死は判定できません。','標準時期との比較のみ。','発達速度や殻の抵抗は近似。','進行度と未完了の工程。'];
    const [title,exp,meas,assume,out]=texts[phase-2];
    $('number').textContent=idx(phase)+' / 12';$('phase').textContent=title;$('explain').textContent=exp;
    $('inputs').innerHTML='<p>'+calc+out+'</p><p>'+obs+meas+'</p><p>'+hyp+assume+'</p>';
    $('qtylabel').textContent=phase<4?'Bcd 最大値':phase===6?'腹側の陥入量':'膜の深さ';
    $('forceHint').textContent=phase===6?'紫線は陥入量':'180分から作用';
    document.querySelectorAll('[data-step]').forEach(el=>el.setAttribute('aria-pressed',+el.dataset.step===phase-1));
  }
  function paint(){
    if(!sim||!view)return;
    s=sim.state(t,solution.force,solution.D,solution.flow);
    const q=phaseOf();
    if(phase!==q){
      phase=q;
      if(!manual)field=q<4?'bcd':'eve';
      describe();need=true;
    }
    $('nc').textContent=t>=180?'原腸形成以降':'核周期 '+s.level;
    $('count').textContent=s.count.toLocaleString('en-US');
    $('countlabel').textContent=t<120?'追跡する核':'表層の追跡点';
    $('qty').innerHTML=q<4?Math.max(...s.b).toFixed(2)+'<small>相対値</small>':(phase===6?s.inv:s.h).toFixed(1)+'<small>µm</small>';
    if(q===6){
      $('countlabel').textContent='隣接交換';$('count').textContent=s.swaps+' 回';
    }else if(s.late){
      const v=s.late;
      $('nc').textContent='6,078点を継承';
      const a=[
        ['伸長の変位',v.band,'µm','体節化',100*v.seg,'%'],
        ['短縮率',100*v.retract,'%','末端位置',s.tip,'%'],
        ['開口高',v.gap,'µm','閉鎖率',100*v.zip,'%'],
        ['神経',100*v.nerve,'%','筋',100*v.muscle,'%'],
        ['気管充填',100*v.air,'%','仕事 / 閾値',100*v.work,'%'],
        ['開口率',100*v.open,'%','脱出率',100*v.exit,'%']][q-7];
      $('countlabel').textContent=a[0];$('qtylabel').textContent=a[3];
      $('count').textContent=fmt(a[1],1)+a[2];$('qty').textContent=fmt(a[4],1)+a[5];
    }
    $('live').hidden=t<240;
    if(t>=240){
      const gut=s.organs[0],air=s.organs[1];
      $('live').innerHTML='<span>外形 '+(s.enclosed/1e6).toFixed(4)+' nL</span><span>中腸 '+(gut.opacity?fmt(gut.length,1)+' µm':'原基')+'</span><span>気管片側 '+(air.opacity?fmt(air.length,1)+' µm':'原基')+'</span>';
    }
    const sec=round(t*60);
    $('clock').textContent=[floor(sec/3600),floor(sec/60)%60,sec%60].map(i=>String(i).padStart(2,'0')).join(':');
    $('time').value=t;
    // Open a matching comparison when the standard simulation is in its measured window.
    // Changes in load, diffusion or flow do not carry over to the reference study.
    const standard=solution.force===1&&solution.D===210&&solution.flow===1;
    const compareAt=standard&&t>=solution.late.events.turn&&t<=solution.late.events.turn+120
      ? 'g&minute='+min(120,round(t-solution.late.events.turn))
      :standard&&t>=solution.late.events.open&&t<=solution.late.events.closed
        ? 'd&minute='+round(t-solution.late.events.open) : '';
    const path=($('home').getAttribute('href').startsWith('https:')?'https://tomtomyoung.github.io/AltSpice/':'')+'embryo-morphometry/index.html'+(compareAt?'?organ='+compareAt:'');
    for(const link of document.querySelectorAll('.organCompare'))
      if(link.getAttribute('href')!==path)link.setAttribute('href',path);

    if(need){
      document.querySelectorAll('[data-field]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.field===field));
      const isEve=field==='eve',show=$('showObs').checked;
      $('showRNA').parentElement.hidden=!isEve;
      $('legend').innerHTML='<span class="calc">●</span> '+(isEve?'Eve 相対量　灰色は計算範囲外':'Bcd 相対量　明るいほど高濃度');
      $('plotdesc').innerHTML='<span class="calc">━ 計算値</span>　'+(show?'<span class="obs">● タンパク質（固定）</span>　':'')+(isEve&&$('showRNA').checked?'<span class="obs">□ 入力RNA（固定）</span>　':'')+(isEve?'RNAの範囲 35.5〜92.5% で計算。第1縞は対象外。':'Bcdの実測点は比較用。計算値はモデル内の相対単位。');
      $('earlyGraph').hidden=!!s.late;$('lateGraph').hidden=!s.late;
      $('plot').setAttribute('aria-label',s.late?'胚帯の短縮から孵化までの時間変化':'前後軸の相対強度');
      $('legend').style.opacity=s.late&&!$('organs').checked ? .42 : 1;
      if(s.late){
        $('legend').innerHTML='<span style="color:#ffb46c">中腸</span> · <span style="color:#d9afff">神経</span> · <span style="color:#ef859f">筋</span> · <span style="color:#aadfff">気管</span>';
        $('plotdesc').innerHTML='<span class="calc">━ 胚帯短縮</span>　<span style="color:#70b8ff">━ 背側閉鎖</span>　<span style="color:#e798b4">━ 運動の協調</span>　<span style="color:#f7efce">━ 脱出</span>　縦軸は進行率（%）';
      }else if(isEve&&$('showRNA').checked&&t>=120)$('plotdesc').innerHTML+='<span class="hyp"> 紫の破線は補正後のRNA</span>';
      need=false;
    }
    view.update(s,field);section();chart();
  }
  function run(now){
    if(!playing)return;
    if(last)t=min(end,t+min(0.25,(now-last)/1000)*Number($('speed').value));
    last=now;paint();
    if(t>=end){pause();return;}
    frame=requestAnimationFrame(run);
  }
  function pause(){playing=false;cancelAnimationFrame(frame);$('play').textContent=t>=end?'↻ 再生':'▶ 再生';}
  function play(){
    if(t>=end){t=0;manual=false;phase=0;view.view('side');}
    playing=true;last=0;$('play').textContent='Ⅱ 停止';frame=requestAnimationFrame(run);
  }
  function jump(v,auto=false){
    if(auto&&v>240&&earlyOnly){earlyOnly=false;timeline();}
    t=M.clamp(v,0,end);pause();
    if(auto){manual=false;phase=0;view.view('side');}
    else paint();
  }
  function open(){pause();$('notes').showModal();$('notes').scrollTop=0;}
  function init(){
    sim=M.build();runModel();view=FlyView(sim.mesh,paint);
    document.querySelectorAll('[data-step]').forEach(el=>el.onclick=()=>{
      const i=+el.dataset.step;if(!i)return open();jump(jumps[i],true);if(i===8)view.view('back');
    });
    document.querySelectorAll('[data-field]').forEach(el=>el.onclick=()=>{
      field=el.dataset.field;manual=true;need=true;paint();
    });
    $('showRNA').onchange=$('showObs').onchange=()=>{need=true;paint();};
    $('force').oninput=()=>{$('strength').textContent=$('force').value+'%';pause();};
    $('diff').oninput=()=>{$('dval').textContent=$('diff').value;pause();};
    $('flow').onchange=$('force').onchange=$('diff').onchange=updateParams;
    $('restore').onclick=()=>{$('flow').checked=true;$('force').value=100;$('diff').value=210;updateParams();};
    $('span').onclick=()=>{pause();earlyOnly=!earlyOnly;timeline();paint();};
    $('organs').onchange=()=>{$('legend').style.opacity=$('organs').checked?1:.42;paint();};
    $('errors').onclick=$('compare').onclick=()=>{pause();table();$('report').showModal();$('report').scrollTop=0;};
    $('saveReport').onclick=saveReport;$('closeReport').onclick=()=>$('report').close();
    $('play').onclick=()=>playing?pause():play();
    $('begin').onclick=()=>{jump(0,true);play();};
    $('time').oninput=e=>jump(+e.target.value);
    $('about').onclick=open;$('close').onclick=()=>$('notes').close();
    $('export').onclick=save;
    $('seam').onclick=()=>jump(240,true);
    $('formation').onclick=()=>{$('organs').checked=true;jump(solution.late.events.folded??end,true);};
    $('finish').onclick=()=>jump(solution.late.events.hatch??solution.late.end,true);
    FlyChecks.init($,()=>({sim,t,solution,reference}),pause,download);
    $('plot').onpointermove=e=>{
      probe=M.clamp(round((e.offsetX-32)*100/($('plot').clientWidth-48)-1.5),0,98)+1.5;chart();
    };
    $('plot').onpointerleave=()=>{probe=null;chart();};
    window.onkeydown=e=>{
      if($('checks').open||$('notes').open||$('report').open||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||e.altKey||e.ctrlKey||e.metaKey)return;
      if(e.code==='Space'&&!e.repeat){e.preventDefault();playing?pause():play();}
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();jump(t+(e.key==='ArrowLeft'?-1:1));}
    };
    $('waiting').hidden=true;paint();
    new ResizeObserver(paint).observe($('stage'));
    window.addEventListener('resize',paint);
    $('scene').dataset.renderer=view.hardware?'webgl2':'canvas';
  }
  requestAnimationFrame(()=>{try{init();}catch(e){$('waiting').textContent='表示できません。ページを再読み込みしてください。';throw e;}});
})(FlyModel,FlyReference);
