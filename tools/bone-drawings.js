'use strict';
// Run from a new output directory. The same CAD entities drive the browser and the exported booklet.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
global.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-export','solid-drawing','solid-sections',
  'skull-vault','skull-base','skull-face','solid-skull',
  'solid-fields','solid-ends','solid-teeth','anatomy-bite','solid-muscle','anatomy-detail','anatomy-bones','anatomy','anatomy-ends'])require('../'+f);
const S=AltSolid,C=AltCAD,A=S.anatomy;
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
// Minimal XML output for the CAD renderer, without a browser or network dependencies.
global.document={createElementNS(ns,tag){
  const props=[],kids=[];
  return {
    textContent:'',
    setAttribute(k,v){props.push(' '+k+'="'+esc(v)+'"')},
    append(...items){kids.push(...items)},
    toString(){return '<'+tag+(tag==='svg'?' xmlns="'+ns+'"':'')+props.join('')+'>'+
      esc(this.textContent)+kids.join('')+'</'+tag+'>'}
  };
}};
const project=A.defaults(),model=A.build(project);
const ends=process.argv.includes('--ends');
const muscles=process.argv.includes('--muscles');
const teeth=process.argv.includes('--teeth');
const skull=process.argv.includes('--skull');
if(skull)require('../skull-drawing');
const bones=model.rows.filter(r=>r.p.kind===(teeth?'tooth':muscles?'muscle':'bone')&&(!skull||A.skullBone(r.p)));
const records=[],report=[];
const save=(file,content)=>fs.writeFileSync(file,content,{flag:'wx'});
fs.mkdirSync('CAD');fs.mkdirSync('SVG');
if(ends)for(const r of model.rows.filter(r=>r.ends)){
  r.ends.forEach(({w,h,foot},i)=>{
    const {p}=r,site=p.ends[i],E=S.ends;
    const file=String(records.length+1).padStart(3,'0')+'-'+p.id+'-E'+(i+1);
    const sheet=E.sheet(model,r,i),data=JSON.stringify(sheet);
    assert.deepEqual(E.read(JSON.parse(data),p,i),E.values(p,i));
    const svg=String(C.sheetSVG(sheet,sheet.items));
    assert(svg.includes('形状パラメータ')&&!/NaN|Infinity/.test(svg));
    save('CAD/'+file+'.cad.json',data);save('SVG/'+file+'.svg',svg);
    records.push({id:p.id,site:i,name:p.name+'・'+site.name,region:(foot?'筋':'骨')+' / '+p.region,
      file,parameters:E.specs(p,i).length,design:E.values(p,i),area:foot?.area,
      landmarks:[foot?p.attachments[i]:E.profiles[site.type],(foot?'付着面':'編集域')+'  '+(2*w).toFixed(2)+' × '+(2*h).toFixed(2)+' mm',
        ...(foot?[foot.area.toFixed(2)+' mm²']:[])]});
  });
}
else for(const [i,r] of bones.entries()){
  const {p}=r,name=String(i+1).padStart(3,'0')+'-'+p.id;
  try{
    const [row]=model.exportRows([r]);
    row.g.computeBoundingBox();
    const sheet=S.drawing([row]);
    row.g.dispose();
    const data=JSON.stringify(sheet);
    if(teeth){
      assert.deepEqual(A.readToothSheet(JSON.parse(data),p),{});
    }else if(muscles){
      const {anchors,muscle}=A.readMuscleSheet(JSON.parse(data),p);
      for(const [k] of p.muscleSpecs.slice(4))assert.equal(muscle[k],p.muscle.params[k]);
      for(const [i,a] of anchors.entries()){
        const q=p.path.at(-i);
        assert.ok(a.on===q.on&&Math.abs(a.t-q.t)<1e-7&&a.angle===q.angle);
      }
      assert.equal(sheet.items.filter(e=>e.k==='poly'&&e.layer===2).length,muscle.count*2);
    }else assert.deepEqual(A.readBoneSheet(JSON.parse(data),p),{});
    assert.equal(sheet.items.filter(e=>e.k==='dim').length,3);
    assert(!sheet.items.some(e=>e.text?.includes('断面はありません')));
    const svg=String(C.sheetSVG(sheet,sheet.items));
    assert(svg.includes('形状設定')&&!/NaN|Infinity/.test(svg));
    save('CAD/'+name+'.cad.json',data);save('SVG/'+name+'.svg',svg);
    let local;
    if(skull){
      const section=S.skull.sheet(model,r),json=JSON.stringify(section),image=String(C.sheetSVG(section,section.items));
      local=section.skullSheet;
      assert.deepEqual(A.readBoneSheet(JSON.parse(json),p),{});
      assert(local.sections[0].length>0&&!/NaN|Infinity|交差しません/.test(image));
      save('CAD/'+name+'-sections.cad.json',json);save('SVG/'+name+'-sections.svg',image);
    }
    records.push({id:p.id,name:p.name,region:p.region,file:name,local,
      parameters:(p.shapeSpecs||p.muscleSpecs||p.toothSpecs).length,landmarks:r.landmarks?.map(m=>m.name)||[],
      holes:p.sculpt?.field.holes,attachments:p.attachments,mode:p.muscle?.name,design:p.muscle?.params||p.tooth?.params});
    if((i+1)%20===0)console.log(i+1,p.name);
  }catch(e){report.push(name);console.error(name,e.message)}
}
assert.deepEqual(report,[]);
assert.equal(records.length,skull?22:ends?813:teeth?32:muscles?104:206);
const type=skull?'頭蓋骨':ends?'端部':teeth?'歯':muscles?'筋':'骨';
save('Anatomy.json',JSON.stringify(project,null,2));
save('catalog.json',JSON.stringify(records,null,2));
const links=records.map(q=>'<button data-file="'+q.file+'"><small>'+q.file.slice(0,3)+'</small> '+esc(q.name)+
  '<span>'+q.parameters+'</span></button>').join('');
