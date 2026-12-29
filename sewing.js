// Sewing patterns. Points and every allowance are in model millimetres.
(function (root, C) {
  'use strict';
  const {add, sub, mul, unit, dist, cross, left, check, mix} = C;
  const same = (a,b) => dist(a,b) < 1e-5;
  const last = a => a[a.length-1];
  const len = p => p.slice(1).reduce((s,b,i)=>s+dist(p[i],b),0);
  function flatten(e) {
    if (e.k === 'bezier') {
      const out = [e.p[0]];
      function split(a,b,c,d,n) {
        const chord = sub(d,a), t = unit(chord);
        const flat = x => dist(x, add(a, mul(t, Math.max(0, Math.min(C.norm(chord),C.dot(t,sub(x,a))))))) < .04;
        if (flat(b) && flat(c)) { out.push(d); return; }
        check(n < 14,'曲線が大きすぎます。');
        const ab=mix(a,b), bc=mix(b,c), cd=mix(c,d), u=mix(ab,bc), v=mix(bc,cd), m=mix(u,v);
        split(a,ab,u,m,n+1);
        split(m,v,cd,d,n+1);
      }
      split(...e.p,0);
      return out;
    }
    if (C.round(e)) {
      const {r,w}=C.circle(e);
      const n=Math.ceil(Math.abs(w)/(2*Math.acos(Math.max(-1,1-.04/r))));
      check(n<=2000,'円弧が大きすぎます。');
      return C.sample(e,Math.max(12,n));
    }
    check(['line','box','poly'].includes(e.k),'直線・円・円弧・ベジェ・折れ線・長方形を選択してください。');
    const p=C.sample(e).slice();
    if (e.closed || e.k==='box') p.push(p[0]);
    return p;
  }
  // Join unordered CAD entities without assuming the user's drawing direction.
  function chain(items) {
    check(items.length,'製図で縫い線を選択してから開いてください。');
    const paths=items.map(flatten), p=paths.shift();
    while(paths.length) {
      let joined=false;
      for(const reverse of [false,true]) {
        if(reverse) p.reverse();
        const i=paths.findIndex(q=>same(last(p),q[0])||same(last(p),last(q)));
        if(i>=0){
          const q=paths.splice(i,1)[0];
          if(!same(last(p),q[0])) q.reverse();
          p.push(...q.slice(1));
          if(reverse) p.reverse();
          joined=true;
          break;
        }
      }
      check(joined,'端点がつながった輪郭を1つ選んでください。');
    }
    const points=p.filter((v,i)=>!i||!same(v,p[i-1]));
    const closed=same(points[0],last(points));
    if(closed) points.pop();
    return {points,closed};
  }
  function simple(p,closed) {
    const n=p.length, m=closed?n:n-1;
    check(n<3000 && m>=(closed?3:1),'輪郭の点数を確認してください（上限2999点）。');
    for(let i=0;i<m;i++){
      const a=p[i],b=p[(i+1)%n],v=sub(b,a);
      check(!same(a,b),'重なる点があります。幅を調整してください。');
      for(let j=i+2;j<m;j++){
        if(closed && !i && j===m-1) continue;
        const c=p[j],d=p[(j+1)%n];
        if(Math.max(a[0],b[0])<Math.min(c[0],d[0])||Math.min(a[0],b[0])>Math.max(c[0],d[0])||
           Math.max(a[1],b[1])<Math.min(c[1],d[1])||Math.min(a[1],b[1])>Math.max(c[1],d[1])) continue;
        const w=sub(d,c);
        check(cross(v,sub(c,a))*cross(v,sub(d,a))>0 || cross(w,sub(a,c))*cross(w,sub(b,c))>0,
          '線が交差します。輪郭または縫い代を調整してください。');
      }
    }
  }
  function offset(p,closed,widths,flip=false) {
    simple(p,closed);
    const n=p.length, count=closed?n:n-1;
    const area=p.reduce((sum,v,i)=>sum+cross(v,p[(i+1)%n]),0);
    const sign=(closed&&area>0?-1:1)*(flip?-1:1);
    const edges=p.slice(0,count).map((a,i)=>{
      const b=p[(i+1)%n], t=unit(sub(b,a)), w=widths[i];
      check(w>=0 && w<=100,'縫い代は0〜100 mmです。');
      const shift=mul(left(t),w*sign);
      return {a:add(a,shift),b:add(b,shift),t,w};
    });
    const out=[];
    for(let i=0;i<n;i++){
      const u=edges[(i+count-1)%count],v=edges[i];
      if(!closed && !i) {out.push(v.a);continue;}
      if(!v) {out.push(u.b);continue;}
      const det=cross(u.t,v.t);
      check(C.dot(u.t,v.t)>-.9999,'折り返しが鋭すぎます。');
      const join=Math.abs(det)<1e-8?null:add(u.b,mul(u.t,cross(sub(v.a,u.b),v.t)/det));
      if(join && dist(p[i],join)<=4*Math.max(.01,u.w,v.w)) out.push(join);
      else {out.push(u.b);if(!same(u.b,v.a)) out.push(v.a);}
    }
    simple(out,closed);
    // A folded-back edge signals collapse at a tight inside radius.
    if(out.length===n) for(let i=0;i<count;i++)
      check(C.dot(sub(out[(i+1)%n],out[i]),edges[i].t)>0,'曲線の内側で縫い代が折り返します。幅を小さくしてください。');
    return out;
  }
  const defaults={allow:10,hem:30,flip:false,fold:true,dart:18,dartAt:45,depth:115,notch:35,grain:true,
    waist:700,hip:920,rise:180,length:560,easeW:20,easeH:48,flare:78,
    size:0,stepW:40,stepH:40,stepL:10,compare:false};
  const sizes=['XS','S','M','L','XL'];
  function grade(s,i=s.size) {
    check(Number.isInteger(i)&&Math.abs(i)<=2,'サイズを選択してください。');
    const m={...s,size:i,waist:s.waist+i*s.stepW,hip:s.hip+i*s.stepH,length:s.length+i*s.stepL};
    check(m.waist>=300&&m.hip>=350&&m.length>=140&&m.waist<=2000&&m.hip<=2400&&m.length<=1500,
      sizes[i+2]+' の採寸値が範囲外です。サイズ間隔を調整してください。');
    return m;
  }
  function panel(s) {
    const a=(s.waist+s.easeW)/4+s.dart,b=(s.hip+s.easeH)/4,h=s.rise,L=s.length;
    check(a>=70&&b>=80&&h>=45&&L>h+40&&L<=1500,'丈は腰丈より40 mmを超えて長くし、胴囲・腰囲も確認してください。');
    check(Math.abs(b-a)<h*.95,'腰丈に対して脇の傾斜が急です。ダーツ幅や採寸値を確認してください。');
    const side=flatten({k:'bezier',p:[[a,0],[a+(b-a)*.55,h*.32],[b,h*.69],[b,h]]});
    const lower=flatten({k:'bezier',p:[[b,h],[b,h+(L-h)*.16],[b+s.flare*.62,h+(L-h)*.67],[b+s.flare,L]]});
    return {points:[[0,0],...side,...lower.slice(1),[0,L]],closed:true};
  }
  function annotate(s,p,cut,items){
    const line=(p,layer=2)=>items.push({k:'poly',p,layer,width:.42});
    const label=(x,y,text,size=9)=>items.push({k:'text',p:[[x,y]],text,layer:2,size,anchor:'middle'});
    const waist=p[1][0],h=last(p)[1],x=waist*s.dartAt/100,d=s.dart/2;
    if(s.dart>0){
      check(x>d+3 && x+d<waist-3 && s.depth<h*.6,'ダーツの位置・長さを調整してください。');
      line([[x-d,0],[x,s.depth],[x+d,0]]);
      line([[x,-s.allow],[x,s.depth]],3);
      for(const a of [x-d,x+d]) line([[a,-s.allow],[a,-s.allow+5]]);
      label(x,s.depth+14,'ダーツ '+s.dart);
    }
    // The matching mark is measured along the side seam, not in screen Y.
    const side=p.slice(1,-1);
    let left=len(side)*s.notch/100;
    for(let i=1;i<side.length;i++){
      const a=side[i-1],b=side[i],m=dist(a,b);
      if(left<=m){
        const at=mix(a,b,left/m), normal=mul(C.left(unit(sub(b,a))),-1);
        const tips=cut.map((c,j)=>{
          const v=sub(cut[(j+1)%cut.length],c),den=cross(normal,v);
          if(Math.abs(den)<1e-8) return Infinity;
          const t=cross(sub(c,at),v)/den,u=cross(sub(c,at),normal)/den;
          return u>=-1e-6&&u<=1.000001&&t>=-1e-6?t:Infinity;
        });
        const reach=Math.min(...tips);
        check(Number.isFinite(reach),'合印の位置を変更してください。');
        line([add(at,mul(normal,reach)),add(at,mul(normal,Math.max(-4,reach-6)))]);
        label(at[0]-22,at[1]+3,'合印');
        break;
      }
      left-=m;
    }
    if(s.grain){
      const a=waist*.69,t=h*.5,b=h*.83;
      line([[a,t],[a,b]]);
      for(const [y,dir] of [[t,1],[b,-1]]) line([[a-5,y+dir*10],[a,y],[a+5,y+dir*10]]);
      label(a+20,(t+b)/2,'地の目');
    }
    if(s.fold) for(const y of [h*.23,h*.81]) line([[0,y-5],[10,y-5],[10,y+5],[0,y+5]]);
    label(28,h*.5,s.fold?'わ裁ち':'中心縫い');
    label(waist*.47,h*.90,s.fold?'前・後　各1枚':'前・後　各左右1組',Math.min(11,waist/13));
    label(waist*.47,h*.96,sizes[s.size+2]+'　丈 '+s.length+' mm',Math.min(8,h*.035));
  }
  function pattern(s,custom) {
    const {points:p,closed}=custom||panel(s);
    const widths=p.slice(0,closed?p.length:p.length-1).map(()=>s.allow);
    if(!custom){ widths[p.length-2]=s.hem; widths[p.length-1]=s.fold?0:s.allow; }
    const cut=offset(p,closed,widths,custom&&s.flip);
    const items=[{k:'poly',p:cut,closed,layer:0,width:.5},{k:'poly',p,closed,layer:1,width:.36}];
    if(!custom) annotate(s,p,cut,items);
    return {items,p,cut,closed,length:len(closed?[...p,p[0]]:p)};
  }
  const layers=()=>[C.baseLayer('裁断線','#173a59'),C.baseLayer('縫い線','#00796e','dash'),
    C.baseLayer('洋裁記号','#a23e22'),C.baseLayer('ダーツ中心','#aa5736','center')];
  function documentFor(items,source) {
    const d=source?C.clone(source):C.empty();
    const start=source?d.layers.length:0;
    d.layers=source?[...d.layers,...layers()]:layers();
    if(!source){d.paper='A1';d.portrait=true;d.scale=1;}
    const [x,y,x1,y1]=C.bounds(items);
    if(!source) d.scale=Math.max(1,Math.ceil(Math.max((x1-x+40)/594,(y1-y+40)/841)*100)/100);
    for(const e of items) {
      if(source&&e.layer===1) continue;
      C.insert(d,{...e,layer:start+e.layer,p:e.p.map(q=>source?q:add(q,[20-x,20-y]))});
    }
    return C.valid(d);
  }
  // 186 x 252 printable pattern window with 10 mm shared between neighbours.
  function tiles(items){
    const [x,y,X,Y]=C.bounds(items),w=186,h=252,dx=w-10,dy=h-10;
    const cols=Math.max(1,Math.ceil((X-x+8-10)/dx)),rows=Math.max(1,Math.ceil((Y-y+8-10)/dy));
    check(cols*rows<=100,'100枚を超えます。輪郭を小分けにしてください。');
    return Array.from({length:cols*rows},(_,i)=>{
      const col=i%cols,row=Math.floor(i/cols);
      return {col,row,cols,rows,w,h,x:x-4+col*dx,y:y-4+row*dy};
    });
  }
  const api={tiles,grade,sizes,flatten,chain,offset,defaults,pattern,panel,documentFor,layers,len};
  root.AltSew=api;
  if(typeof module!=='undefined') module.exports=api;
})(globalThis,globalThis.AltCAD);
