// Optional integration smoke test for the offline bundle. Runs the supplied
// HTML scripts against a minimal DOM and a real CPU canvas, without layout.
// Requires @napi-rs/canvas. The browser test covers real pointer input and CSS.
'use strict';
const {createCanvas,Path2D}=require('@napi-rs/canvas'),fs=require('node:fs');
const assert=require('node:assert/strict'),vm=require('node:vm');
const html=fs.readFileSync(process.argv[2],'utf8');
const map=new Map(),buttons=[],links=[],queue=[],downloads=[];
let width=910,height=380;
function element(tag,attrs=''){
  const e=tag==='canvas'?createCanvas(1,1):{};
  Object.assign(e,{tag,style:{},dataset:{},parentElement:{},hidden:/\bhidden\b/.test(attrs),
    checked:/\bchecked\b/.test(attrs),setAttribute(k,v){this[k]=String(v);},getAttribute(k){return this[k];},
    click(){if(this.download)downloads.push([this.download,this.href]);else this.onclick?.();},
    showModal(){this.open=true;},close(){this.open=false;}});
  if(tag==='canvas'){
    const context=e.getContext.bind(e);
    e.getContext=k=>k==='webgl2'?null:context(k);
  }
  for(const [,k,v] of attrs.matchAll(/([\w-]+)="([^"]*)"/g)){
    if(k.startsWith('data-'))e.dataset[k.slice(5)]=v;
    else if(k==='id'||k==='href'||k==='value')e[k]=v;
  }
  if(e.id)map.set(e.id,e);
  if(tag==='button')buttons.push(e);
  if(tag==='a'&&attrs.includes('organCompare'))links.push(e);
  return e;
}
for(const [,tag,attr] of html.split('<script>')[0].matchAll(/<([\w]+)\b([^>]*)>/g))element(tag,attr);
const $=id=>{assert.ok(map.has(id),id);return map.get(id);};
Object.defineProperty($('stages'),'innerHTML',{set(v){
  for(const [,a] of v.matchAll(/<button ([^>]*)>/g))element('button',a);
}});
function select(q){
  if(q==='.organCompare')return links;
  const [,k,v]=q.match(/\[data-(\w+)(?:="(\d+)")?\]/);
  return buttons.filter(b=>b.dataset[k]!=null&&(!v||b.dataset[k]===v));
}
function size(w,h){
  width=w;height=h;
  for(const id of ['scene','anatomy','slice','plot']){
    $(id).clientWidth=id==='slice'?(width<500?145:310):width;
    $(id).clientHeight=['slice','plot'].includes(id)?125:height;
  }
}
const blobs=[];let nextId=0;
Object.assign(globalThis,{window:globalThis,document:{createElement:element,getElementById:$,querySelectorAll:select,querySelector:q=>select(q)[0]},
  addEventListener(){},Path2D,devicePixelRatio:1,ResizeObserver:class{observe(){}},
  requestAnimationFrame(fn){queue.push({id:++nextId,fn});return nextId;},cancelAnimationFrame(id){const i=queue.findIndex(q=>q.id===id);if(i>=0)queue.splice(i,1);}});
URL.createObjectURL=blob=>{blobs.push(blob);return 'blob:test';};
URL.revokeObjectURL=()=>{};
$('speed').value=12;
size(width,height);
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
assert.equal(scripts.length,13);
for(const [i,m] of scripts.entries())vm.runInThisContext(m[1],{filename:'offline-'+i+'.js'});
function refresh(t=0){const job=queue.shift();assert.ok(job);job.fn(t);}
function draw(name){
  const image=createCanvas(width,height),ctx=image.getContext('2d');
  ctx.fillStyle='#0b1c2b';ctx.fillRect(0,0,width,height);
  for(const key of ['scene','anatomy'])ctx.drawImage($(key),0,0);
  assert.ok($('scene').toBuffer('image/png').length>2500);
  if(process.env.CAPTURE){
    fs.writeFileSync(process.env.CAPTURE+'/'+name+'.png',image.toBuffer('image/png'));
    fs.writeFileSync(process.env.CAPTURE+'/'+name+'-slice.png',$('slice').toBuffer('image/png'));
  }
}
async function main(){
  refresh();assert.equal($('clock').textContent,'02:46:00');assert.ok($('waiting').hidden);
  assert.equal($('scene').dataset.renderer,'canvas');
  $('formation').click();assert.equal($('clock').textContent,'12:50:00');draw('midgut');
  assert.ok($('live').innerHTML.includes('577.3'));
  $('finish').click();assert.equal($('clock').textContent,'21:02:30');draw('emerged');
  $('inspect').click();assert.ok($('checks').open&&$('currentStats').innerHTML.includes('1262.5'));
  $('savePoints').click();$('dismiss').click();
  const rows=(await blobs[0].text()).trim().split('\n');
  assert.equal(rows.length,6079);assert.ok(rows[6078].includes('"6077"'));
  $('export').click();assert.ok((await blobs[1].text()).includes('conductance'));
  $('errors').click();$('saveReport').click();$('closeReport').click();
  assert.ok((await blobs[2].text()).includes('孵化完了'));
  $('seam').click();assert.equal($('clock').textContent,'04:00:00');draw('fold');
  $('play').click();refresh(1);refresh(201);$('play').click();queue.length=0;
  assert.ok(+$('time').value>240);
  for(const e of select('[data-step]')){
    e.click();const k=+e.dataset.step;
    if(!k){$('close').click();continue;}
    assert.equal(parseInt($('number').textContent),k+1);
    if(k===8)draw('dorsal');
  }
  size(368,246);$('formation').click();draw('small');
  select('[data-view]').find(e=>e.dataset.view==='cut').click();draw('cut');
  $('force').value=0;$('force').onchange();refresh();refresh();
  $('finish').click();assert.equal($('clock').textContent,'24:00:00');
  assert.ok($('phase').textContent.includes('未到達'));
  $('restore').click();refresh();refresh();$('finish').click();
  assert.equal($('clock').textContent,'21:02:30');
  assert.ok(links.every(a=>a.href.startsWith('https://tomtomyoung.github.io/AltSpice/embryo-morphometry/')));
  console.log('PASS offline scripts, 12 stages, two canvas sizes, partial playback, rollback, 3 CSV files, no hatch and restore');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
