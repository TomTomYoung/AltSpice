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
