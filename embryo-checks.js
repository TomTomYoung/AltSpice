(function(g){
  'use strict';
  const card=(label,value)=>'<section><small>'+label+'</small><strong>'+value+'</strong></section>';
  const diff=(a,b)=>{
    let d=0;
    for(let j=0;j<a.length;j+=3)d=Math.max(d,Math.hypot(a[j]-b[j],a[j+1]-b[j+1],a[j+2]-b[j+2]));
    return d;
  };
  function init($,get,pause,download){
    let frame;
    $('inspect').onclick=()=>{
      pause();
      const {sim,t,solution:r,reference}=get();
      const state=u=>sim.state(u,r.force,r.D,r.flow);
      const s=frame=state(Math.max(240,t)),v=r.late.events;
      const right=state(240.00001),left=state(239.99999);
      const local=FlyLocal.inspect(s.tissue,s.net.tris,reference,s.normals);
      const gut=s.organs[0],air=s.organs[1];
      const when=t=>t==null?'未到達':+t.toFixed(3)+' 分';
      $('currentStats').innerHTML='<h2>現在の設定　受精から '+when(s.t)+'</h2>'+
        (t<240?'<p>表層の引継ぎが始まる240分の状態を示します。再生位置は変わりません。</p>':'')+
        '<p>初期流動'+(r.flow?'あり':'なし')+'　拡散係数 '+r.D+' µm²/分　腹側荷重 '+Math.round(100*r.force)+'%</p>'+
        '<div class="metricGrid">'+card('外形体積 / 240分',s.relativeVolume.toFixed(7))+
        card('局所体積比の最小～最大',local.min.toFixed(2)+'～'+local.max.toFixed(2))+
        card('中腸の中心線長',gut.opacity?gut.length.toFixed(1)+' µm':'原基')+
        card('片側の気管長',air.opacity?air.length.toFixed(1)+' µm':'原基')+'</div>'+
        '<p>外形全体は体積補正を行います。局所体積比は厚さ1 µmの仮想層を12,152個の三角柱に分け、同じ面の240分の値で割っています。1より大きいほど局所が拡張しています。実際の細胞体積は未測定です。</p>'+
        '<p>240分の前後各0.00001分で、表層の最大移動は '+diff(left.tissue,right.tissue).toExponential(2)+' µm、核位置の最大移動は '+diff(left.core,right.core).toExponential(2)+' µmです。6,078点のIDと面の接続を保持します。</p>'+
        '<p>背側閉鎖 '+when(v.closed)+'　気管充填 '+when(v.air)+'　殻の開き始め '+when(v.breach)+'　孵化 '+when(v.hatch)+'</p>';
      $('measured').innerHTML='<p>以下は標準条件で計算済みの値です。条件の変更には連動しません。</p>'+
        '<div class="metricGrid">'+card('背側開口の輪郭一致度（IoU）','0.785')+
        card('中腸の長さ比の平均絶対誤差','0.062')+'</div>'+
        '<p>別研究の背側開口は、最初の高さを合わせて1,700秒後に比較しました。中腸は同一研究で校正に使わなかった4時点を照合しています。90分後の表面積比は計算1.808、観察1.314で約38%過大です。</p>'+
        '<p>標準条件の647時点で面の交差・接触は0組。240分以降の外形体積の最大相対偏差は5.76×10⁻⁸、仮想層の局所体積比は0.232～6.720でした。局所の伸び縮みは大きく、細胞ごとの保存則は課していません。</p>';
      $('checks').showModal();$('checks').scrollTop=0;
    };
    $('dismiss').onclick=()=>$('checks').close();
    $('savePoints').onclick=()=>{
      const s=frame;
      const rows=[['minute','material_id','x_um','y_um','z_um','core_x_um','core_y_um','core_z_um','wall_um','bcd_relative','eve_relative','retained_cue','D','force','flow']];
      for(let i=0;i<s.count;i++){
        const j=i*3;
        rows.push([s.t,i,...s.tissue.subarray(j,j+3),...s.core.subarray(j,j+3),s.wall[i],s.material.b[i],s.material.e[i],s.material.memory[i],s.D,s.force,s.flow]);
      }
      download(rows,'cells-'+s.t.toFixed(3));
    };
  }
  g.FlyChecks={init};
})(globalThis);
