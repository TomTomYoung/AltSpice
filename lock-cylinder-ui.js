// Linked views and exports for the two cylinder experiments.
(function(D){
  'use strict';
  const $=id=>document.getElementById(id);
  const deg=f=>f.angle*180/Math.PI;
  const mm=v=>v.toFixed(2)+' mm';
  const ink={...D.colors,hole:'#193746',rim:'#ffe6ae',floor:'#b36b24',axis:'#d8fff6',fine:'#885829'};
  function shapes(items,x,y,s){
    return '<g transform="translate('+x+' '+y+') scale('+s+' '+(-s)+')" stroke="#112f3d" stroke-linejoin="round" stroke-width=".43">'+
      items.map(({kind,k,p})=>{
        const fill=ink[kind];
        if(k==='circle')return '<circle cx="'+p[0][0]+'" cy="'+p[0][1]+'" r="'+(p[1][0]-p[0][0])+'" fill="'+fill+'"/>';
        const style=k==='line'?'fill="none" stroke="'+fill+'" '+(kind==='axis'?'stroke-dasharray="2 1.4"':'stroke-width=".59"'):'fill="'+fill+'"';
        return '<polyline points="'+p.concat(k==='poly'?[p[0]]:[]).join(' ')+'" '+style+'/>';
      }).join('')+'</g>';
  }
  function label(x,y,text,color='#d6ebe9',size=16){
    return '<text x="'+x+'" y="'+y+'" fill="'+color+'" font-size="'+size+'" font-weight="600">'+text+'</text>';
  }
  function svg(r,f){
    const {side,rear,separate}=D.drawing(r.m,f);
    const left=f.key-29,s=Math.min(3.3,510/(100-left)),x=276-(left+100)*s/2;
    let g='<path d="M550 20V347" stroke="#53707c"/>'+
      label(19,30,separate>.5?'軸断面 · 外筒を離して表示':'軸断面 · ピンとばね')+
      label(564,30,'後端 · 閂と受け')+shapes(side,x,187,s)+shapes(rear,728,185,3.02)+
      label(564,68,'内筒　'+deg(f).toFixed(2)+'°','#ffcc72',19)+
      label(564,273,'閂の移動　'+mm(f.mm),'#9fdae4')+
      label(564,307,'境目に残るピン　'+f.remaining+' 組',f.remaining?'#ffb698':'#83efcf');
    for(const [i,[name,k]] of [['鍵','key'],['下ピン','lower'],['上ピン','driver'],['内筒','plug'],['外筒','case']].entries())
      g+='<circle cx="'+(28+103*i)+'" cy="348" r="6.5" fill="'+ink[k]+'"/>'+label(42+103*i,354,name);
    return g;
  }
  function panel(){
    let view,ref,rows,tag;
    function reset(){
      if(!view)return;
      const host=$('cyView');
      view.orient(.41,.27);
      view.fit();
      view.scale(Math.min(2.86,1.16*host.clientWidth/host.clientHeight));
    }
    function solidView(r,f){
      const m=r.m,next=[r.n,m.wrong].join('-');
      if(!view)view=AltSolid.view($('cyView'),()=>{},new THREE.Box3(
        new THREE.Vector3(-132,-42,-56),new THREE.Vector3(115,42,34)));
      if(next!==tag){
        ref=r.frames[0];
        const built=AltSolid.build(D.solid(m,ref));
        view.update(built,null);
        rows=built.filter(row=>!row.hidden).map((row,i)=>[row.p.cylinderMotion,view.group.children[i]]);
        tag=next;
      }
      // Rigid pieces move from the cached cutaway pose. Only the coils stretch.
      const rot=a=>new THREE.Matrix4().makeRotationX(a);
      for(const [id,mesh] of rows){
        if(id==='fixed')continue;
        mesh.matrixAutoUpdate=false;
        const A=mesh.matrix;
        if(id==='turn'||id==='key'){
          A.makeRotationX(f.angle-ref.angle);
          if(id==='key')A.setPosition(f.key-ref.key,0,0);
        }else if(id==='bolt')A.makeTranslation(0,0,f.mm-ref.mm);
        else{
          const i=Number(id.slice(-1)),u=f.pins[i],v=ref.pins[i],sign=m.pins[i].sign;
          if(id.startsWith('lower'))A.makeTranslation(0,sign*(u.h-v.h),0).multiply(rot(-ref.angle)).premultiply(rot(f.angle));
          else if(id.startsWith('upper'))A.makeTranslation(0,sign*(u.bottom-v.bottom),0);
          else{
            const end=m.cap-m.driver,ratio=(end-u.bottom)/(end-v.bottom);
            A.makeScale(1,ratio,1).setPosition(0,sign*m.cap*(1-ratio),0);
          }
        }
        mesh.matrixWorldNeedsUpdate=true;
      }
      view.draw();
    }
    function show(r,f,spatial){
      if(spatial)solidView(r,f);
      else $('simulation').innerHTML=svg(r,f);
      $('pinStates').innerHTML=f.pins.map((p,i)=>'<div class="'+(p.across?'crosses':'')+'"><strong>'+
        r.m.pins[i].id+'　'+(p.across?'掛かり':'通過可')+'</strong>'+
        '<span>縮み '+mm(p.compression)+'</span><span>力 '+(p.compression*r.o.k).toFixed(2)+' N</span></div>').join('');
      $('cyStatus').textContent='鍵の移動 '+mm(r.m.stroke+f.key)+'　内筒 '+deg(f).toFixed(2)+'°　閂の移動 '+mm(f.mm);
    }
    return {reset,show};
  }
  function describe(r){
    if(!r.valid)return '判定保留。接触の貫入量か速度残差が許容値を超えました。時間刻みを小さくして確認してください。';
    if(!r.o.reverse&&!r.unlock){
      const why=r.open.remaining?'境目に '+r.open.remaining+' 組のピンが残りました。':'閂が受けを抜け切りません。';
      return '解錠は不成立です。'+why+'内筒は '+deg(r.open).toFixed(2)+'°、重なりは '+mm(r.open.overlap)+' です。';
    }
    const open=r.o.reverse?'開いた位置から開始。':'解錠時の隙間は '+mm(-r.open.overlap)+'。';
    if(!r.lock)return open+'鍵を戻した後に、抜き取り・ピンの掛かり・閂の重なりの条件がそろいません。';
    return open+(r.holds?'鍵を抜いて '+r.o.load+' N で引いた間も、重なりは '+mm(r.minHold)+' 以上です。':'保持条件を満たしませんでした。');
  }
  function checkpoints(r,box,seek){
    for(const [text,t] of [['差し込み',.36],['回転前',.68],['回転中',1],['逆回転',1.78],['抜き取り',2.55]]){
      const i=r.frames.findIndex(f=>f.t===t);if(i<0)continue;
      const b=document.createElement('button');b.textContent=text+'　'+t.toFixed(2)+' s';
      b.onclick=()=>seek(i);box.append(b);
    }
    box.hidden=false;
    $('keyPlan').innerHTML=shapes(D.drawing(r.m,r.open).plan,130,49,4)+
      label(15,104,r.n===7?'片縁の切り欠き · 4 列':'両面のくぼみ · 3 列ずつ');
    $('cySpec').textContent='鍵身長 '+r.m.length+' mm　幅 '+r.m.width+' mm　'+(r.n===8?'表裏各面の深さ':'切り欠き深さ')+' '+r.m.pockets.map(p=>p.depth.toFixed(2)).join(' / ')+' mm';
  }
  function metrics(r){
    return [['最大の軸方向操作力',r.peakForce.toFixed(2)+' N'],['最大操作トルク',r.peakTorque.toFixed(3)+' N·m'],
      ['最大のばね圧縮量',mm(r.maxCompression)],['摩擦損失',(r.friction*1000).toFixed(2)+' mJ'],
      ['最大貫入',(r.maxPen*1000).toFixed(2)+' μm'],['速度残差',r.residual.toExponential(2)+' m/s']];
  }
  function trace(r,csv){
    const {o,m}=r;
    csv(['time_s','key_mm','angle_deg','bolt_mm','overlap_mm','crossing_pairs','held','normal_N','friction_N','push_peak_N','torque_Nm','loss_J','principal_pair',
      'wrong','mu','spring_N_mm','force_limit_N','torque_limit_Nm','load_N','dt_s','valid',
      ...m.pins.flatMap(p=>['tip_mm','lower_end_mm','upper_end_mm','compression_mm','spring_N'].map(x=>p.id+'_'+x))],
      r.frames.map(f=>[f.t,f.key+m.stroke,deg(f),f.mm,f.overlap,f.remaining,f.held,f.normal,f.friction,f.force,f.torque,f.loss,f.pair,o.wrong,o.mu,o.k,o.force,o.torque,o.load,1/o.hz,r.valid,
        ...f.pins.flatMap(p=>[p.h,p.top,p.bottom,p.compression,o.k*p.compression])]),'trace');
  }
  Object.assign(D,{panel,describe,checkpoints,metrics,trace});
})(LockCylinder);
