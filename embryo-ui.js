(function(M,R){
  'use strict';
  const $=id=>document.getElementById(id);
  const {min,max,floor,round,hypot,abs}=Math;
  const steps=['実配列 ↗','受精卵','核分裂','遺伝子発現','細胞化','折り込み'];
  const jumps=[null,0,82,145,166,200];
  const mint='#64e7d2',amber='#ffc26e',gray='#95adbe';
  const calc='<b class="calc">● 計算</b>',obs='<b class="obs">◆ 実測由来</b>',hyp='<b class="hyp">▲ 仮定</b>';
  let sim,view,t=166,s,field='eve',phase=0,playing=false,frame,last,need=true,probe=null,manual=false;
  const lab=M.product;
  $('source').href=R.source;
  $('summary').innerHTML='dm3　2R　  5,862,089 – 5,875,238<br>13,150 bp　GC含量 '+(100*lab.gc).toFixed(2)+'%<br>転写区間 '+lab.bp.toLocaleString('en-US')+' bp　Eve '+lab.peptide.length+' アミノ酸<br>計算した伸長時間　約 '+lab.delay.toFixed(2)+' 分';
  $('dna').textContent=R.dna.match(/.{1,60}/g).map((str,i)=>(R.start+i*60)+'   '+str).join('\n');
  $('stages').innerHTML=steps.map((v,i)=>'<button data-step="'+i+'"><b>0'+(i+1)+'</b>'+v+'</button>').join('');
  const screen=(id)=>{
    const c=$(id),w=c.clientWidth,h=c.clientHeight,r=min(2,devicePixelRatio||1);
    if(c.width!==round(w*r)||c.height!==round(h*r)){c.width=round(w*r);c.height=round(h*r);}
    const a=c.getContext('2d');a.setTransform(r,0,0,r,0,0);a.clearRect(0,0,w,h);
    a.font='11px system-ui,sans-serif';a.lineWidth=1;
    return [a,w,h];
  };
  function section(){
    const [a,w,h]=screen('slice'),r=min(.415*h,.395*w),u=r/M.B;
    a.translate(w/2,h/2);a.setLineDash([3,3]);a.strokeStyle='#637785';
    a.beginPath();a.arc(0,0,r,0,2*Math.PI);a.stroke();a.setLineDash([]);
    const ring=sim.mesh.rings[41].ids;
    if(t>=120){
      a.beginPath();
      for(const id of ring)a.lineTo(u*s.tissue[3*id+2],-u*s.tissue[3*id+1]);
      a.closePath();a.strokeStyle=mint;a.lineWidth=1.7;a.stroke();a.fillStyle='#17384a85';a.fill();
      if(s.h){
        a.beginPath();
        for(const id of ring){
          const j=3*id,x=u*s.tissue[j+2],y=-u*s.tissue[j+1];
          // Sidewalls of the layer, clipped to the local normal depth.
          a.moveTo(x,y);a.lineTo(x-u*s.h*sim.mesh.normal[j+2],y+u*s.h*sim.mesh.normal[j+1]);
        }
        a.strokeStyle='#5dc8d273';a.lineWidth=.8;a.stroke();
      }
    }else {
      a.beginPath();a.arc(0,0,r,0,2*Math.PI);a.fillStyle='#19415160';a.fill();
    }
    a.fillStyle=mint;
    for(let i=0;i<s.count;i++){
      if(t>=128?abs(sim.mesh.pos[i*3])>3.55:abs(s.core[i*3])>6)continue;
      a.beginPath();a.arc(u*s.core[3*i+2],-u*s.core[3*i+1],t<64?2.7:1.35,0,Math.PI*2);a.fill();
    }
    if(t<64){a.fillStyle=gray;a.textAlign='center';a.fillText('中央 ±6 µm',0,Math.min(h/2-2,r+11));}
    if(t>180&&s.inv>1){
      a.strokeStyle='#c5adff';a.beginPath();a.moveTo(0,r);a.lineTo(0,r-u*s.inv);a.stroke();
    }
  }
  function chart(){
    const [a,w,h]=screen('plot'),x0=32,y0=13,sw=w-48,sh=h-39;
    const isEve=field==='eve', val=isEve?s.e:s.b, measured=isEve?M.eve:M.bcd;
    const X=i=>x0+sw*i/100,Y=v=>y0+sh*(1-v/(isEve?1.07:1.4));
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
      ['受精卵の内部','前端付近に母親由来のRNAがあると仮定し、Bcdタンパク質の広がりを計算します。','卵の長さは約500 µm。','直径170 µmの楕円体と、前端からの供給量を設定。','Bcdの拡散と分解。'],
      ['核分裂と表層への移動','初めは一つの細胞質の中で核が増えます。分裂後の核が外側に広がり、表層に並ぶ様子を追います。','核周期10〜13の平均時間と、最終的な表層核数。','核の移動先と表層に残る系譜。卵黄核などは省略。','親から娘核への移動とBcdの分布。'],
      ['Eveの縞が現れる','実測したRNAの位置分布と、実配列から求めた伸長時間を使い、タンパク質が蓄積する様子を計算します。','前後軸のRNA 58点を使用。黄の点は比較用のタンパク質。','120分からの発現開始と、時間による増減。','伸長時間 '+lab.delay.toFixed(2)+' 分とEveの相対量。'],
      ['核を膜が包む','表層の核と核の間に膜が伸びます。横断面で、外周から内側へ伸びる細い線を確認できます。','表層核数6,078と、膜の成長速度0.2・1.2 µm/分。','全ての膜が同時に伸び、深さ35 µmで止まる設定。','時間ごとの膜の深さとEveの相対量。'],
      ['腹側が内側に折れ込む','腹側の細胞層を内側に引くと、周囲の細胞も動いて溝ができます。収縮荷重を変えて断面を比較できます。','陥入が途中で加速する時期を参考にしました。','荷重の形と強さは手動設定。Eveの分布とは独立です。','隣り合う点をばねで結んだ表面の変位。']
    ];
    const [title,exp,meas,assume,out]=texts[phase-2];
    $('number').textContent='0'+phase+' / 06';$('phase').textContent=title;$('explain').textContent=exp;
    $('inputs').innerHTML='<p>'+calc+out+'</p><p>'+obs+meas+'</p><p>'+hyp+assume+'</p>';
    $('qtylabel').textContent=phase<4?'Bcd 最大値':phase===6?'腹側の陥入量':'膜の深さ';
    $('forceHint').textContent=phase===6?'断面の紫線が陥入量':'180分から作用';
    document.querySelectorAll('[data-step]').forEach(el=>el.setAttribute('aria-pressed',+el.dataset.step===phase-1));
  }
  function paint(){
    if(!sim||!view)return;
    s=sim.state(t,+$('force').value/100,+$('diff').value);
    const q=t<8?2:t<120?3:t<150?4:t<180?5:6;
    if(phase!==q){
      phase=q;
      if(!manual)field=q<4?'bcd':'eve';
      describe();need=true;
    }
    $('nc').textContent=t>=180?'原腸形成以降':'核周期 '+s.level;
    $('count').textContent=s.count.toLocaleString('en-US');
    $('countlabel').textContent=t<120?'追跡する核':'表層の追跡点';
    $('qty').innerHTML=q<4?Math.max(...s.b).toFixed(2)+'<small>相対値</small>':(phase===6?s.inv:s.h).toFixed(1)+'<small>µm</small>';
    const sec=round(t*60);
    $('clock').textContent=[floor(sec/3600),floor(sec/60)%60,sec%60].map(i=>String(i).padStart(2,'0')).join(':');
    $('time').value=t;
    $('strength').textContent=$('force').value+'%';
    if(need){
      document.querySelectorAll('[data-field]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.field===field));
      const isEve=field==='eve',show=$('showObs').checked;
      $('showRNA').parentElement.hidden=!isEve;
      $('legend').innerHTML='<span class="calc">●</span> '+(isEve?'Eve 相対量　灰色は計算範囲外':'Bcd 相対量　明るいほど高濃度');
      $('plotdesc').innerHTML='<span class="calc">━ 計算値</span>　'+(show?'<span class="obs">● タンパク質（固定）</span>　':'')+(isEve&&$('showRNA').checked?'<span class="obs">□ 入力RNA（固定）</span>　':'')+(isEve?'RNAの範囲 35.5〜92.5% で計算。第1縞は対象外。':'Bcdの実測点は比較用。計算値はモデル内の相対単位。');
      need=false;
    }
    view.update(s,field);section();chart();
  }
  function run(now){
    if(!playing)return;
    if(last)t=min(240,t+min(0.25,(now-last)/1000)*Number($('speed').value));
    last=now;paint();
    if(t>=240){pause();return;}
    frame=requestAnimationFrame(run);
  }
  function pause(){playing=false;cancelAnimationFrame(frame);$('play').textContent=t>=240?'↻ 再生':'▶ 再生';}
  function play(){
    if(t>=240){t=0;manual=false;phase=0;view.view('side');}
    playing=true;last=0;$('play').textContent='Ⅱ 停止';frame=requestAnimationFrame(run);
  }
  function jump(v,auto=false){
    t=M.clamp(v,0,240);pause();
    if(auto){manual=false;phase=0;view.view('side');}
    paint();
  }
  function open(){pause();$('notes').showModal();$('notes').scrollTop=0;}
  function save(){
    const rows=['minute,material_AP_percent,computed_Bcd,computed_Eve,reference_Bcd_relative,reference_Eve_relative,reference_RNA_relative,tracked_points,computed_membrane_um,computed_ventral_um,assumed_force_ratio,assumed_D_um2_min,DNA_delay_min'];
    for(let i=0;i<99;i++){
      const x=i+1.5,ok=i>=34&&i<=91;
      rows.push([t.toFixed(3),x,M.sample(s.b,x),ok?s.e[i-34]:'',M.bcd[i],M.eve[i],ok?M.rna[i-34]:'',s.count,s.h,s.inv,s.force,s.D,lab.delay].join(','));
    }
    const a=document.createElement('a');a.download='AltSpice-embryo-'+t.toFixed(2)+'min.csv';
    a.href=URL.createObjectURL(new Blob([rows.join('\r\n')],{type:'text/csv'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  }
  function init(){
    sim=M.build();view=FlyView(sim.mesh,paint);
    document.querySelectorAll('[data-step]').forEach(el=>el.onclick=()=>{
      const i=+el.dataset.step;if(!i)return open();jump(jumps[i],true);
    });
    document.querySelectorAll('[data-field]').forEach(el=>el.onclick=()=>{
      field=el.dataset.field;manual=true;need=true;paint();
    });
    $('showRNA').onchange=$('showObs').onchange=()=>{need=true;paint();};
    $('force').oninput=paint;
    $('diff').oninput=()=>{$('dval').textContent=$('diff').value;field='bcd';manual=true;need=true;paint();};
    $('play').onclick=()=>playing?pause():play();
    $('begin').onclick=()=>{jump(0,true);play();};
    $('time').oninput=e=>jump(+e.target.value);
    $('about').onclick=open;$('close').onclick=()=>$('notes').close();
    $('export').onclick=save;
    $('plot').onpointermove=e=>{
      probe=M.clamp(round((e.offsetX-32)*100/($('plot').clientWidth-48)-1.5),0,98)+1.5;chart();
    };
    $('plot').onpointerleave=()=>{probe=null;chart();};
    window.onkeydown=e=>{
      if($('notes').open||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||e.altKey||e.ctrlKey||e.metaKey)return;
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
