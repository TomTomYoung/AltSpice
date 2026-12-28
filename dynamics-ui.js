'use strict';
const S = AltSolid, $ = id => document.getElementById(id), val = id => $(id).valueAsNumber;
const fmt = (x,n=5) => Number(x).toFixed(n), deg = a => a*180/Math.PI;
let current, result, revision=0;
const teal='#006c68',orange='#b14924',grey='#68818a';
function plot(id, data, title, bottom, lineSets, focus, square=false) {
  const root=$(id), W=square?415:Math.max(342,root.clientWidth), H=square?410:253;
  const [a,b,c,d]=data, left=51,right=W-19,top=34,bot=H-46;
  const x=n=>left+(right-left)*(n-a)/(b-a),y=n=>bot-(bot-top)*(n-c)/(d-c);
  let s='<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+title+'　'+bottom+'" viewBox="0 0 '+W+' '+H+'">';
  function label(X,Y,str,anchor='middle') {
    s+='<text font-size="13" fill="#3d5c65" x="'+X+'" y="'+Y+'" text-anchor="'+anchor+'">'+str+'</text>';
  }
  function line(X,Y,U,V) {
    s+='<path d="M'+X+' '+Y+'L'+U+' '+V+'" stroke="#d7e4e3"/>';
  }
  for(let i=0;i<=4;i++){
    const n=a+(b-a)*i/4, m=c+(d-c)*i/4;
    line(x(n),top,x(n),bot);line(left,y(m),right,y(m));
    label(x(n),bot+18,+n.toPrecision(3));label(left-6,y(m)+4,+m.toPrecision(3),'end');
  }
  label(4,15,title,'start');label((left+right)/2,H-4,bottom);
  for(let [series,color,dashed] of lineSets){
    let path='',cmd='M';
    for(let [u,v] of series){
      if(!Number.isFinite(v)){cmd='M';continue}
      path+=cmd+fmt(x(u),2)+' '+fmt(y(v),2);cmd='L';
    }
    s+='<path fill="none" d="'+path+'" stroke="'+color+'" stroke-width="'+(dashed?1.6:2.6)+'" stroke-linejoin="round" '+(dashed?'stroke-dasharray="5 4"':'')+'/>';
  }
  if(focus)s+='<circle fill="'+orange+'" stroke="white" stroke-width="1.5" r="5.5" cx="'+x(focus[0])+'" cy="'+y(focus[1])+'"/>';
  root.innerHTML=s+'</svg>';
}
function pathView() {
  const r=result, path=r.returnPath,i=val('cycle'),q=path[i];
  if(!q){$('recovery').textContent='この変化量での一周は成立しません。';$('inspect').textContent=r.failed;return}
  const points=path.map(({x},j)=>[j,100*(x/r.x-1)]);
  const m=Math.max(.1,...points.map(p=>Math.abs(p[1])));
  const min=Math.min(0,...points.map(p=>p[1])),max=Math.max(0,...points.map(p=>p[1]));
  const end=Math.ceil(Math.max(1,path.length-1)/4)*4;
  plot('recovery',[0,end,min<0?-m:-.04*m,max>0?m:.04*m],'離脱速度のずれ (%)','経過周期',
    [[[[0,0],[end,0]],grey,true],[points,teal]],points[i]);
  $('inspect').textContent=i+' 周期後　'+fmt(points[i][1],4)+'%　｜　次の一周 '+fmt(q.period,6)+' 秒';
}
function waveView() {
  const r=result,w=r.trace,i=val('instant'),a=w[i],m=Math.ceil(deg(r.peak)/10)*10;
  const points=w.map(b=>[b.t,deg(b.q)]);
  plot('wave',[0,r.period,-m,m],'爪軸角度 (°)','時刻 (秒)',[[points,teal]],points[i]);
  $('moment').textContent=fmt(a.t,6)+' 秒　'+a.phase+'　｜　爪軸 '+fmt(deg(a.q),2)+'°　｜　歯車 '+fmt(deg(a.b-w[0].b),2)+'°';
}
function mapView(){
  const r=result,points=r.sample.map(s=>[100*(s.x/r.x-1),s.next===null?null:100*(s.next/r.x-1)]);
  const m=Math.max(20,...points.map(p=>Math.abs(p[1])));
  plot('map',[-m,m,-m,m],'次の離脱 (%)','現在の離脱 (%)',[[[[-m,-m],[m,m]],grey,true],[points,teal]],[0,0],true);
}
function status(msg,error=false){
  $('state').className=error?'err':'';
  $('state').textContent=msg;
}
function show(r){
  result=r;
  $('results').hidden=false;
  const title=r.stable?'固定点の近傍で局所安定':'安定性の判定を保留';
  status(title+'　｜　'+(r.failed?'速度変更後は '+r.failed:r.recover==null?'180周期の範囲で回復を確認できません。':'離脱速度を '+fmt(100*r.kick,2)+'% 変えてから '+r.recover+' 周期で許容範囲に入りました。'),!r.stable||!!r.failed);
  $('numbers').innerHTML=[
    ['定常周期',fmt(r.period,6)+' 秒'],['写像の傾き λ',fmt(r.lambda,6)],
    ['離脱角速度',fmt(r.x,4)+' rad/s'],['片振幅',fmt(deg(r.peak),2)+'°']
  ].map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('');
  $('cycle').max=Math.max(0,r.returnPath.length-1);
  $('cycle').value=r.recover??0;
  $('instant').max=r.trace.length-1;
  $('instant').value=r.trace.findIndex(a=>a.phase==='受け');
  $('timing').textContent=r.free?
    '同じ振幅で摩擦と駆動を外した理想自由周期は '+fmt(r.free,6)+' 秒。運転時との差は '+fmt((r.period-r.free)*1000,3)+' ms（'+fmt((r.period/r.free-1)*100,3)+'%）です。接触・駆動・減衰の影響を含みます。':
    '棒テンプにはこの設計で復元トルクがないので、駆動を外した自由振動の周期は定義できません。';
  if(r.free){
    const target=r.params.n===4?1:.4;
    $('timing').textContent+=' 原版の設計目標 '+fmt(target,3)+' 秒に対する周期の差は '+fmt((r.period/target-1)*100,3)+'% です。';
  }
  $('errors').textContent='始動から '+r.settle.length+' 回の写像反復。残差 |P(x) − x| = '+r.residual.toExponential(2)+' rad/s。粗い刻みでの周期 '+fmt(r.coarsePeriod,7)+' 秒、λ = '+fmt(r.coarseLambda,7)+'。差分幅を倍にした λ = '+fmt(r.lambdaWide,7)+'。';
  pathView();mapView();waveView();
}
function invalidate(){
  result=null;revision++;$('results').hidden=true;
  status('入力を変えました。「計算する」で結果を更新できます。');
}
function run(){
  invalidate();
  if(!$('settings').reportValidity())return;
  const opts={mu:val('mu'),T:val('torque'),offset:val('off'),kick:val('kick')/100};
  const job=revision;
  status('始動、固定点、速度変更後の運動を計算中…');
  setTimeout(()=>{
    if(job!==revision)return;
    try{show(S.vergeMap.analyze(current,opts))}
    catch(e){$('results').hidden=true;result=null;status('周期運動が成立しないか、解析範囲外です。'+e.message,true)}
  },35);
}
function preset(m,mu=m.mu,T=m.T,h=0){
  current=m;
  for(const btn of document.querySelectorAll('[data-n]'))btn.setAttribute('aria-pressed',+btn.dataset.n===m.n);
  $('name').textContent=m.id+'　'+m.name;
  $('design').href='index.html#solid-clock'+m.n;
  $('mesh').href='https://tomtomyoung.github.io/tools/altspice/clocks/h0'+m.n+'/';
  $('fem').href=$('femDetail').href=$('mesh').href+'fem.html';
  $('mu').value=mu;$('torque').value=+T.toPrecision(10);
  $('off').max=m.scale*5;$('off').value=+h.toPrecision(6);$('kick').value=5;
  run();
}
function download(){
  const r=result;if(!r)return;
  const lines=[['model','mu','torque_Nm','offset_mm','kick','fixed_rad_s','lambda','period_s','recovery_cycles'],
    [r.id,r.params.mu,r.params.T,r.params.offset,r.kick,r.x,r.lambda,r.period,r.recover],[],
    ['series','cycle','in_rad_s','out_rad_s','period_s','amplitude_rad']];
  for(const name of ['settle','sample','returnPath'])r[name].forEach((q,i)=>lines.push([name,i,q.x,q.next,q.period,q.peak]));
  lines.push([],['time_s','lever_rad','wheel_delta_rad','lever_rad_s','wheel_rad_s','phase']);
  for(const q of r.trace)lines.push([q.t,q.q,q.b-r.trace[0].b,q.v,q.w,q.phase]);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\uFEFF'+lines.map(l=>l.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  a.download=r.id+'-return.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000);
}
function jointTest(){
  try{
    const ans=S.contact.step({mass:[1,1,.02],v:[val('vx'),-1,1],force:[0,-9.81,0],dt:.01,
      joints:$('joint').checked?[{row:[1,0,0]}]:[],
      contacts:[-.2,.2].map(x=>({N:[0,1,x],T:[1,0,.015],mu:val('fric')}))});
    const list=ans.impulses.map((p,i)=>(i?'右':'左')+'　法線 '+fmt(p.normal,4)+' N·s　接線 '+fmt(p.tangent,4)+' N·s');
    $('jointOut').textContent=list.join('\n')+'\n衝突後の横速度 '+fmt(ans.v[0],5)+' m/s、縦速度 '+fmt(ans.v[1],5)+' m/s、角速度 '+fmt(ans.v[2],5)+' rad/s。'+(ans.joint.length?' 横拘束の力積 '+fmt(ans.joint[0],5)+' N·s。':'')+' 同じ速度に対し力積の分配が複数ある場合は一解を表示します。';
  }catch(e){$('jointOut').textContent=e.message}
}
function impactTest(){
  const opt={E:val('mod')*1e9,speed:val('speed'),damping:val('damp'),n:+$('meshN').value};
  try{
    const u=S.contact.impact(opt),v=S.contact.impact({...opt,n:opt.n*2});
    $('impactOut').textContent=opt.n+' 要素の最大力 '+fmt(u.peak,3)+' N → '+opt.n*2+' 要素で '+fmt(v.peak,3)+' N。\n細分割時の接触時間 '+fmt(v.t*1e6,2)+' μs、最大局所変形 '+fmt(v.deformation*1e6,3)+' μm、反発速度比 '+fmt(v.bounce,4)+'。エネルギー収支の相対残差 '+v.error.toExponential(2)+'。';
    const points=r=>r.trace.map(a=>[a[0]*1e6,a[1]]);
    plot('contactPlot',[0,Math.max(u.t,v.t)*1e6,0,Math.max(u.peak,v.peak)*1.06],'接触力 (N)','時刻 (μs)',[[points(v),teal],[points(u),orange,true]]);
  }catch(e){$('impactOut').textContent=e.message;$('contactPlot').replaceChildren()}
}
for(const btn of document.querySelectorAll('[data-n]'))btn.onclick=()=>{
  const n=+btn.dataset.n;
  history.replaceState(null,'','?clock='+n);
  preset(S.verges[n-3].m);
};
$('base').onclick=()=>preset(current);
$('weak').onclick=()=>preset(current,current.mu,current.weak);
$('rough').onclick=()=>preset(current,.35);
$('gap').onclick=()=>preset(current,current.mu,current.T,current.scale*5);
$('settings').oninput=invalidate;
$('cycle').oninput=pathView;$('instant').oninput=waveView;$('csv').onclick=download;
for(const [id,fn] of [['settings',run],['jointForm',jointTest],['impactForm',impactTest]]){
  $(id).onsubmit=e=>{e.preventDefault();fn()};
}
$('jointForm').oninput=()=>{$('jointOut').textContent='再計算してください。'};
$('impactForm').oninput=()=>{$('impactOut').textContent='再計算してください。';$('contactPlot').replaceChildren()};
let timer;
window.onresize=()=>{clearTimeout(timer);timer=setTimeout(()=>{
  if(result){mapView();waveView();pathView()}
  if($('contactPlot').childElementCount)impactTest();
},160)};
const n=+new URLSearchParams(location.search).get('clock');
preset(S.verges.find(x=>x.m.n===n)?.m||S.verges[1].m);
jointTest();impactTest();