save('index.html',`<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AltSpice　${type}部品図集</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#193347;background:#eaf0f3;font:14px/1.5 system-ui,sans-serif}
header,.bar{display:flex;align-items:center;gap:16px;flex-wrap:wrap}header{background:#112438;color:white;padding:14px 20px;font-weight:700;font-size:18px}header b{color:#96e7d2}
main{display:grid;grid-template-columns:250px 1fr;height:calc(100dvh - 55px)}
aside{background:white;padding:16px;min-height:0;display:flex;flex-direction:column}nav{overflow:auto;min-height:0}aside input,aside select{flex:none;min-height:40px;line-height:normal;padding:5px 8px}
button,input,select{width:100%;font:14px sans-serif;color:inherit;padding:8px;border:0;border-radius:5px;background:white;text-align:left}
input,select{border:1px solid #ccd7df;margin-bottom:8px}button{cursor:pointer}button:hover,button.on{color:#00655a;background:#def6ee}
button span{float:right}small,span,footer{color:#536d7f}section{overflow:auto;padding:16px;min-width:0}.bar{margin-bottom:12px;gap:10px}
strong{font-size:17px;margin-right:auto}a{color:white;padding:6px 10px;border-radius:6px;background:#057569;text-decoration:none}
img{display:block;width:100%;background:white;box-shadow:0 2px 10px #21465814}footer{font-size:13px;padding-top:12px}footer a{display:inline-block}
@media(max-width:720px){main{display:block}aside{height:205px}header{font-size:15px}section{padding:10px}}
</style>
<header><b>AltSpice</b>${type}部品図集　${records.length} 点</header>
<main><aside><input type="search" id="find" placeholder="${type}名・図番で検索" aria-label="${type}名・図番で検索">
<select id="area" aria-label="部位"><option value="">全部位</option></select>
<nav>${links}</nav></aside>
<section><div class="bar"><strong></strong>${skull?'<select id="sheet" aria-label="図面の種類" style="width:auto;margin:0"><option value="-sections">局所断面図</option><option value="">部品図</option></select>':''}<a id="svg"  target="_blank">SVG を拡大</a><a id="cad" download>CAD JSON</a></div>
<img alt="選択中の${type}部品図"><p id="info"></p>
<footer>${skull?'<a href="AltSpice-Anatomy.html#skull">立体を見る</a>　<a href="skull-comparison.html">実物CTとの比較</a><p>BodyParts3D © The Database Center for Life Science　/　断面再構成・寸法補正　/　<a href="https://creativecommons.org/licenses/by-sa/2.1/jp/">CC BY-SA 2.1 Japan</a></p>':''}右端の数は${type}ごとの形状設定数です。A3 横・寸法単位 mm。図面は標準姿勢の作図用模式形状です。医療用の測定値ではありません。<br>
CAD JSON を AltSpice「製図」で開いて設定値の文字を変更し、保存します。「人体設計 → ${ends?'端部':teeth?'歯列':skull?'骨形状':type+'形状'}」で同じ${type}を選び「図面から反映」で読み込めます。<br>
全身寸法、姿勢、断面の原図は別設定です。初期の全身設計は <a style="background:none;color:#06685d;padding:0" download href="Anatomy.json">Anatomy.json</a> に収録しました。</footer></section></main>
<script>
const rows=${JSON.stringify(records)},buttons=Array.from(document.querySelectorAll('button')),q=s=>document.querySelector(s);
for(const group of new Set(rows.map(r=>r.region)))q('#area').add(new Option(group,group));
function filter(){
  const key=q('#find').value.trim().toLowerCase().replaceAll(' ','');
  const group=q('#area').value;
  buttons.forEach((b,i)=>{const r=rows[i];b.hidden=!!(group&&group!==r.region)||!(r.name+r.file).toLowerCase().replaceAll(' ','').includes(key)});
}
q('#find').oninput=q('#area').onchange=filter;
buttons.forEach((b,i)=>b.onclick=()=>{
  const r=rows[i];
  buttons.forEach(btn=>btn.classList.toggle('on',btn===b));
  q('strong').textContent=r.name+'　／　'+r.parameters+' 項目';
  const file=r.file+(q('#sheet')?.value||'');
  q('img').src=q('#svg').href='SVG/'+file+'.svg';
  q('#cad').href='CAD/'+file+'.cad.json';
  q('#info').textContent=r.mode?r.mode+'配列　／　起始　'+r.attachments[0]+'　→　停止　'+r.attachments[1]+'　／　'+r.design.count+' 束':r.landmarks.join('　·　');
});
if(q('#sheet'))q('#sheet').onchange=()=>q('button.on').click();
buttons[0].click();
</script></html>`);
console.log('Verified CAD and SVG sheets',records.length);
