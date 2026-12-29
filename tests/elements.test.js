// Run from the project root with node tests/elements.test.js
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
function loadLab(name){vm.runInThisContext(fs.readFileSync('elements/'+name+'.js','utf8'),{filename:name})}
for (const file of ['limits','core','draw'])loadLab(file);
function spec(name){return thread(opts.findIndex(x=>x[0]===name),false)}
const close=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' != '+b);
let count=0;
for(const [i,row] of opts.entries())for(const fine of row[3]?[true,false]:[false]){
 const r=thread(i,fine),t=threadLimits(r);
 if(!t){assert(r.name==='M6'&&fine);continue}
 assert(t.pairs.every(([a,b])=>a>0&&a<b));
 assert(t.gap[0]>=0&&t.gap[1]>t.gap[0]);
 assert(r.d>r.d2&&r.d2>r.D1&&r.D1>r.rootD);
 const svg=diagram(0,{...r,len:3*r.d,turns:2,advance:r.P*2});
 assert(!/NaN|Infinity|undefined/.test(svg),r.code);count++;
}
assert.equal(count,56);
assert.deepEqual(threadLimits(spec('M1')).classes,['6h','5H']);
assert.deepEqual(threadLimits(spec('M3')).gap,[20,195]);
assert.deepEqual(threadLimits(spec('M8')).gap,[28,306]);
assert.deepEqual(threadLimits(spec('S0.3')).pairs[1],[.228,.248]);
assert.deepEqual(threadLimits(spec('S0.3'),'3G5').pairs[2],[.254,.268]);
assert.equal(threadLimits(spec('S0.3'),'4H6'),null);
assert.deepEqual(threadLimits(spec('0.30 UNM')).pairs[1],[.234,.248]);
close(threadLimits(spec('#0')).pairs[0][0],.0563*25.4);
assert.equal(spec('M3').Sn,null);
assert.equal(spec('#0').Sp,null);
assert.equal(choices(1,false)[0][1].name,'M1.6');
assert.equal(choices(1,true)[0][1].name,'1/4');
const gr=gears(start[3],false);
assert.equal(rangeRows(3,gr,5).length,16);
assert.equal(gearLimits(gr,5)[0][0],6);
assert.equal(gearLimits(gr,7)[0][0],12);
assert.equal(gearLimits({...gr,b:3},5),null);
assert.equal(gearLimits(gr,12),null);
console.log(count+' tolerance cases and gear limits passed');
loadLab('fatigue');
const c0=[1000,100,100000,10];
close(basquin(c0,100,false).N,1000);
close(basquin(c0,Math.sqrt(1000),false).N,10000);
assert(basquin(c0,7,false).issue);
assert(basquin(c0,7,true).outside);
assert(basquin([1,100,2,100],2,true).issue);
const bolt=calc(1,start[1],1,false,false);
const a=demoLife(1);
let life=calculateLife(1,bolt,a);
assert(life.complete);
close(life.channels[0].records[0].min,10000/bolt.As);
close(life.channels[0].records[0].max,11000/bolt.As);
a.blocks=[[0,300,1]];a.mean=false;
close(calculateLife(1,bolt,a).channels[0].records[0].max,15000/bolt.As);
a.blocks=[[0,100,100],[0,10,200]];
a.curves=[c0];
const nut=calculateLife(2,{F:200},a).channels[0];
close(nut.D,.102);
// Nine complete spectra, then 82 cycles at the high level.
close(nut.first,2782);
a.blocks=[[10,10,100]];
assert.equal(calculateLife(2,{F:20},a).channels[0].D,0);
a.blocks=[[70,50,10]];
assert(calculateLife(2,{F:20},a).issue);
let gearsLife=calculateLife(3,gr,demoLife(3));
assert(gearsLife.complete);
assert.equal(gearsLife.channels.length,4);
close(gearsLife.channels[1].records[0].cycles,50000);
close(gearsLife.channels[2].records[1].S,gr.ph*Math.sqrt(.60));
assert.equal(calculateLife(3,{...gr,n:0},demoLife(3)).channels[0].hours,null);
assert(calculateLife(0,{F:0,As:3},{...demoLife(0),example:false}).issue);
console.log('S-N, load transfer, separation, Miner damage, within-block failure and gear cycles passed');
