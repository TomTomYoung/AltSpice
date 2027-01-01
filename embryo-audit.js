// Fixed comparison data. No observation in this file is fed back into the solver.
(function(g,M){
  'use strict';
  const refs=[
    ['表層の核数の推定値・表1','https://bionumbers.hms.harvard.edu/files/Number%20of%20nuclei%20counted%20at%20different%20stages%20during%20early%20development.pdf'],
    ['Barr & Reinitz・登録済み発現分布','https://doi.org/10.1371/journal.pone.0180861'],
    ['Figard ほか・膜伸長の切り替わり','https://pmc.ncbi.nlm.nih.gov/articles/PMC3888437/'],
    ['腹側の陥入・生体計測 Fig. 2','https://pmc.ncbi.nlm.nih.gov/articles/PMC4142243/'],
    ['胚帯短縮と孵化の標準時期','https://www.sdbonline.org/sites/fly/aimain/2stages.htm'],
    ['背側閉鎖の所要時間','https://pmc.ncbi.nlm.nih.gov/articles/PMC4675866/'],
    ['運動の発達と気管充填','https://pmc.ncbi.nlm.nih.gov/articles/PMC3501643/']
  ];
  const norm=a=>Array.from(a,x=>x/Math.max(...a));
  function scores(a,b){
    const n=a.length, mean=a.reduce((v,x)=>v+x,0)/n, avg=b.reduce((v,x)=>v+x,0)/n;
    let e=0,s=0,xx=0,yy=0,xy=0;
    for(let i=0;i<n;i++){
      const d=a[i]-b[i];e+=Math.abs(d);s+=d*d;
      xx+=(a[i]-mean)**2;yy+=(b[i]-avg)**2;xy+=(a[i]-mean)*(b[i]-avg);
    }
    return {n,mae:e/n,rmse:Math.sqrt(s/n),corr:xy/Math.sqrt(xx*yy)};
  }
  const peaks=(v,base)=>Array.from(v,(_,i)=>i).filter(i=>v[i]>.20&&v[i]>v[i-1]&&v[i]>v[i+1]).map(i=>i+base);
  function audit(r){
    const rows=[],mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
    function row(name,unit,value,ref,source,type='文献比較'){
      const range=Array.isArray(ref)?ref:[ref,ref];
      const delta=value==null?null:value-M.clamp(value,range[0],range[1]);
      rows.push({name,unit,value,low:range[0],high:range[1],delta,source,type});
    }
    [[718,697],[1640,1360],[3250,3180],[6350,5740,5600,5540,4650]].forEach((obs,k)=>{
      row('核周期'+(11+k)+'・表層（n='+obs.length+'）','個',M.counts[10+k],mean(obs),0,'概数の照合');
    });
    const snap=r.chem.frames[166*4],bp=norm(M.bcd.map((_,i)=>M.sample(snap.b,i+1.5)));
    const ep=norm(snap.p),et=M.eve.slice(34,92);
    const b=scores(bp,M.bcd),e=scores(ep,norm(et));
    const xp=peaks(ep,35.5),xt=peaks(et,35.5);
    const peak=xp.length===xt.length?scores(xp,xt):null;
    if(peak)xp.forEach((x,i)=>row('Eve 第'+(i+2)+'縞','胚長%',x,xt[i],1,'RNA使用'));
    const d=r.mem.states,fast=d.findIndex((a,i)=>i&&a.mean-d[i-1].mean>.5)-1;
    row('膜の変速時刻・細胞化開始から','分',fast,33.8,2,'速度を仮定');
    row('変速時の膜深さ','µm',d[fast].mean,5.7,2,'速度を仮定');
    row('陥入開始から12分','µm',r.mech[12].inv,.4*32,3,'近似比較');
    row('陥入開始から20分','µm',r.mech[20].inv,1.8*32,3,'近似比較');
    if(r.late){
      const v=r.late.events;
      row('胚帯短縮の完了','分',v.retraction,[560,620],4,'標準時期');
      row('背側閉鎖の所要時間','分',v.closed==null?null:v.closed-v.open,180,5,'文献概数');
      row('初回の前進波','分',v.wave,18.25*60,6,'時間の校正用');
      row('気管充填','分',v.air,18.5*60,6,'産卵基準');
      row('孵化完了','分',v.hatch,[1260,1320],4,'標準時期');
    }
    return {rows,b,e,peak,inv:r.mech[20].inv,ap:r.mech[60].ap,swaps:r.mech[60].swaps,
      vol:100*Math.max(...r.mech.map(x=>Math.abs(x.vol-1))),hatch:r.late?.events.hatch};
  }
  // Model-to-model comparison. Preserve spatial differences even if their
  // means cancel out. The nominal trajectory is never used as an observation.
  function transfer(control,r){
    const rms=(x,y,n=1)=>Math.sqrt(x.reduce((v,a,i)=>v+(a-y[i])**2,0)*n/x.length);
    const rows=[];
    function add(name,unit,a,b){rows.push({name,unit,base:a,value:b,delta:b==null?null:b-a});}
    function field(name,unit,fn,n){add(name+'・RMS差',unit,0,rms(fn(control),fn(r),n));}
    field('核の位置 60分','µm',x=>x.early.frames[240].xyz,3);
    field('Bcd 120分','相対量',x=>x.chem.frozen);
    field('補正RNA 120分','相対量',x=>x.chem.target);
    field('Eve 166分','相対量',x=>x.chem.frames[664].p);
    field('膜の深さ 166分','µm',x=>x.mem.states[46].depth);
    field('縞の方向性 180分','相対量',x=>x.mem.pol);
    for(const [name,unit,fn] of [
      ['腹側の陥入 200分','µm',x=>x.mech[20].inv],
      ['平均前後変位 240分','µm',x=>x.mech[60].ap],
      ['隣接交換 240分','回',x=>x.mech[60].swaps],
      ['胚帯短縮の完了','分',x=>x.late.events.retraction],
      ['背側閉鎖の完了','分',x=>x.late.events.closed],
      ['前進波の開始','分',x=>x.late.events.wave],
      ['殻が開き始める時刻','分',x=>x.late.events.breach],
      ['孵化の完了','分',x=>x.late.events.hatch]
    ])add(name,unit,fn(control),fn(r));
    return rows;
  }
  g.FlyAudit={audit,refs,scores,transfer};
})(globalThis,FlyModel);
