// Teaching models in sheet coordinates (x right, y down). z points at the reader.
// Share the cutaway contours between the plate, CAD and solid design.
(function (root) {
  'use strict';
  const names = ['木のピン錠', 'ローマの滑り鍵', '海老錠', '鑰と閂', 'ウォード錠', 'バロンの錠'];
  const palette = {
    timber:['木材','#ac6538'], oak:['木材','#e2a955'], iron:['鋼','#819aa9'],
    brass:['真鍮','#dca451'], teal:['鋼','#38a99c'], key:['真鍮','#f7c35e'],
    back:['鋼','#3f5967'], pin:['鋼','#5acbbb'], fault:['鋼','#ef7958']
  };
  const clamp = x => Math.min(1, Math.max(0,x));
  const cut = (t,lo,hi) => {
    const u=clamp((t-lo)/(hi-lo));
    return u*u*(3-2*u);
  };
  const circle = (x,y,r) => Array.from({length:32},(_,i) =>
    [x+r*Math.cos(i*Math.PI/16), y+r*Math.sin(i*Math.PI/16)]);
  const box = (x,y,w,h) => [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
  function plate(n,t,bad=false) {
    if (!names[n-1] || !Number.isFinite(t)) throw Error('章と時刻を確認してください。');
    t=clamp(t);
    const parts=[], labels=[], arrows=[];
    const put=(name,kind,points,z=0,depth=26,material)=>parts.push({name,kind,points,z,depth,material});
    const block=(name,kind,x,y,w,h,...args)=>put(name,kind,box(x,y,w,h),...args);
    const pin=(name,kind,x,y,r,...args)=>put(name,kind,circle(x,y,r),...args);
    const tag=(text,x,y,px,py)=>labels.push({text,x,y,px,py});
    const arrow=(x,y,X,Y)=>arrows.push([x,y,X,Y]);
    const ramp=(lo,hi)=>cut(t,lo,hi);
    let ready=false, travel=0, check, limit, point;
    if(n===1 || n===2) {
      const wood=n===1, mat=wood?'木材':'鋼', body=wood?'timber':'iron', bolt=wood?'oak':'brass';
      const centers=wood?[300,406,512]:[251,310,369,428,487,546], w=wood?28:16;
      const missing=wood?2:3, end=wood?670:661, keeper=wood?618:636;
      // First close the gap, then push. A tooth occupies the slot vacated by its pin.
      const top=246-45*ramp(0,.32)-31*ramp(.32,.62);
      const bottoms=centers.map((_,i)=>bad && i===missing?201:Math.min(201,top));
      check=Math.max(...bottoms)-170; limit=0; ready=check<=limit;
      travel=ready?ramp(.66,1):0;
      const dx=-(wood?68:38)*travel;
      const shaftY=top+(wood?79:67), a=wood?219:180;
      block('案内の裏板',body,a,66,590-a,99,-22,14,mat);
      block('閂の奥側',bolt,161+dx,170,end-161,60,-21,16,mat);
      put('戸枠の受け',body,[[keeper,119],[728,119],[728,281],[keeper,281],
        [keeper,235],[705,235],[705,165],[keeper,165]],0,42,mat);
      let g=a,b=161;
      centers.forEach((x,i)=>{
        const r=w/2, y=bottoms[i], wrong=bad && i===missing;
        block('案内 '+(i+1),body,g,66,x-r-2-g,99,0,30,mat);
        block('閂 '+(i+1),bolt,b+dx,170,x-r-1-b,60,0,26,mat);
        block('落としピン '+(i+1),wrong?'fault':'pin',x-r,y-110,w,110,0,24,mat);
        if(!wrong) block('鍵の歯 '+(i+1),'key',x-r+dx,top,w,shaftY-top,0,20,mat);
        g=x+r+2; b=x+r+1;
      });
      block('案内の端',body,g,66,590-g,99,0,30,mat);
      block('閂の先',bolt,b+dx,170,end-b,60,0,26,mat);
      if(wood) {
        const x=111+dx;
        put('木鍵の柄','key',[[x,shaftY-2],[x+79,shaftY-2],[x+90,shaftY],[554+dx,shaftY],
          [554+dx,shaftY+25],[x+90,shaftY+25],[x+79,shaftY+27],[x,shaftY+27],
          [x-8,shaftY+19],[x-8,shaftY+6]],0,26,mat);
        tag('木の鍵',654,325,489+dx,shaftY+13);
      } else {
        put('Ｌ字の鉄鍵','key',[[196+dx,shaftY],[570+dx,shaftY],[570+dx,shaftY+19],
          [216+dx,shaftY+19],[216+dx,shaftY+51],[196+dx,shaftY+51]],0,21,mat);
        pin('柄の環','key',206+dx,shaftY+53,15,0,22,mat);
        tag('鉄の鍵',648,320,475+dx,shaftY+10);
      }
      tag('落としピン',407,28,centers[1],bottoms[1]-78);
      tag('閂',81,129,201+dx,192);
      tag('受け',677,68,687,138);
      if (t<.62) arrow(wood?244:162,shaftY-7,wood?244:162,shaftY-56);
      if(ready&&t<1) arrow(161+dx-6,202,161+dx-63,202);
      if(bad) point=[centers[missing],186];
    } else if(n===3) {
      // Fold both spring tips into the throat, then slide the captured fitting out.
      const approach=ramp(0,.28), squeeze=ramp(.28,.62);
      const radius=49-(bad?11:29)*squeeze;
      check=radius+4; limit=30; ready=check<=limit;
      travel=ready?ramp(.66,1):0;
      const dx=-154*travel, y=215, tip=367+dx, rootX=460+dx;
      // The inner face of the fork stays tangent to the outer edge of each spring.
      const contact = r => 446 - 79 * (24 - 15) / (r + 4 - 15);
      const kx=contact(radius) + (552-contact(49))*(1-approach) + dx;
      block('筒の奥','back',321,143,287,144,-27,12);
      // The fixed bow curves back towards the removable half.
      const outer=[],inner=[];
      for(let j=0;j<=28;j++){
        const a=j*Math.PI/28;
        outer.push([410+182*Math.cos(a),144-89*Math.sin(a)]);
        inner.unshift([410+158*Math.cos(a),144-66*Math.sin(a)]);
      }
      put('弦','brass',[...outer,...inner],0,20);
      block('弦受け','teal',218+dx,121,60,44,23,24);
      block('牡金具','teal',235+dx,165,26,95,0,26);
      block('ばね軸','teal',261+dx,y-7,199,14,0,16);
      for(const i of [-1,1]){
        const s=i===-1?'上':'下', at=(x,h)=>[x,y+i*h];
        put('筒 '+s,'brass',[at(321,30),at(340,30),at(340,61),at(608,61),
          at(608,85),at(321,85)],0,38);
        put('板ばね '+s,'pin',[at(rootX,7),at(rootX-14,7),at(tip,radius-4),
          at(tip,radius+4),at(rootX-14,15)],0,12);
        put('匙の先 '+s,bad?'fault':'key',[at(kx,24),at(kx+110,24),at(kx+110,30),at(kx,30)],0,18);
      }
      block('匙の根元','key',kx+110,185,12,60,0,18);
      block('匙の柄','key',kx+122,206,68,18,0,18);
      pin('匙の頭','key',kx+198,y,17,0,23);
      tag('弦',275,31,335,77);tag('筒',654,88,556,142);
      tag('牡金具',128,310,249+dx,240);tag('板ばね',370,338,tip+18,y+radius-5);
      tag('匙（鍵）',651,311,kx+140,y+5);
      if(t<.66)arrow(kx+92,210,kx+37,210);
      else if(ready&&t<1)arrow(221+dx,202,167+dx,202);
      if(bad)point=[tip,y-radius];
    } else if(n===4) {
      const rise=72*ramp(0,.6), top=244-rise+(bad?42:0);
      check=top; limit=193; ready=check<=limit;
      travel=ready?ramp(.66,1):0;
      const dx=-104*travel;
      block('戸板','timber',176,68,407,223,-44,16);
      block('閂の案内・上','iron',203,94,152,27,0,32);
      block('閂の案内・下','iron',203,198,152,7,0,32);
      put('戸枠の受け','timber',[[610,84],[731,84],[731,237],[610,237],[610,198],
        [702,198],[702,121],[610,121]],0,40);
      put('横に滑る閂','oak',[[219+dx,126],[684+dx,126],[684+dx,193],[474+dx,193],
        [474+dx,160],[425+dx,160],[425+dx,193],[219+dx,193]],0,25,'木材');
      const x=425+dx;
      put('鑰',bad?'fault':'key',[[x,top],[x+17,top],[x+17,311-rise],[x-184,311-rise],
        [x-184,293-rise],[x,293-rise]],0,18,'鋼');
      block('握り','key',x-205,289-rise,76,26,0,22,'鋼');
      tag('閂のくぼみ',426,32,449+dx,157);tag('戸枠',655,36,685,103);
      tag('閂',102,82,247+dx,158);tag('鑰の鉤先',562,330,x+10,top+5);
      if(t<.6)arrow(497,259-rise,497,211-rise);
      else if(ready&&t<1)arrow(205+dx,157,143+dx,157);
      if(bad)point=[x+8,top];
    } else if(n===5) {
      // End view along the shaft. The web behind the notch lies in another plane.
      const cx=395,cy=211,rad=Math.PI/180;
      const turn=94*ramp(0,.62)+40*ramp(.66,1);
      const gap=bad?60:86;
      check=gap; limit=81;
      const pass=gap>=limit;
      const angle=pass?turn:Math.min(46-Math.atan(12/gap)/rad,turn);
      ready=pass&&angle>=94;
      travel=ready?Math.sin((angle-94)*rad)/Math.sin(40*rad):0;
      const nose=a=>cx+122*Math.sin((a-108)*rad)+12*Math.cos((a-108)*rad);
      const dx=ready?nose(angle)-nose(94):0;
      function radial(r,a,s=0){
        const u=(a-108)*rad;
        return [cx+r*Math.sin(u)+s*Math.cos(u),cy-r*Math.cos(u)+s*Math.sin(u)];
      }
      const spoke=(a,b,w)=>[radial(a,angle,-w),radial(b,angle,-w),radial(b,angle,w),radial(a,angle,w)];
      const arc=[];
      for(let a=46;a<=78;a+=2)arc.push(radial(81,a));
      for(let a=78;a>=46;a-=2)arc.push(radial(61,a));
      pin('錠の裏板','back',cx,cy,140,-37,12);
      put('固定の障害物','pin',arc,0,18);
      put('切り欠きの奥','brass',spoke(44,gap+8,7),-14,10,'鋼');
      put('鍵の内側','key',spoke(0,56,12),0,21,'鋼');
      put('鍵の外側',bad?'fault':'key',spoke(gap,122,12),0,21,'鋼');
      pin('回転軸','brass',cx,cy,27,15,32);
      pin('軸心','iron',cx,cy,11,34,9);
      const end=radial(122,angle);
      block('閂','iron',135+dx,30,423,34,0,26);
      block('閂の突起','iron',nose(94)+dx,64,22,44,0,26);
      put('受け','brass',[[92,14],[200,14],[200,27],[126,27],[126,67],[200,67],[200,88],[92,88]],0,25);
      tag('固定の障害物',139,130,...radial(71,60));
      tag('鍵の先',angle<48?144:635,angle<48?305:228,...end);
      tag('回転軸',573,325,cx+10,cy+5);tag('閂',668,48,526+dx,48);
      if(bad)point=radial(70,46);
      if(ready&&t<1)arrow(568+dx,87,634+dx,87);
    } else {
      // Two front elevations of superposed tumblers. The projections are on the
      // levers (not the bolt), as in Barron's design.
      const u=ramp(0,.62), targets=[0,bad?-21:0];
      const heights=targets.map((target,i)=>(i?35:26)*(1-u)+target*u);
      check=Math.max(...heights.map(Math.abs)); limit=5; ready=check<=limit;
      travel=ready?ramp(.66,1):0;
      const dx=-99*travel;
      block('閂を結ぶ背板','back',316+dx,64,348,243,-30,10);
      put('受け','brass',[[610,42],[709,42],[709,320],[610,320],[610,311],
        [676,311],[676,60],[610,60]],0,35);
      for(let i=0;i<2;i++){
        const y=114+138*i, offset=heights[i], x=355+dx, label=' '+(i+1);
        const pinX=175+Math.sqrt(205**2-offset**2);
        put('閂の上縁'+label,'iron',[[x-39,y-50],[x+309,y-50],[x+309,y-16],[x+48,y-16],
          [x+48,y-38],[x,y-38],[x,y-16],[x-39,y-16]],0,23);
        put('閂の下縁'+label,'iron',[[x-39,y+16],[x,y+16],[x,y+49],[x+48,y+49],
          [x+48,y+16],[x+309,y+16],[x+309,y+55],[x-39,y+55]],0,23);
        block('溝の端'+label,'iron',x+224,y-16,85,32,0,23);
        put('レバー'+label,'brass',[[175,y-13],[pinX,y+offset-12],[pinX,y+offset+12],[175,y+13]],16,5);
        pin('支点'+label,'key',175,y,21,4,25);
        pin('突起'+label,bad&&i?'fault':'pin',pinX,y+offset,11,5,31);
        if(bad&&i)point=[pinX,y+offset];
        if(t<.62)arrow(255,y+49,255,y+22);
      }
      tag('レバー',140,43,224,118);tag('閂の溝',534,28,539+dx,114);
      tag('突起',407,345,175+Math.sqrt(205**2-heights[1]**2),252+heights[1]);
      if(ready&&t<1)arrow(362+dx,183,295+dx,183);
    }
    parts.sort((a,b)=>a.z-b.z);
    return {n,t,bad,parts,labels,arrows,point,ready,travel,check,limit,open:travel>=1-1e-8};
  }

  function route(mode, hash=location.hash) {
    const m=/^#(solid|cad)-lock([1-6])-(\d{1,4})-([01])$/.exec(hash);
    if(!m || m[1]!==mode || +m[3]>1000) return null;
    return {n:+m[2], t:+m[3]/1000, bad:m[4]==='1'};
  }
  function pose(r){
    return r.simulation ? {parts:r.simulation,labels:[]} : plate(r.n,r.t,r.bad);
  }
  function solid(r,S=root.AltSolid) {
    const parts=pose(r).parts.map(({name,kind,points,z,depth,material},i)=>{
      const [mat,color]=palette[kind], p=S.part('extrude',i+1);
      const mid=k=>{
        const a=points.map(v=>v[k]);
        return (Math.min(...a)+Math.max(...a))/2;
      };
      const x=mid(0),y=mid(1);
      return Object.assign(p,{name,rx:90,x:(x-400)/3,y:(185-y)/3,z:z/3,height:depth/3,
        profile:points.map(([u,v])=>[(u-x)/3,(y-v)/3].map(a=>+a.toFixed(5)).join(',')).join(' '),
        finish:{kind:material||mat,color,metal:mat==='木材'?0:.28,gloss:.37}});
    });
    return {format:'AltSpice-3D-1',parts};
  }
  function cad(r,C=root.AltCAD) {
    const state=pose(r), d=C.empty(), xy=(x,y)=>[15+x/3,39+y/3];
    const add=(k,p,extra)=>d.items.push({id:++d.serial,k,p,layer:0,...extra});
    add('text',[[16,19]],{text:'鍵と錠の歴史　0'+r.n+'　'+names[r.n-1]+(r.caption?'　'+r.caption:''),size:6,anchor:'start'});
    add('text',[[16,r.simulation&&r.n<=2?204:188]],{text:'AltSpice　教材用の断面模式図　／　復元寸法ではありません。',size:3.6,anchor:'start'});
    for(const m of state.parts) add('poly',m.points.map(v=>xy(...v)),{closed:true,fill:palette[m.kind][1],width:.38});
    for(const {x,y,px,py,text} of state.labels){
      add('line',[xy(x,y),xy(px,py)],{layer:1});
      add('text',[xy(x,y)],{text,layer:1,size:4.5,halo:1.5,anchor:'middle'});
    }
    return C.valid(d);
  }
  root.AltLocks={plate,route,solid,cad,names,palette};
})(globalThis);
