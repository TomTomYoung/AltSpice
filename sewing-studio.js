// In-app high-resolution fitting room. The renderer and mesh buffers are lazy.
(function(root,T){
'use strict';
function open(autoplay=false){
 const dlg=document.createElement('dialog');dlg.id='dress-room';
 dlg.style.cssText='width:min(1320px,98vw);height:min(950px,97dvh);max-width:none;max-height:none;border:0;padding:0;background:#faf8f1;border-radius:12px;color:#203c3a';
 document.body.append(dlg);
 const host=document.createElement('div');dlg.append(host);host.style.height='100%';
 const ui=host.attachShadow({mode:'open'}),$=id=>ui.getElementById(id);
 ui.innerHTML=`<style>
 *{box-sizing:border-box}section{display:flex;flex-direction:column;height:100%;font:14px/1.65 system-ui,sans-serif}
 header,.row,footer{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
 header{background:#173832;color:#fff;padding:11px 18px}header span{color:#efe0b6;font:14px Georgia;letter-spacing:2px}header b{font-size:17px}
 button,select,input{font:inherit;cursor:pointer;accent-color:#246459;color:inherit;max-width:100%}
 select,button{border:1px solid #b7c8be;border-radius:5px;padding:6px 11px;background:#fffefa}
 button:hover{background:#f6e8ce}.green{background:#206052;color:white}.green:hover{background:#153f36}
 #exit{margin-left:auto;border:1px solid #89aaa1;background:#214b44}
 main{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) 360px}
 article{min-height:0;display:flex;flex-direction:column;background:radial-gradient(ellipse,#fffefa,#ebe6d8)}
 #view{flex:1;min-height:0;position:relative}canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab}
 .shadow{position:absolute;bottom:3.7%;left:27%;width:46%;height:4%;background:radial-gradient(ellipse,#291c1135,transparent 70%)}
 aside{padding:18px 21px;border-left:1px solid #d1cec3;overflow:auto}
 summary{cursor:pointer;color:#8e462e}a{color:#135e61} h2{font:700 24px/1.45 "Yu Mincho","Noto Serif CJK JP",serif;margin:4px 0 11px}
 p{margin:8px 0 13px}small,#stats{font-size:12px;color:#53625e}
 h3{font-size:14px;color:#8e462e;margin:15px 0 6px}
 label{display:block;margin:6px 0}footer{padding:8px 14px 15px;justify-content:center}#stats{padding-top:12px;border-top:1px solid #ded8ce;margin-top:16px}
 .row{margin:7px 0}.row select{flex:1;min-width:0} #error{color:#842117}#view span{position:absolute;left:16px;top:14px;color:#66442d}
 @media(max-width:780px){main{display:block;overflow:auto}article{height:62dvh;min-height:425px}aside{overflow:visible;border:0;padding:12px}header span{display:none}header b{font-size:15px}footer button{padding:4px 7px}footer{gap:4px}}
 </style>
 <section><header><span>ALTSPICE</span><b>洋裁　立体試着室</b><button id="exit">閉じる</button></header>
 <main><article><div id="view"><div class="shadow" id="shadow"></div><canvas></canvas><span id="caption"></span></div>
 <footer><button class="green" id="walk">歩く</button><button id="front">正面</button><button id="side">側面</button><button id="back">背面</button><button id="face">顔</button><button id="hand">手</button><button id="all">全身</button></footer></article>
 <aside><div id="options"></div><small id="date">LH01-F　／　高精細モデル</small><h2 id="title">スポーツインナー</h2>
 <p id="story">顔、指先、筋肉の形を近くで確認できます。肘と膝を分けて曲げ、接地中の足裏を床の高さに保ちます。</p>
 <div id="cloth"></div>
 <h3>動きと表示</h3><div class="row"><label>歩く速さ　<select id="speed"><option value=".5">0.5 倍</option><option value="1" selected>標準</option><option value="1.25">1.25 倍</option></select></label>
 <button id="rest">基本姿勢</button></div>
 <label>拡大　<input aria-label="拡大率" type="range" id="zoom" min=".7" max="9" step=".05" value="1"></label>
 <small>ドラッグで回転。ホイールで拡大。歩行はその場で足を運びます。</small>
 <div id="stats"></div><div id="error" role="alert"></div></aside></main></section>`;
 const canvas=ui.querySelector('canvas'),view=$('view');$('exit').onclick=()=>dlg.close();
 dlg.onkeydown=e=>e.stopPropagation();dlg.showModal();
 let renderer;
 try{renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true})}
 catch(e){$('error').textContent='3D 表示には WebGL 2 を有効にしてください。';dlg.onclose=()=>dlg.remove();return}
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,10,12000),form=SewForm.create();
 scene.add(form.group,new T.HemisphereLight(0xfff9ee,0xe5c9ba,1.52));
 function light(c,I,x,y,z){const l=new T.DirectionalLight(c,I);l.position.set(x,y,z);scene.add(l)}
 light(0xfff2dc,2.1,-5,6,5);light(0xdaecff,.73,4,2,3);light(0xffecd6,1.9,2,2,-4);
 let mode='all',az=-.29,el=.045,phase=0,amount=0,playing=false,last=0,raf=0,look=0,steps=0;
 let outfit,wire;
 function stats(){const n=form.meta;$('stats').textContent='人形　'+n.vertices.toLocaleString()+' 頂点　／　'+n.triangles.toLocaleString()+' 三角形'}
 function draw(now){
   raf=0;if(!dlg.open)return;
   let dt=last?Math.min(.066,(now-last)/1000):0;last=now;
   if(playing){amount=Math.min(1,amount+dt*3);const next=phase+dt*Number($('speed').value)/1.2;
     phase=next%1;
     if(next>=1&&$('tour').checked&&++steps>=3){
        if(look===18){$('tour').checked=false;play(false)}
        else{wardrobe(look+1);dt=0}
     }
   }
   let pose=SewForm.pose(phase,amount,look);form.apply(pose);
   outfit?.update(pose,dt,playing);
   if(wire){
      wire.visible=$('wire').checked&&$('dynamics').checked;
      if(wire.visible)wire.geometry.attributes.position.needsUpdate=true
   }
   if(outfit){
     const c=outfit.sim.drape.contacts.counts;
     $('hits').textContent='直近の補正　人体 '+c.body+'　布間 '+c.layers+'　自己 '+c.self
   }
   const x=mode==='hand'?new T.Vector3(544,830,-5).applyMatrix4(pose.LFore):mode==='face'?new T.Vector3(0,1550,0).applyMatrix4(pose.head):new T.Vector3(0,830,0);
   const W=view.clientWidth,H=view.clientHeight;if(!W||!H)return;
   const mag=Number($('zoom').value),half=Math.max(930,742*H/W)/mag;
   Object.assign(camera,{left:-half*W/H,right:half*W/H,top:half,bottom:-half});
   camera.position.set(4000*Math.sin(az)*Math.cos(el),4000*Math.sin(el),4000*Math.cos(az)*Math.cos(el)).add(x);
   camera.lookAt(x);camera.updateProjectionMatrix();
   $('shadow').hidden=mag!==1;
   renderer.render(scene,camera);if(playing)request()
 }
 function request(){if(!raf&&dlg.open)raf=requestAnimationFrame(draw)}
 function resize(){
   renderer.setPixelRatio(Math.min(1.6,window.devicePixelRatio));renderer.setSize(Math.max(1,view.clientWidth),Math.max(1,view.clientHeight),false);request()
 }
 function zoom(target,angle,scale){mode=target;az=angle;el=0;$('zoom').value=scale;request()}
 for(let [id,angle] of [['front',0],['side',1.571],['back',3.142],['all',-.29]])$(id).onclick=()=>zoom('all',angle,1);
 $('face').onclick=()=>zoom('face',-.22,5.35);$('hand').onclick=()=>zoom('hand',1.13,5.8);
 $('zoom').oninput=request;
 function play(on){playing=on;last=0;$('walk').textContent=on?'一時停止':amount?'再開':'歩く';request()}
 $('walk').onclick=()=>play(!playing);
 $('rest').onclick=()=>{steps=phase=amount=0;play(false);outfit?.reset()};
 let pointer;
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointer=e};
 canvas.onpointermove=e=>{if(pointer&&pointer.pointerId===e.pointerId){az-=(e.clientX-pointer.clientX)*.01;el=Math.max(-1.4,Math.min(1.4,el+(e.clientY-pointer.clientY)*.009));pointer=e;request()}};
 canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=()=>pointer=null;
 canvas.onwheel=e=>{e.preventDefault();$('zoom').value=$('zoom').value*Math.exp(-e.deltaY*.001);request()};
 const W=SewWardrobe;
 $('options').innerHTML=`<div class="row"><button id="prev" aria-label="前の服">‹</button><select id="garment" aria-label="服飾の歴史"><option value="0">スポーツインナーのみ</option></select><button id="next" aria-label="次の服">›</button></div>
 <div class="row"><label><input type="checkbox" id="tour"> 年代順に歩く</label>
 <button id="rewind">01 から再生</button></div>
 <label><input type="checkbox" id="fine" checked> 衣服の高精細表示</label><small>スポーツインナーは常時着用</small><div id="solver"></div>`;
 for(let e of W.catalog)$('garment').add(new Option(String(e.id).padStart(2,'0')+'　'+e.title,e.id));
 $('solver').innerHTML=`<div class="row"><label><input type="checkbox" id="dynamics" checked> 布の物理演算</label><label>風　<select id="wind"><option value="0">無風</option><option value="-2">左へ</option><option value="2">右へ</option></select></label></div><div class="row"><label><input type="checkbox" checked id="body">人体</label><label><input type="checkbox" checked id="layers">布同士</label><label><input type="checkbox" checked id="self">自己衝突</label></div><label><input type="checkbox" id="wire"> 計算用メッシュを重ねる</label><small id="mesh"></small><br><small id="hits"></small>`;
 function configure(){
   const d=outfit?.sim.drape;
   $('solver').hidden=!d;
   if(!d)return;
   for(let k of ['body','layers','self']){
     $(k).disabled=!$('dynamics').checked;d.contacts.flags[k]=$(k).checked
   }
   $('wire').disabled=!$('dynamics').checked;
   d.configure({active:$('dynamics').checked,wind:+$('wind').value});
   $('mesh').textContent='計算 '+d.count.toLocaleString()+' 点　→　描画 '+outfit.ps.reduce((s,p)=>s+p.xyz.length,0).toLocaleString()+' 頂点';
   request()
 }
 $('solver').onchange=configure;
 function removeWire(){
   if(wire){scene.remove(wire);wire.geometry.dispose();wire.material.dispose();wire=null}
 }
 function wardrobe(n){
   removeWire();steps=0;
   outfit?.dispose();outfit=null;look=n;$('garment').value=n;$('cloth').innerHTML='';$('error').textContent='';
   let e=W.catalog[n-1];$('date').textContent=e?e.date+'　／　'+e.area:'LH01-F　／　高精細モデル';
   $('title').textContent=e?e.title:'スポーツインナー';$('story').textContent=e?e.focus:'トップとショートレギンスは人形と一体です。顔や手を拡大して確認できます。';
   if(e){
     outfit=W.display(n,$('fine').checked,scene);
     const d=outfit.sim.drape,geo=new T.BufferGeometry();
     geo.setAttribute('position',new T.BufferAttribute(d.x,3));geo.setIndex(new T.BufferAttribute(d.faces,1));
     wire=new T.Mesh(geo,new T.MeshBasicMaterial({wireframe:true,color:0x107c73,depthTest:false,transparent:true,opacity:.43}));
     wire.renderOrder=5;wire.frustumCulled=false;scene.add(wire);
     $('cloth').innerHTML=`<details id="pattern"><summary>型紙・展開図　${outfit.ps.length}点</summary>
     <div style="margin:6px 0;background:#efeadd" id="plan">${outfit.figure()}</div>
     <div class="row"><select id="piece" aria-label="布を選んで表示"><option value="-1">全部品を表示</option></select></div>
     <div class="row"><button id="draft">製図で開く</button><button data-save="svg">SVG</button><button data-save="dxf">DXF</button></div>
     <small>復元模式図・mm・縫い代なし。朱線は首の開き、破線は折り位置の目安です。</small>
     <p>${e.how}</p><p>${e.body}</p><small>${e.limit}</small>
     <p>${e.refs.map(r=>'<a href="'+r.url+'" target="_blank" rel="noreferrer">'+r.label+'</a>').join('<br>')}</p></details>
     <div class="row"><button data-save="glb">現在の全身を GLB 保存</button></div>`;
     const svg=$('plan').querySelector('svg');svg.style.cssText='width:100%;height:185px;cursor:pointer';
     outfit.ps.forEach((p,i)=>$('piece').add(new Option((i+1)+'　'+p.name,i)));
     $('piece').onchange=()=>{outfit.select(+$('piece').value);request()};
     svg.onclick=ev=>{let hit=ev.target.closest('[data-i]');if(hit){$('piece').value=hit.dataset.i;$('piece').onchange()}};
     $('draft').onclick=()=>{
        document.getElementById('cad-mode').click();
        if(AltDraft.open(W.cad(outfit.ps),'服飾史の展開図を反映しました。取り消し可能です。')){
         dlg.close();document.getElementById('sew')?.close()
        }
     };
     ui.querySelectorAll('[data-save]').forEach(btn=>btn.onclick=()=>{
       const fmt=btn.dataset.save,a=document.createElement('a');
       if(fmt==='glb')play(false);
       const binary=outfit.exportFile(fmt,form);
       a.download='HD-'+String(n).padStart(2,'0')+'.'+fmt;
       a.href=URL.createObjectURL(new Blob([binary],{type:fmt==='glb'?'model/gltf-binary':fmt==='svg'?'image/svg+xml':'application/dxf'}));a.click();
       setTimeout(()=>URL.revokeObjectURL(a.href),30000)
     })
   }
   $('caption').textContent=e?String(n).padStart(2,'0')+'　'+e.title:'';
   stats();if(outfit)$('stats').textContent+='　衣服　'+outfit.tris.toLocaleString()+' 三角形';
   configure();last=0;request()
 }
 $('garment').onchange=()=>wardrobe(+$('garment').value);
 $('prev').onclick=()=>wardrobe(look<=1?18:look-1);
 $('next').onclick=()=>wardrobe(look%18+1);
 $('fine').onchange=()=>wardrobe(look);
 $('rewind').onclick=()=>{zoom('all',-.36,1);phase=amount=0;$('tour').checked=true;wardrobe(1);play(true)};
 $('tour').onchange=()=>{steps=0;if($('tour').checked)play(true)};
 if(autoplay)$('rewind').click();else wardrobe(10);

 const observer=new ResizeObserver(resize);observer.observe(view);resize();
 dlg.onclose=()=>{cancelAnimationFrame(raf);observer.disconnect();removeWire();outfit?.dispose();form.dispose();renderer.dispose();renderer.forceContextLoss();dlg.remove()};
 return {ui,form,scene}
}
root.SewStudio={open};
document.addEventListener('DOMContentLoaded',()=>{
 document.getElementById('sew-studio').onclick=()=>open();
 function route(){
   if(document.getElementById('dress-room'))return;
   if(location.hash==='#couture'||location.hash==='#dress-walk'||(!location.hash&&document.body.dataset.start==='couture'))open(location.hash==='#dress-walk'||document.body.dataset.start==='couture')
 }
 window.addEventListener('hashchange',route);route()
});
})(globalThis,THREE);
