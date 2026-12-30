// The solid and the sectional drawings consume the design used by the solver.
(function(D){
  'use strict';
  const {PI,sin,cos,min,max}=Math;
  const pack=points=>points.map(p=>p.map(x=>+x.toFixed(6)).join(',')).join(' ');
  const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
  const mid=(p,i)=>{const a=p.map(v=>v[i]);return (min(...a)+max(...a))/2;};
  const ring=(r,k=16)=>Array.from({length:k},(_,i)=>[r*cos(2*PI*i/k),r*sin(2*PI*i/k)]);
  const colors={case:'#47657a',plug:'#88acbc',key:'#f2b24f',lower:'#42ccac',driver:'#ee815c',
    spring:'#e1eaf2',cam:'#47728b',bolt:'#91c6ce',roller:'#f0a440',tool:'#8098ae'};
  function blade(m,cut=true){
    const upper=m.dimple&&!cut?[[0,m.edge],[m.ramp,m.edge],[m.length,m.end]]:m.edgePath;
    return upper.concat(m.dimple?upper.map(([x,y])=>[x,-y]).reverse():[[m.length,-m.edge],[0,-m.edge]]);
  }
  const handle=[[-29,-10],[-24,-15],[-8,-15],[-5,-10],[0,-10],[0,10],[-5,10],[-8,15],[-24,15],[-29,10]];
  function lower(m,L){
    const a=Array.from({length:9},(_,i)=>[m.pin*sin(PI*i/16),m.pin*(1-cos(PI*i/16))]);
    return a.concat([[m.pin,L-m.lip],[m.pin-m.bevel,L],[0,L]]);
  }
  function driver(m){
    return [[0,0],[m.pin-m.bevel,0],[m.pin,m.lip],[m.pin,m.driver],[0,m.driver]];
  }
  // Yoke and keep are defined in transverse (z,y) coordinates. They are
  // extruded parallel to X. The same roller and parallel flanks enter dynamics.
  function output(m){
    const w=m.camWall,h=m.yMax;
    return [
      ['閂の先','bolt',rect(m.tail,4,-w-5-m.tail,10)],
      ['長穴・施錠側','bolt',rect(-w-5,0,5,h+3)],
      ['長穴・解錠側','bolt',rect(w,0,5,h+3)],
      ['長穴・上','bolt',rect(-w,h,w*2,3)],
      ['長穴・下','bolt',rect(-w,0,w*2,m.yMin)],
      ['受け','case',[[m.frameEnd,0],[m.receiver,0],[m.receiver,3],[m.frameEnd+3,3],
        [m.frameEnd+3,15],[m.receiver,15],[m.receiver,18],[m.frameEnd,18]]]
    ];
  }
  function solid(m,f,section=true){
    const S=globalThis.AltSolid,parts=[],a=f.angle;
    function add(name,type,shape,kind,xyz,rotX=0,rotZ=0,height=1,motion='fixed'){
      const p=S.part(type,parts.length+1);
      const [x,y,z]=xyz;
      const finish={kind:['key','lower','driver','roller'].includes(kind)?'真鍮':'鋼',
        color:colors[kind],metal:.26,gloss:.4};
      Object.assign(p,{name,profile:pack(shape),height,x,y,z,rx:rotX*180/PI,rz:rotZ*180/PI,finish,
        cylinderMotion:motion});
      parts.push(p);return p;
    }
    function radial(x,r,b,angle){return [x,r*cos(angle)-b*sin(angle),r*sin(angle)+b*cos(angle)];}
    function transverse(name,shape,kind,x,h,ang=0,shift=0,motion){
      return add(name,'extrude',shape.map(([z,y])=>[-y,-z]),kind,
        radial(x,mid(shape,1),mid(shape,0)+shift,ang),ang,-PI/2,h,motion);
    }
    function cut(p,tool){(p.ops??=[]).push({kind:'subtract',id:tool.id});}
    // Partition the solids at the mid-planes of adjacent stations. Each piece
    // is cut locally so the native editor does not repeatedly split every face.
    for(const [i,x] of m.xs.entries()){
      const first=i===0?0:(m.xs[i-1]+x)/2;
      const last=i===m.xs.length-1?m.length:(x+m.xs[i+1])/2;
      const center=(first+last)/2,span=last-first;
      for(const plug of [false,true]){
        const [name,kind,ri,ro,ang,motion]=plug?['内筒','plug',0,m.plug,a,'turn']:
          ['外筒','case',m.shell,m.outer,0,'fixed'];
        const title=name+' '+(i+1);
        const arc=r=>Array.from({length:25},(_,j)=>[-r*sin(PI*j/24),r*cos(PI*j/24)]);
        const d=section?transverse(title,arc(ro).concat(ri?arc(ri).reverse():[]),kind,center,span,ang,0,motion):
          add(title,'revolve',rect(ri,0,ro-ri,span),kind,[center,0,0],ang,-PI/2,1,motion);
        const start=m.dimple?-m.cap:0;
        cut(d,add(title+'・穴工具','extrude',ring(m.bore,20),'tool',
          radial(x,(start+m.cap)/2,0,ang),ang,0,m.cap-start));
        if(plug)cut(d,transverse('鍵穴工具 '+(i+1),rect(-m.slot/2,-m.slotHalf,m.slot,m.slotHalf*2),'tool',
          center,span+2,ang));
      }
      if(m.dimple){
        const k=last===m.length?[[first,m.edge],[m.ramp,m.edge],[last,m.end],
          [last,-m.end],[m.ramp,-m.edge],[first,-m.edge]]:rect(first,-m.edge,span,2*m.edge);
        const key=add('鍵身 '+(i+1),'extrude',k,'key',[f.key+center,0,0],PI/2+a,0,m.width,'key');
        for(const sign of [1,-1]){
          const h=m.pockets[i].depth,ang=a+(sign<0?PI:0),over=.2;
          const tool=add('くぼみ工具 '+sign+'・'+x,'loft',ring(m.flat,24),'tool',
            radial(f.key+x,m.edge-h+(h+over)/2,0,ang),ang,0,h+over);
          tool.end=pack(ring(m.rim+over*(m.rim-m.flat)/h,24));
          cut(key,tool);
        }
      }
    }
    if(!m.dimple)add('鍵身','extrude',blade(m),'key',[f.key+m.length/2,0,0],PI/2+a,0,m.width,'key');
    const bow=add('鍵の持ち手','extrude',handle,'key',[f.key+mid(handle,0),0,0],a+PI/2,0,6,'key');
    bow.holes=[{axis:'y',a:-3,b:0,diameter:11}];
    m.pins.forEach((p,i)=>{
      const u=f.pins[i],sg=p.sign<0?PI:0;
      add('下ピン '+p.id,'revolve',lower(m,p.length),'lower',
        radial(p.x,u.h+p.length/2,0,sg+a),sg+a,0,1,'lower'+i);
      add('上ピン '+p.id,'revolve',driver(m),'driver',
        radial(p.x,u.bottom+m.driver/2,0,sg),sg,0,1,'upper'+i);
      const begin=u.bottom+m.driver,end=m.cap,h=end-begin;
      const coil=add('ばね '+p.id,'sweep',ring(.24,6),'spring',
        [p.x,p.sign*(begin+end)/2,0],0,0,1,'coil'+i);
      coil.path=pack(Array.from({length:65},(_,j)=>{
        const t=j/64,b=t*8*PI;
        return [1.9*cos(b),(h-.48)*(t-.5),1.9*sin(b)];
      }));
    });
    add('内筒後端の円板','revolve',rect(0,0,m.camRadius,m.hub),'cam',[m.length+m.hub/2,0,0],a,-PI/2,1,'turn');
    add('偏心ピン','revolve',rect(0,0,m.roller,10),'roller',
      radial(m.length+m.hub+5,m.throw,0,a),a,-PI/2,1,'turn');
    for(const [name,kind,p] of output(m))transverse(name,p,kind,m.length+m.hub+5,8,0,
      kind==='bolt'?f.mm:0,kind==='bolt'?'bolt':'fixed');
    return {format:'AltSpice-3D-1',parts};
  }
  function xyPin(profile,x,y,sign){
    const ring=profile.concat(profile.slice(1,-1).reverse().map(([r,h])=>[-r,h]));
    return ring.map(([u,v])=>[x+u,y+sign*v]);
  }
  // Section geometry in mm, shared between the dynamic SVG and AltSpice CAD.
  function drawing(m,f){
    const parts=[];
    const poly=(kind,p)=>parts.push({kind,k:'poly',p});
    const line=(kind,p)=>parts.push({kind,k:'line',p});
    const circle=(kind,x,y,r)=>parts.push({kind,k:'circle',p:[[x,y],[x+r,y]]});
    const shift=(p,x,y=0)=>p.map(([u,v])=>[u+x,v+y]);
    const separate=4*min(1,Math.abs(f.angle)*4);
    function section(){
      for(const sign of [1,-1]){
        const gaps=sign>0||m.dimple?m.xs:[];
        const block=(kind,a,b,c,d)=>poly(kind,rect(a,sign*b,c,sign*d));
        let start=0;
        for(const x of [...gaps,m.length+m.bore]){
          const width=x-m.bore-start;
          block('case',start,m.shell+separate,width,m.cap-m.shell);
          block('plug',start,m.slotHalf,width,m.plug-m.slotHalf);
          start=x+m.bore;
        }
        block('case',0,m.cap+separate,m.length,m.outer-m.cap);
      }
      poly('key',shift(blade(m),f.key));
      poly('key',shift(handle,f.key));
      circle('hole',f.key+mid(handle,0)-3,0,5.5);
      m.pins.forEach((p,i)=>{
        const v=f.pins[i],{x,sign}=p;
        const on=sign*(v.bottom+separate);
        const start=on+sign*m.driver,end=sign*(m.cap+separate);
        const q=[[x,start]];
        for(let j=1;j<10;j++)q.push([x+(j%2?1.9:-1.9),start+(end-start)*j/10]);
        q.push([x,end]);line('spring',q);
        poly('driver',xyPin(driver(m),x,on,sign));
        poly('lower',xyPin(lower(m,p.length),x,sign*v.h,sign));
      });
      for(const s of [1,-1])line('axis',[[-2,s*m.datum],[m.length+2,s*m.datum]]);
      return parts.splice(0);
    }
    const side=section();
    circle('cam',0,0,m.camRadius);
    line('axis',[[0,0],[m.throw*sin(f.angle),m.throw*cos(f.angle)]]);
    for(const [name,kind,p] of output(m))poly(kind,shift(p,kind==='bolt'?f.mm:0));
    circle('roller',m.throw*sin(f.angle),m.throw*cos(f.angle),m.roller);
    line('axis',[[m.receiver,-5],[m.receiver,23]]);
    const rear=parts.splice(0);
    poly('key',rect(0,-m.width/2,m.length,m.width));poly('key',rect(-29,-3,29,6));
    for(const p of m.pockets){
      if(m.dimple){circle('rim',p.x,0,m.rim);circle('floor',p.x,0,m.flat);}
      else for(const x of [p.x-m.flat,p.x+m.flat])line('fine',[[x,-3],[x,3]]);
    }
    return {side,rear,plan:parts,separate};
  }
  function cad(m,f){
    const C=globalThis.AltCAD,d=C.empty(),{side,rear,plan}=drawing(m,f);
    d.paper='A3';
    const add=(k,p,more={})=>d.items.push({id:++d.serial,layer:0,k,p,...more});
    const title=(x,y,text,size=4)=>add('text',[[x,y]],{text,size,anchor:'start',weight:600});
    const dim=(x1,y1,x2,y2,dx,dy,axis='x')=>add('dim',[[x1,y1],[x2,y2],[dx,dy]],{layer:1,axis});
    function view(x,y,items){
      for(const s of items){
        const points=s.p.map(([u,v])=>[x+u,y-v]);
        const kind=s.kind,ink=colors[kind]||({hole:'#ffffff',axis:'#278579',rim:'#efca8d',floor:'#b46f31',fine:'#7d5d28'})[kind];
        const line=s.k==='line';
        add(line&&points.length>2?'poly':s.k,points,{color:line?kind==='axis'?'#278579':'#395568':'#264554',
          width:kind==='spring'?.42:.22,closed:!line,layer:kind==='axis'?2:0,fill:line?'none':ink});
      }
    }
    add('box',[[8,8],[412,289]],{width:.35});
    title(17,21,'AltSpice     CY–0'+m.n+'    '+(m.dimple?'両面ディンプル':'片縁ピンシリンダー'),7);
    title(282,20,(m.wrong?'比較鍵':'標準鍵')+'    '+f.t.toFixed(2)+' s     '+(f.angle*180/PI).toFixed(2)+'°     mm');
    add('line',[[8,27],[412,27]]);
    title(18,39,'A   軸断面（回転時は外筒を離して展開）');
    title(295,39,'B   閂と偏心ピン');
    view(161,104,side);view(369,102,rear);
    dim(161,104-m.outer,261,104-m.outer,200,49);
    dim(261,64,261,144,278,104,'y');
    dim(369+m.receiver,87,369+m.tail+f.mm,98,332,66);
    title(298,138,'偏心半径 '+m.throw+'   ／   ピン径 '+(2*m.roller).toFixed(1));
    title(298,156,'長穴幅 '+(m.camWall*2).toFixed(2)+'　高さ '+(m.yMax-m.yMin));
    title(298,147,(f.overlap>=0?'受けの重なり ':'受けまでの隙間 ')+Math.abs(f.overlap).toFixed(2));
    add('line',[[8,161],[412,161]]);
    title(18,173,'C   鍵の平面と中心断面');
    view(55,205,plan);
    view(55,244,[{k:'poly',kind:'key',p:blade(m)},{k:'poly',kind:'key',p:handle},
      {k:'circle',kind:'hole',p:[[-17.5,0],[-12,0]]}]);
    dim(55,205-m.width/2,155,205-m.width/2,90,185);
    dim(155,205-m.width/2,155,205+m.width/2,172,205,'y');
    title(192,173,'D   ピンの配置とばね');
    const columns=[194,220,266,316];
    ['列','軸位置 X','下ピン長',m.dimple?'くぼみ深さ（表裏共通）':'切り欠き深さ'].forEach((label,i)=>title(columns[i],187,label));
    add('line',[[193,190],[395,190]],{width:.16});
    m.pockets.forEach((p,i)=>{
      [String(i+1),p.x.toFixed(1),m.pins[i].length.toFixed(2),p.depth.toFixed(2)].forEach((v,j)=>title(columns[j],198+i*10,v));
    });
    title(193,241,'内筒径 '+m.plug*2+'     外筒内径 '+m.shell*2+'     案内穴径 '+m.bore*2);
    title(193,251,'上ピン長 '+m.driver+'     ピン径 '+m.pin*2+'     '+(m.dimple?'表裏 3 組ずつ':'上側 4 組'));
    title(193,261,'面取り幅 '+m.bevel+'     高さ '+m.lip+'     ばね初期圧縮 4');
    title(18,267,m.dimple?'くぼみの口径 '+2*m.rim+'    底径 '+2*m.flat:'切り欠きの口幅 '+2*m.rim+'    底幅 '+2*m.flat);
    title(18,278,'独自設計の拡大教材　　ばねは記号表示　　寸法は設計基準姿勢での値　　市販品の復元図ではありません。',3.6);
    return C.valid(d);
  }
  // Render the same CAD entities for print and for the browser preview.
  function sheet(m,f){
    const d=cad(m,f);
    const path=(points,style='')=>'<polyline points="'+pack(points)+'" '+style+'/>';
    const text=(x,y,t,size=3.6,anchor='middle')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+
      '" text-anchor="'+anchor+'" font-weight="600" fill="#173947" stroke="none">'+t+'</text>';
    function dimension({axis,p:[[a,b],[c,d],[x,y]]}){
      const vertical=axis==='y',z=vertical?x:y,l=vertical?b:a,h=vertical?d:c;
      const A=vertical?a:b,B=vertical?c:d;
      const lo=min(l,h),hi=max(l,h),s=hi-lo;
      const map=(u,v)=>vertical?[v,u]:[u,v];
      const ext=(u,v)=>path([map(u,v),map(u,z+2*Math.sign(z-v))]);
      const measure=+s.toFixed(2),wide=s>=14,at=wide?(l+h)/2:hi+10;
      const arrow=(u,v)=>path([map(u+v,z-.7),map(u,z),map(u+v,z+.7)]);
      return '<g stroke="#326f78" stroke-width=".22" fill="none">'+ext(l,A)+ext(h,B)+
        path([map(lo-(wide?0:4),z),map(hi+(wide?0:17),z)])+arrow(lo,wide?3:-3)+arrow(hi,wide?-3:3)+
        (vertical?text(z+5,at,measure):text(at,z-1.6,measure))+'</g>';
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" width="420mm" height="297mm" viewBox="0 0 420 297" role="img" aria-label="シリンダー錠の組立図" font-family="sans-serif" xml:space="preserve">'+
      '<rect width="420" height="297" fill="white"/><g stroke="#244450" fill="none" stroke-width=".28" stroke-linejoin="round">'+
      d.items.map(e=>{
        const [[x,y],b]=e.p;
        const style='stroke="'+(e.color||'#244450')+'" stroke-width="'+(e.width||.25)+'" fill="'+(e.fill||'none')+'"';
        if(e.k==='dim')return dimension(e);
        if(e.k==='box')return '<rect x="'+x+'" y="'+y+'" width="'+(b[0]-x)+'" height="'+(b[1]-y)+'" '+style+'/>';
        if(e.k==='text')return text(x,y,e.text,e.size,e.anchor);
        if(e.k==='circle')return '<circle cx="'+x+'" cy="'+y+'" r="'+(b[0]-x)+'" '+style+'/>';
        return path(e.closed?e.p.concat([e.p[0]]):e.p,style);
      }).join('')+'</g></svg>';
  }
  Object.assign(D,{sheet,solid,cad,drawing,blade,handle,lower,driver,output,colors});
})(LockCylinder);
