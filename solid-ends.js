// Terminal geometry is specified in the original drawing coordinates, before
// transporting a curved rib, scaling a hand, posing a joint or reflecting it.
(function(S,T,C){
  'use strict';
  const V=T.Vector3,{check}=C,pi=Math.PI;
  const X=[1,0,0],Y=[0,1,0],Z=[0,0,1],NX=[-1,0,0],NY=[0,-1,0],NZ=[0,0,-1];
  const profiles={ball:'丸い関節面',cup:'関節窩と縁',facet:'関節面と肩',saddle:'鞍状面',groove:'滑車と溝',
    pair:'左右の小窩と中央稜',crest:'稜と斜面',tuft:'粗面と側縁',lip:'薄い縁',pit:'小窩と周縁',plate:'終板と輪状縁'};
  // Landmark, local profile, outward direction, two support radii (mm),
  // optional anatomical name. Each entry owns its own relief and rim.
  const sites={
    femur:[['骨頭','pit',[-1,.12,-.29],10,9,'大腿骨頭窩'],['大転子','crest',X,12,15],
      ['小転子','tuft',[-1,0,-1],8,9],['内側顆','ball',[0,-1,-.38],16,24],['外側顆','ball',[0,-1,-.31],15,23],
      ['膝蓋面','groove',Z,19,17]],
    humerus:[['骨頭','ball',[-.7,.78,-.33],19,18],['大結節','facet',[1,.4,-.2],10,12],
      ['上腕骨小頭','ball',[0,-1,.45],11,10],['滑車','groove',NY,12,12],['肘頭窩','cup',NZ,11,10]],
    tibia:[['内側顆','cup',Y,16,20,'内側上関節面'],['外側顆','facet',Y,15,19,'外側上関節面'],
      ['脛骨粗面','tuft',Z,10,14],['内果','crest',NY,6,8],['下関節面','cup',NY,15,13]],
    fibula:[['腓骨頭','facet',[-1,.35,0],8,10],['外果','crest',NY,7,9],['外果関節面','facet',NX,9,10]],
    radius:[['橈骨頭','cup',Y,10,10,'橈骨頭窩'],['橈骨粗面','tuft',[-1,0,.25],6,10],
      ['手根関節面','pair',NY,14,10],['茎状突起','crest',NY,5,6]],
    ulna:[['肘頭','crest',[0,.7,-1],10,9],['滑車切痕','cup',[0,.45,1],11,10],
      ['鉤状突起','lip',Z,9,7],['尺骨頭','ball',NY,8,8],['茎状突起','crest',NY,4.5,4]],
    pelvis:[['腸骨稜','crest',Y,24,18],['寛骨臼','cup',X,21,23],['坐骨結節','tuft',NY,17,15],['恥骨','facet',NX,12,15]],
    scapula:[['関節窩','cup',X,13,17],['肩峰','facet',X,10,12],['烏口突起','crest',Z,8,8],['下角','lip',NY,12,9]],
    clavicle:[['胸骨端','saddle',Y,11,11],['肩峰端','facet',NY,6,12],['円錐靱帯結節','crest',NX,6,7]],
    patella:[['膝蓋骨底','tuft',Y,16,8],['膝蓋骨尖','crest',NY,7,6],['後面の関節稜','pair',NZ,17,13]],
    sacrum:[['仙骨底','plate',Y,21,15],['仙骨尖','facet',NY,10,8],['仙骨翼','crest',Y,13,10]],
    coccyx:[['仙尾関節面','facet',Y,8,7],['尾骨尖','crest',[0,-1,.5],4,4]],
    sternum:[['頸切痕','cup',Y,11,8],['左鎖骨切痕','saddle',[1,1,0],9,7],['右鎖骨切痕','saddle',[-1,1,0],9,7],['剣状突起','lip',NY,5,5]],
    jaw:[['左下顎頭','ball',Y,9,6],['右下顎頭','ball',Y,9,6],['左筋突起','crest',Y,5,5],
      ['右筋突起','crest',Y,5,5],['オトガイ','tuft',Z,14,9]],
    frontal:[['前頭鱗','lip',Z,32,13],['左眼窩上縁','crest',[0,-1,1],18,7],['右眼窩上縁','crest',[0,-1,1],18,7]],
    parietal:[['矢状縁','lip',NX,20,7],['側頭線','crest',X,20,11]],
    occipital:[['左後頭顆','ball',NY,9,14],['右後頭顆','ball',NY,9,14],['外後頭隆起','crest',NZ,15,11]],
    hyoid:[['舌骨体','crest',Z,13,6],['左大角','ball',NZ,3,3],['右大角','ball',NZ,3,3]],
    sphenoid:[['下垂体窩','cup',Y,9,9],['左大翼','lip',X,12,10],['右大翼','lip',NX,12,10],
      ['左翼状突起','crest',NY,4,6],['右翼状突起','crest',NY,4,6]],
    ethmoid:[['鶏冠','lip',Y,3.2,8],['垂直板','lip',NY,2.5,10]],
    vomer:[['左鋤骨翼','lip',Y,2.7,10],['右鋤骨翼','lip',Y,2.7,10],['下縁','lip',NY,2.5,10]],
    temporal:[['下顎窩','cup',NY,11,10],['乳様突起','tuft',NY,8,7],['茎状突起','crest',NY,4.5,5],['頬骨突起','lip',Z,6,6]],
    maxilla:[['前頭突起','lip',Y,6,6],['歯槽突起','crest',NY,9,6],['口蓋突起','lip',NX,5,10]],
    zygomatic:[['側頭突起','lip',NZ,5,6],['前頭突起','lip',Y,6,6]],
    nasal:[['上縁','lip',Y,4.4,2.7],['下縁','lip',NY,5,3.3]],
    lacrimal:[['後涙嚢稜','crest',X,3,5],['涙骨鉤','lip',Z,2.8,3]],
    palatine:[['垂直板','lip',Y,4,7],['錐体突起','crest',NZ,4,4]],
    concha:[['上顎突起','lip',Y,3,5],['涙骨突起','crest',Y,3,4]],
    malleus:[['ツチ骨頭','saddle',NX,1.2,1.4],['ツチ骨柄','lip',NY,.61,.64]],
    incus:[['キヌタ骨体','saddle',X,1.3,1.1],['豆状突起','ball',NY,.48,.54],['短脚','lip',NZ,.62,.62]],
    stapes:[['アブミ骨底','facet',NX,.56,1.2],['アブミ骨頭','cup',X,.45,.48]],
    carp0:[['橈骨関節面','ball',Y,6.8,6],['有頭骨関節面','cup',NX,5.5,6],['舟状骨結節','tuft',Z,4,4]],
    carp1:[['橈骨関節面','ball',Y,7,8],['有頭骨関節窩','cup',NY,7,6],['掌側角','crest',Z,5,5]],
    carp2:[['豆状骨関節面','facet',Z,4.5,4.5],['有鉤骨関節面','saddle',NY,6,6]],
    carp3:[['三角骨関節面','facet',NZ,4,5],['掌側隆起','tuft',Z,4,4]],
    carp4:[['大菱形骨結節','crest',Z,4,5],['鞍状関節面','saddle',NY,7,7]],
    carp5:[['舟状骨関節面','cup',Y,5,6],['第2中手骨関節面','saddle',NY,5,7]],
    carp6:[['骨頭','ball',Y,7,7],['第3中手骨関節面','facet',NY,7,7]],
    carp7:[['有鉤骨鉤','crest',Z,4,4],['第4中手骨関節面','facet',NY,4,6],['第5中手骨関節面','saddle',NY,4,6]],
    tars0:[['距骨滑車','groove',Y,17,16],['距骨頭','ball',Z,14,12],['後突起','crest',NZ,6,6]],
    tars1:[['踵骨隆起','tuft',NZ,17,18],['後距骨関節面','ball',Y,14,13],['立方骨関節面','saddle',Z,13,12]],
    tars2:[['距骨頭関節窩','cup',NZ,16,12],['楔状骨関節面','pair',Z,16,10],['舟状骨粗面','tuft',NX,7,8]],
    tars3:[['踵骨関節面','saddle',NZ,11,11],['中足骨側の関節面','pair',Z,11,10],['立方骨粗面','tuft',NY,7,8]]
  };
  const boneSpec=[['span','幅倍率',100,65,145,'%',1],['reach','奥行倍率',100,65,145,'%',1],
    ['relief','起伏量',100,0,170,'%',1],['rim','周縁の高さ',100,0,180,'%',1],['tilt','面の傾き',0,-12,12,'°',.5]];
  function values(specs,edit={}){
    check(edit&&typeof edit==='object'&&!Array.isArray(edit),'端部設定を確認してください。');
    const params={};
    for(const [k,name,def,min,max] of specs){
      const val=Object.hasOwn(edit,k)?edit[k]:def;
      check(Number.isFinite(val)&&val>=min&&val<=max,name+' が範囲外です。');
      params[k]=val;
    }
    check(Object.keys(edit).every(k=>Object.hasOwn(params,k)),'未定義の端部設定です。');
    return params;
  }
  function bonePlans(p,id,edit){
    const {marks,params:q,detail,field}=p.sculpt;
    const add=(name,point)=>marks.push({name,point});
    // Extra sites are attached to the same, resizable construction landmarks.
    const mark=name=>marks.find(m=>m.name===name).point;
    const pair=name=>{
      const [x,y,z]=mark(name);add('左'+name,[x,y,z]);add('右'+name,[-x,y,z]);
    };
    const variants={jaw:['下顎頭','筋突起'],frontal:['眼窩上縁'],hyoid:['大角'],
      sphenoid:['大翼','翼状突起'],vomer:['鋤骨翼']};
    for(const name of variants[id]||[])pair(name);
    let list=sites[id];
    if(/^rib/.test(id)){
      const i=+id.slice(3),tip=i>10;
      list=[['肋骨頭',i>1&&i<10?'pair':'facet',Y,q.costalHead*.48,5.4],
        [tip?'遊離端':'前端',tip?'crest':'cup',NY,q.bodyHeight*.4,q.end*.49]];
      if(!tip)list.push(['肋骨結節','facet',Z,5,6]);
    }else if(/^(toe|finger)/.test(id)){
      const [digit,part]=id.match(/\d+/g).map(Number),foot=id.startsWith('toe');
      const met=!part,tip=part===(digit?3:2);
      const a=field.ops[0],w=a[5],h=a[7];
      const name=met?(digit||foot?'底':'鞍状関節面'):part===1?'近位関節窩':'近位関節面';
      const distal=tip?'末節骨粗面':met?'骨頭':'滑車';
      const end=mark(distal),height=detail.follow+end[1];
      const r=Math.min(w*1.08,height*(tip?1.9:1.28));
      list=[[name,met?(digit||foot?'facet':'saddle'):part>1?'pair':'cup',Y,w*.92,h*.9],
        [distal,tip?'tuft':met?'ball':'groove',NY,r*(tip?1.17:1),r*(foot?1:.84)]];
    }else if(/^tars[456]/.test(id)){
      const k=+id.at(-1)-4;
      list=[['舟状骨関節面','cup',NZ,[9,8,9][k],12],['第'+(k+1)+'中足骨関節面',k?'facet':'saddle',Z,[9,7,8][k],12]];
    }else if(/^([CT]\d|Lumb)/.test(id)){
      const cervical=id.startsWith('C'),atlas=id==='C1',axis=id==='C2';
      const s=cervical?5:id.startsWith('T')?6:7;
      list=[];
      if(!atlas){
        const [x,y,z]=mark('椎体'),h=field.ops[0][6]+field.ops[0][10];
        add('上終板',[x,h,z]);add('下終板',[x,-h,z]);
        if(!axis)list.push(['上終板','plate',Y,q.body*.48,cervical?8:12]);
        else list.push(['歯突起','facet',Z,4,5]);
        list.push(['下終板','plate',NY,q.body*.47,cervical?8:12]);
      }
      for(const sign of [-1,1])for(const end of [-1,1]){
        const name=(sign>0?'左':'右')+(end>0?'上':'下')+'関節面';
        add(name,[sign*(q.canalWidth*.5+5),end*s,-4]);
        list.push([name,atlas&&end>0?'cup':'facet',[0,end,-end*.36],s*.97,s]);
      }
    }
    check(list&&list.length>=2,'骨端の指定がありません。'+id);
    const scale=field.atlas?field.unit:p.frame==='skull'&&!detail?field.step/({parietal:3.1,occipital:3.1,frontal:2.9}[id]||field.step):1;
    return list.map(([name,type,dir,a,b,label],i)=>({
      name:label||name,type,dir,seed:mark(name),width:a*scale*2,height:b*scale*2,params:values(boneSpec,edit[i])
    }));
  }

  // Choose the facing surface nearest the named seed. The normal penalty
  // keeps a cup on the rim side of a hollow bone rather than its inner wall.
  function siteFrame(g,site){
    const a=g.attributes.position,n=g.attributes.normal,dir=new V(...site.dir).normalize();
    const seed=new V(...site.seed),r=Math.min(site.width,site.height)*.5;
    let best=Infinity,index=0;
    const v=new V(),u=new V();
    for(let i=0;i<a.count;i++){
      v.fromBufferAttribute(a,i).sub(seed);
      const z=v.dot(dir),f=u.fromBufferAttribute(n,i).dot(dir);
      const score=v.lengthSq()-.71*z*z+.8*Math.min(0,z)**2+r*r*1.55*(1-f)**2;
      if(score<best){index=i;best=score}
    }
    const origin=new V().fromBufferAttribute(a,index);
    const normal=new V().fromBufferAttribute(n,index).lerp(dir,.67).normalize();
    const x=new V(...(Math.abs(normal.x)>.83?Z:X));
    x.addScaledVector(normal,-x.dot(normal)).normalize();
    const y=normal.clone().cross(x);
    const {span,reach}=site.params;
    return {origin,x,y,normal,index,a:site.width*.005*span,b:site.height*.005*reach,type:site.type,params:site.params};
  }
  function profile(kind,u,v,s){
    const plus=Math.exp(-((u-.43)**2)*14),minus=Math.exp(-((u+.43)**2)*14);
    switch(kind){
      case 'cup':return -1.25*(1-.6*s);
      case 'pair':return .51-1.92*(plus+minus)-v*v*.55;
      case 'ball':return .86-.45*s;
      case 'plate':return -.43-.35*s;
      case 'facet':return -.57+.28*s;
      case 'saddle':return 4.8*(u*u-v*v)+.11;
      case 'pit':return -1.65*Math.exp(-4.1*s);
      case 'groove':return .98*(plus+minus)-1.13*Math.exp(-u*u*21);
      case 'lip':return .64*(1-2.1*v*v)+.13*Math.cos(u*pi*3);
      case 'tuft':return .66+.20*Math.cos((u-.18*v)*pi*5)+.36*(plus+minus);
      case 'crest':return 1.33*Math.exp(-8*(v+.16*u*u)**2)-.23;
      default:throw Error('端部断面が不明です。');
    }
  }
  function relief(f,point){
    const p=point.clone().sub(f.origin),u=p.dot(f.x)/f.a,v=p.dot(f.y)/f.b,z=p.dot(f.normal);
    const radius=Math.min(f.a,f.b),s=u*u+v*v;
    if(s>=1||Math.abs(z)>radius*.95)return 0;
    const {relief,rim,tilt}=f.params;
    const shoulder=(f.type==='ball'?-.16:f.type==='lip'?.14:.45)*Math.exp(-((s-.56)**2)*32);
    const blend=(1-s)**2*(1+2*s)*(1-(z/(radius*.95))**2)**2;
    return radius*blend*(.107*(profile(f.type,u,v,s)*relief*.01+shoulder*rim*.01)+u*Math.tan(tilt*pi/180));
  }
  // Split shared edges once, including the transition triangles outside the
  // patch. Use endpoint tangent planes for curved midpoint interpolation.
  function refine(g,frames,pass){
    const a=g.attributes.position,n=g.attributes.normal,ix=g.index.array;
    const near=new Uint8Array(a.count),v=new V();
    for(const f of frames){
      for(let i=0;i<a.count;i++){
        v.fromBufferAttribute(a,i).sub(f.origin);
        if(Math.abs(v.dot(f.normal))>Math.min(f.a,f.b)*.9)continue;
        if((v.dot(f.x)/f.a)**2+(v.dot(f.y)/f.b)**2<(pass?.55:1.2))near[i]=1;
      }
    }
    const mid=new Map(),out=Array.from(a.array),faces=[],l=new V(),r=new V(),d=new V(),nl=new V(),nr=new V();
    function edge(i,j){
      if(!(near[i]||near[j]))return -1;
      if(j<i)[i,j]=[j,i];
      const k=i*a.count+j;
      if(mid.has(k))return mid.get(k);
      const id=out.length/3;
      l.fromBufferAttribute(a,i);r.fromBufferAttribute(a,j);
      nl.fromBufferAttribute(n,i);nr.fromBufferAttribute(n,j);d.subVectors(r,l);
      l.lerp(r,.5);
      if(nl.dot(nr)>.38)l.addScaledVector(nl,-d.dot(nl)*.104).addScaledVector(nr,d.dot(nr)*.104);
      mid.set(k,id);out.push(l.x,l.y,l.z);return id;
    }
    for(let i=0;i<ix.length;i+=3){
      const a=ix[i],b=ix[i+1],c=ix[i+2],m=edge(a,b),q=edge(b,c),r=edge(c,a);
      if(m<0&&q<0&&r<0)faces.push(a,b,c);
      else if(m<0)faces.push(c,r,q,r,a,b,r,b,q);
      else if(q<0)faces.push(a,m,r,m,b,c,m,c,r);
      else if(r<0)faces.push(b,q,m,q,c,a,q,a,m);
      else faces.push(a,m,r,b,q,m,c,r,q,m,q,r);
    }
    const h=new T.BufferGeometry();
    h.setAttribute('position',new T.Float32BufferAttribute(out,3));h.setIndex(faces);h.computeVertexNormals();
    return h;
  }
  function shape(raw,plans,step){
    if(!plans)return raw;
    check(Array.isArray(plans)&&plans.length<=10&&plans.every(f=>Object.hasOwn(profiles,f.type)&&
      [f.width,f.height].every(x=>Number.isFinite(x)&&x>0&&x<300)&&
      [f.dir,f.seed].every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite))),'端部の作図指定を確認してください。');
    for(const f of plans)values(boneSpec,f.params);
    raw.computeVertexNormals();
    const frames=plans.map(p=>siteFrame(raw,p));
    const g=refine(raw,frames,0),fine=frames.filter(f=>Math.min(f.a,f.b)<step*5.3);
    const h=fine.length?refine(g,fine,1):g;
    const a=h.attributes.position,n=h.attributes.normal,v=new V();
    for(const f of frames){
      for(let i=0;i<a.count;i++){
        v.fromBufferAttribute(a,i);
        if(v.distanceToSquared(f.origin)>2*(f.a*f.a+f.b*f.b))continue;
        const normal=n.getX(i)*f.normal.x+n.getY(i)*f.normal.y+n.getZ(i)*f.normal.z;
        if(normal<=0)continue;
        const z=relief(f,v)*Math.min(1,2*normal);
        v.addScaledVector(f.normal,z);a.setXYZ(i,v.x,v.y,v.z);
      }
    }
    h.userData.terminal=frames.map(f=>({i:f.index,x:f.x.toArray(),y:f.y.toArray(),normal:f.normal.toArray(),a:f.a,b:f.b}));
    h.computeBoundingBox();
    return h;
  }
  function orient(row,g,mapPoint){
    const a=g.attributes.position;
    row.ends=g.userData.terminal.map(f=>{
      const o=new V().fromBufferAttribute(a,f.i),p=mapPoint(...o.toArray());
      const axis=v=>mapPoint(...o.clone().addScaledVector(new V(...v),.05).toArray()).sub(p).multiplyScalar(20);
      const x=axis(f.x),y=axis(f.y),z=axis(f.normal);
      const w=x.length()*f.a,h=y.length()*f.b;
      const normal=x.clone().cross(y).normalize();
      if(normal.dot(z)<0)normal.negate();
      return {center:p,x:x.normalize(),y:y.normalize(),normal,w,h,vertex:f.i};
    });
  }
  function design(p,id,edit={}){
    check(edit&&typeof edit==='object'&&!Array.isArray(edit),'端部設定の形式を確認してください。');
    const ends=p.kind==='bone'?bonePlans(p,id,edit):tendonPlans(p,id,edit);
    check(Object.keys(edit).every(k=>ends.some((_,i)=>String(i)===k)),'この部品にない端部です。');
    p.ends=ends;
    if(p.sculpt)p.sculpt.ends=ends;
    else p.muscle.endsPlan=ends;
  }
  // Individual attachment drawings. Nominal depth of origin / insertion in mm,
  // rotation about the local surface normal in degrees, skew of the two edges.
  const pads={
    masseter:[6,8,-6,18,.08,-.21],scm:[6,5,17,5,.24,.12],splenius:[7,6,-14,7,-.14,.23],
    trap:[8,7,-12,18,.23,-.19],trapLow:[10,6,7,8,-.23,.25],lat:[11,6,6,-25,.28,-.25],
    erector:[10,6,-10,12,-.1,.12],pec:[12,6,6,22,-.22,.29],pecTop:[8,5,-8,22,.2,-.12],
    abs:[8,7,9,4,.08,.13],oblique:[7,12,15,12,.18,-.17],
    serratus0:[5,4,12,-6,-.08,.21],serratus1:[5,4,10,-7,.13,.26],serratus2:[5,5,8,-9,.16,.19],serratus3:[6,5,6,-10,.2,.25],
    deltoid:[9,6,-15,12,-.15,.32],deltoidA:[6,5,18,11,.15,.22],deltoidP:[7,5,-16,-9,-.21,.24],
    biceps:[4.8,6.6,7,25,.08,.25],bicepsShort:[5,6.2,-5,21,.15,-.17],brachialis:[9,7,17,3,-.25,.04],
    triceps:[5,8,2,-11,.1,-.24],tricepsLat:[7,7.6,-12,-8,.2,-.17],tricepsMed:[9,8,-3,4,-.1,.26],
    brachioradialis:[6,4,17,12,-.19,.22],pronator:[5,5,-7,19,.1,.23],
    flexR:[4,3.4,5,11,.13,-.14],flexU:[4.5,4,7,-14,-.12,.23],extR:[4,3.5,9,-6,.23,.09],extU:[4,3.2,-9,16,.09,-.22],
    inter0:[3,2.5,13,6,-.1,.15],inter1:[3,2.5,-9,4,-.11,.24],inter2:[3,2.5,9,-7,.12,.22],inter3:[3,2.6,7,-4,.14,-.18],
    gluteus:[16,10,16,-11,.24,-.15],gluteusM:[12,8,-9,11,-.31,.2],adductor:[7,10,9,-17,.16,.29],
    sartorius:[5,6,-6,27,.13,.25],rectus:[7,9,11,-5,.18,-.12],vastLat:[12,7,-12,11,.27,.14],
    vastMed:[8,7,-9,9,-.13,.14],vastInt:[9,6,14,-8,-.17,.1],bifem:[7,7,-9,15,.1,.26],
    semiT:[6,5,9,-12,.14,.08],semiM:[9,7,10,-10,.24,-.12],
    gastroM:[10,8,12,-6,.15,.21],gastroL:[9,7,-11,4,-.15,-.2],soleus:[10,9,9,7,-.16,.09],
    tibialis:[8,5,-9,16,.18,.14],fibLong:[7,4,8,20,-.13,.22],footAb:[6,4,11,-7,.21,-.13],toeExt:[5,3,4,-11,.12,-.16]
  };
  function tendonSpec(id,end){
    const p=pads[id];
    return [['depth','付着面の奥行',p[end],1,26,'mm',.1],['angle','面内の回転',p[2+end],-65,65,'°',1],
      ['skew','幅方向の偏り',Math.round(p[4+end]*100),-45,45,'%',1],
      ['fan','腱の広がり',100,55,155,'%',1],['blend','移行の長さ',65,20,100,'%',1],
      ['lift','骨面からの立ち上がり',100,40,170,'%',1]];
  }
  function tendonPlans(p,id,edit){
    return [0,1].map(i=>({type:'tendon',name:i?'停止':'起始',params:values(tendonSpec(id,i),edit[i])}));
  }

  // Collect just the local triangles. All operations below are on the final
  // transformed parent mesh, including the extra rim and facet triangles.
  function vicinity(g,o,radius,anchor=true){
    const pos=g.attributes.position,idx=g.index.array,rr=radius*radius;
    const verts=[],tris=[],keys=new Map(),t=new T.Triangle(),hit=new V(),tmp=new V();
    const normal=new V();let best=Infinity,nearest;
    function local(i){
      if(!keys.has(i)){keys.set(i,verts.length);verts.push(new V().fromBufferAttribute(pos,i))}
      return keys.get(i);
    }
    const p=pos.array;
    for(let j=0;j<idx.length;j+=3){
      const k=idx[j]*3;
      if((p[k]-o.x)**2+(p[k+1]-o.y)**2+(p[k+2]-o.z)**2>rr)continue;
      const a=local(idx[j]),b=local(idx[j+1]),c=local(idx[j+2]);
      if(!anchor){tris.push([a,b,c]);continue}
      t.set(verts[a],verts[b],verts[c]);
      t.closestPointToPoint(o,tmp);
      const d=o.distanceToSquared(tmp);
      if(d<best){
        best=d;nearest=tris.length;hit.copy(tmp);
        t.getNormal(normal);
      }
      tris.push([a,b,c]);
    }
    if(anchor)check(best<1e-6,'骨面に付着点がありません。');
    return {verts,tris,normal,nearest,hit};
  }
  function splitNear(vic,diam,half){
    let {verts,tris}=vic;
    // Conforming midpoint refinement, before clipping by the footprint.
    for(let pass=0;pass<5;pass++){
      const cuts=new Map(),out=[];
      const cut=(i,j)=>{
        const key=Math.min(i,j)*1e7+Math.max(i,j);
        if(cuts.has(key))return cuts.get(key);
        const len=verts[i].distanceTo(verts[j]);
        if(len<Math.max(half*.58,diam*.047))return -1;
        const m=verts[i].clone().lerp(verts[j],.5);
        if(m.distanceToSquared(vic.hit)>(diam+len)**2)return -1;
        cuts.set(key,verts.length);verts.push(m);return verts.length-1;
      };
      for(const [a,b,c] of tris){
        const m=cut(a,b),q=cut(b,c),r=cut(c,a);
        if(m<0&&q<0&&r<0)out.push([a,b,c]);
        else if(q<0&&r<0)out.push([a,m,c],[m,b,c]);
        else if(r<0&&m<0)out.push([b,q,a],[q,c,a]);
        else if(m<0&&q<0)out.push([c,r,b],[r,a,b]);
        else if(m<0)out.push([c,r,q],[r,a,b],[r,b,q]);
        else if(q<0)out.push([a,m,r],[m,b,c],[m,c,r]);
        else if(r<0)out.push([b,q,m],[q,c,a],[q,a,m]);
        else out.push([a,m,r],[b,q,m],[c,r,q],[m,q,r]);
      }
      tris=out;
      if(!cuts.size)break;
    }
    vic.tris=tris;
  }

  // The contact patch is cut *from* the bone triangles. Barycentric edge
  // intersections and shared vertices retain the actual surface, even when
  // the footprint straddles a ridge. A second nearby bone wall is not included.
  function cutPatch(vic,ux,uy,normal,a,b,skew,n){
    const {verts,tris,hit}=vic,v=new V(),pts=[],faces=[],map=new Map();
    const s=verts.map(p=>{
      v.subVectors(p,hit);
      const u=v.dot(ux)/a,y=v.dot(uy)/b,z=v.dot(normal)/Math.min(a,b);
      return u*u+(y/(1+skew*Math.max(-1,Math.min(1,u))))**2+.75*z*z-1;
    });
    function add(i,j=i){
      if(j<i)[i,j]=[j,i];
      const k=i*1e7+j;
      if(!map.has(k)){
        const t=i===j?0:s[i]/(s[i]-s[j]);
        map.set(k,pts.length);pts.push(verts[i].clone().lerp(verts[j],t));
      }
      return map.get(k);
    }
    // A connected patch can still fold back into a foramen. Do not wrap
    // the footprint around the lip and capture an inward-facing wall.
    const edge1=new V(),edge2=new V();
    for(let k=0;k<tris.length;k++){
      const t=tris[k],poly=[];
      if(edge1.subVectors(verts[t[1]],verts[t[0]]).cross(
        edge2.subVectors(verts[t[2]],verts[t[0]])).dot(normal)<=0)continue;
      for(let i=0;i<3;i++){
        const l=t[i],r=t[(i+1)%3];
        if(s[l]<0)poly.push(add(l));
        if((s[l]<0)!==(s[r]<0))poly.push(add(l,r));
      }
      for(let i=2;i<poly.length;i++){
        faces.push([poly[0],poly[i-1],poly[i]]);
      }
    }
    if(!faces.length)return;
    const tri=new T.Triangle(),near=new V(),neighbors=new Map();
    let start,best=Infinity;
    for(let i=0;i<faces.length;i++){
      const [a,b,c]=faces[i];
      tri.set(pts[a],pts[b],pts[c]);tri.closestPointToPoint(hit,near);
      const d=near.distanceToSquared(hit);
      if(d<best){best=d;start=i}
      for(let j=0;j<3;j++)neighbors.set(faces[i][j]*1e7+faces[i][(j+1)%3],i);
    }
    if(best>1e-10)return;
    const used=new Set([start]),next=new Map();
    for(const i of used)for(let j=0;j<3;j++){
      const l=faces[i][j],r=faces[i][(j+1)%3],k=neighbors.get(r*1e7+l);
      if(k==null)next.set(l,r);else used.add(k);
    }
    if(next.size<3)return;
    const loop=[next.keys().next().value];
    for(let k=1;k<next.size;k++)loop.push(next.get(loop.at(-1)));
    if(next.get(loop.at(-1))!==loop[0]||new Set(loop).size!==next.size)return;
    const part=Array.from(used,i=>faces[i]),corners=new Set(part.flat());
    if(corners.size*2-part.length-loop.length!==2)return;
    // Split the anchor triangle (or both neighbours on a shared edge).
    const old=part[0],weights=new V();
    tri.set(...old.map(i=>pts[i]));tri.getBarycoord(hit,weights);
    let center=old.find((_,i)=>weights.getComponent(i)>1-1e-7);
    if(center==null){
      center=pts.length;pts.push(hit.clone());
      const edge=old.findIndex((_,i)=>weights.getComponent(i)<1e-7);
      if(edge<0)part.splice(0,1,[old[0],old[1],center],[old[1],old[2],center],[old[2],old[0],center]);
      else{
        const l=old[(edge+1)%3],r=old[(edge+2)%3];
        if(loop.includes(l)&&loop.includes(r)&&next.get(l)===r)return;
        for(let i=part.length-1;i>=0;i--){
          const f=part[i];if(!f.includes(l)||!f.includes(r))continue;
          const j=f.findIndex(q=>q!==l&&q!==r);
          part.splice(i,1,[f[j],f[(j+1)%3],center],[f[j],center,f[(j+2)%3]]);
        }
      }
    }
    if(loop.includes(center))return;
    // Enough rim samples for the swept tendon; preserve every original corner.
    while(loop.length<n*2){
      let k=0,max=0;
      for(let j=0;j<loop.length;j++){
        const d=pts[loop[j]].distanceToSquared(pts[loop[(j+1)%loop.length]]);
        if(d>max){k=j;max=d}
      }
      const l=loop[k],r=loop[(k+1)%loop.length],c=pts.length;
      const j=part.findIndex(f=>f.includes(l)&&f.includes(r));
      if(j<0)return;
      const z=part[j].find(id=>id!==l&&id!==r);
      pts.push(pts[l].clone().lerp(pts[r],.5));
      loop.splice(k+1,0,c);part.splice(j,1,[l,c,z],[c,r,z]);
    }
    let area=0;
    for(const f of part){
      tri.set(...f.map(j=>pts[j]));area+=tri.getArea();
    }
    const all=[...new Set(part.flat())],ids=new Map(all.map((v,i)=>[v,i]));
    return {points:all.map(i=>pts[i].clone().sub(hit).toArray()),loop:loop.map(i=>ids.get(i)),
      faces:part.flat().map(i=>ids.get(i)),center:ids.get(center),area};
  }

  function footprint(row,bone,end,config,side){
    const ring=row.rings.at(-end),center=ring.center,n=row.sides;
    const {depth,angle,skew}=config;
    const a=ring.w*.5,b=depth*.5,r=Math.max(a,b);
    const vic=vicinity(bone,center,r*1.9+12),normal=vic.normal.clone();
    const sign=end?-1:1,z=normal.clone().multiplyScalar(sign);
    const tangent=ring.x.clone().cross(ring.y);
    const q=new T.Quaternion().setFromUnitVectors(tangent,z);
    const ux=ring.x.clone().applyQuaternion(q).applyAxisAngle(z,angle*side*pi/180).normalize();
    const uy=z.clone().cross(ux).normalize();
    splitNear(vic,r*1.32,Math.min(a,b));
    let patch,scale=1;
    for(let i=0;i<12&&!patch;i++){
      patch=cutPatch(vic,ux,uy,normal,a*scale,b*scale,skew*.01,n);
      if(!patch){
        scale*=.81;
        if(i===3||i===7)splitNear(vic,r*scale,Math.min(a,b)*scale);
      }
    }
    check(patch,'付着面を切り出せません。付着位置か幅を調整してください。');
    const {points,loop}=patch;
    if(end)loop.reverse();
    const uv=loop.map(i=>{
      const d=new V(...points[i]);
      return new V(d.dot(ux)/a,d.dot(uy)/b,0);
    });
    let first=0;
    for(let i=1;i<loop.length;i++)if(uv[i].x-.8*Math.abs(uv[i].y)>uv[first].x-.8*Math.abs(uv[first].y))first=i;
    loop.push(...loop.splice(0,first));uv.push(...uv.splice(0,first));
    const arc=[0];
    for(let i=0;i<loop.length;i++)arc.push(arc.at(-1)+uv[i].distanceTo(uv[(i+1)%loop.length]));
    const slots=[];
    for(let j=0;j<n;j++){
      let k=j?slots[j-1]+1:0;
      while(k<loop.length-n+j&&(arc[k]+arc[k+1])*.5<arc.at(-1)*j/n)k++;
      slots.push(k);
    }
    const span=k=>Math.max(...uv.map(p=>p[k]))-Math.min(...uv.map(p=>p[k]));
    return {...patch,normal:normal.toArray(),x:ux.toArray(),y:uy.toArray(),scale,slots,width:span('x')*a,depth:span('y')*b};
  }
  // Ray heights in the local attachment plane. Only the outer-facing
  // triangles participate. The hash keeps the ring-to-bone query local.
  function cortex(g,center,x,y,normal,radius){
    const grid=new Map(),step=Math.max(1,radius/11);
    const {verts,tris}=vicinity(g,center,radius+6,false);
    const project=p=>({u:p.dot(x),v:p.dot(y),z:p.dot(normal)});
    const uv=verts.map(p=>project(p.sub(center)));
    const cell=a=>Math.floor(a/step),sign=x.clone().cross(y).dot(normal);
    for(const [i,j,k] of tris){
      const a=uv[i],b=uv[j],c=uv[k];
      const u=b.u-a.u,v=b.v-a.v,w=c.u-a.u,h=c.v-a.v,det=u*h-v*w;
      if(det*sign<1e-10)continue;
      const tri={a,u,v,w,h,det,z:b.z-a.z,t:c.z-a.z};
      for(let m=cell(Math.min(a.u,b.u,c.u));m<=cell(Math.max(a.u,b.u,c.u));m++)
        for(let n=cell(Math.min(a.v,b.v,c.v));n<=cell(Math.max(a.v,b.v,c.v));n++){
          const key=m*1000+n;
          if(!grid.has(key))grid.set(key,[]);
          grid.get(key).push(tri);
        }
    }
    return p=>{
      const q=project(p),items=grid.get(cell(q.u)*1000+cell(q.v));
      let depth=-Infinity;
      if(items)for(const {a,u,v,w,h,det,z,t} of items){
        const m=q.u-a.u,n=q.v-a.v,s=(m*h-n*w)/det,r=(n*u-m*v)/det;
        if(s>=-1e-7&&r>=-1e-7&&s+r<=1.0000001)depth=Math.max(depth,a.z+s*z+r*t-q.z);
      }
      return depth;
    };
  }
  function tendons(row,source,bones){
    const {rings,muscle:m,sides:n,mesh}=row,pos=mesh.attributes.position;
    const patches=[0,1].map(i=>bones?footprint(row,bones[i],i,source.endsPlan[i].params,source.side):source.footprints[i]);
    row.ends=patches.map((foot,i)=>{
      const ring=rings.at(-i),center=ring.center;
      const {fan,lift,blend}=source.endsPlan[i].params,x=new V(...foot.x),y=new V(...foot.y),normal=new V(...foot.normal);
      const stations=i?m.dist:m.prox,run=Math.max(.01,stations*blend*.01);
      const height=Math.min(run*.64,Math.max(foot.depth*.7,Math.min(foot.width*.45,stations*.46)))*lift*.01;
      const collar=foot.slots.map(k=>new V(...foot.points[foot.loop[k]]));
      for(let k=0;k<n;k++){
        const p=collar[k].clone().add(center);
        pos.setXYZ(ring.start+k,p.x,p.y,p.z);
      }
      // Ease from the non-circular surface boundary into a rotated tendon.
      // The centre initially departs along the outward cortical normal.
      const span=Math.max(foot.width,foot.depth);
      const surface=bones&&cortex(bones[i],center,x,y,normal,Math.min(stations*.7,28)+span*.86+3);
      const frame=(a,b)=>new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(a,b,a.clone().cross(b)));
      const from=frame(x,y),stations3=[];
      for(let k=1;k<rings.length;k++){
        const r=rings[i?rings.length-1-k:k],dist=(i?1-r.t:r.t)*row.length;
        if(dist>=stations-1e-7)break;
        const t=Math.min(1,dist/run),s=t*t*(3-2*t),h=Math.sin(pi*dist/stations);
        const old=r.center.clone();
        const reach=center.clone().addScaledVector(normal,height*(1-Math.exp(-4*t)));
        const offset=old.clone().sub(center),away=offset.dot(normal);
        reach.addScaledVector(offset.addScaledVector(normal,-away),s*.72);
        r.center.lerpVectors(reach,old,s);
        const grow=1+h*(fan*.01-1);
        // Interpolate the orientation separately to avoid flattening a
        // cross section as the tendon turns away from its attachment.
        const rot=from.clone().slerp(frame(r.x,r.y),s).multiply(from.clone().invert());
        const dir=r.center.clone().sub(center),pts=[];
        let clearance=0;
        for(let j=0;j<n;j++){
          const a=j*2*pi/n;
          const target=x.clone().multiplyScalar(r.w*.5*Math.cos(a)).addScaledVector(y,r.h*.5*Math.sin(a));
          const v=collar[j].clone().lerp(target,s).multiplyScalar(grow).applyQuaternion(rot).add(dir);
          pts.push(v);
          if(surface&&dist<=Math.min(stations*.7,28))
            clearance=Math.max(clearance,surface(v)+Math.min(.15,dist*.11));
        }
        r.w*=grow;r.h*=grow;
        stations3.push({r,pts,u:dist/stations,clearance:Math.min(clearance,span*.7+dist*.8)});
      }
      // Carry a smooth clearance envelope through the neighbouring rings,
      // with a fixed footprint and an unchanged myotendinous junction.
      if(bones)foot.knots=stations3.map(({u})=>u);
      if(bones)foot.shifts=stations3.map(({u})=>{
        const fade=u<=.47?1:Math.cos((u-.47)*pi/.53*.5)**2;
        return fade*Math.max(0,...stations3.map(({clearance,u:t})=>
          clearance*Math.exp(-(((u-t)/.20)**2))*Math.min(1,u/t)));
      });
      stations3.forEach(({r,pts},k)=>{
        // Imported sweeps may have additional stations after editing a path.
        const u=stations3[k].u,j=foot.knots.findIndex(t=>t>=u);
        const a=j<0?foot.knots.length:j;
        const s=foot.knots[a-1]??0,t=foot.knots[a]??1;
        const shift=((foot.shifts[a-1]??0)*(t-u)+(foot.shifts[a]??0)*(u-s))/(t-s);
        check(Number.isFinite(shift),'腱の離隔量を確認してください。');
        r.center.addScaledVector(normal,shift);
        for(let j=0;j<n;j++){
          const v=pts[j].add(center).addScaledVector(normal,shift);
          pos.setXYZ(r.start+j,v.x,v.y,v.z);
        }
      });
      return {center:center.clone(),x,y,normal,w:foot.width*.5,h:foot.depth*.5,foot};
    });
    m.recipe.footprints=patches;
    m.recipe.contacts=row.ends.map(({foot,center})=>[n/2,0].map(i=>new V(...foot.points[foot.loop[foot.slots[i]]]).add(center).toArray()));
    m.sweep=mesh;
    row.mesh=envelope(row,0,rings.length-1);
  }
  // Sew every clipped edge to the sweep. Additional boundary vertices split the
  // adjacent strip without T-junctions. The same cap is used on exported shells.
  function envelope(row,start,end){
    const {rings,muscle:m,sides:n}=row,mesh=m.sweep,attr=mesh.attributes.position;
    const pos=Array.from(attr.array.slice(3*start*n,3*(end+1)*n));
    const col=Array.from(mesh.attributes.color.array.slice(3*start*n,3*(end+1)*n));
    const ix=[];
    for(let j=start;j<end;j++){
      if(!j||j===rings.length-2)continue;
      for(let i=j*n*6;i<(j+1)*n*6;i++)ix.push(mesh.index.array[i]-start*n);
    }
    const add=p=>{pos.push(...p);col.push(1,.95,.83);return pos.length/3-1};
    for(let i=0;i<2;i++){
      const k=i?end:start,r=rings[k],offset=(k-start)*n;
      if(k!==0&&k!==rings.length-1){
        for(let j=0;j<n;j++){
          const l=offset+j,b=offset+(j+1)%n;
          ix.push(-1-i,i?l:b,i?b:l);
        }
        continue;
      }
      const {foot:f,center}=row.ends[i],{loop,slots}=f,ids=new Int32Array(f.points.length).fill(-99);
      ids[f.center]=-1-i;
      for(let j=0;j<n;j++)ids[loop[slots[j]]]=offset+j;
      for(let j=0;j<f.points.length;j++)if(ids[j]===-99)ids[j]=add(new V(...f.points[j]).add(center).toArray());
      for(let j=0;j<f.faces.length;j+=3)ix.push(ids[f.faces[j]],ids[f.faces[j+2]],ids[f.faces[j+1]]);
      // Forward around the positive station axis for the origin, reverse at insertion.
      const push=(a,b,c)=>i?ix.push(a,c,b):ix.push(a,b,c);
      for(let j=0;j<n;j++){
        const l=slots[j],h=slots[j+1]??loop.length,mid=Math.round((l+h)/2);
        const a=offset+j+(i?-n:n),b=offset+(j+1)%n+(i?-n:n);
        for(let s=l;s<h;s++)push(ids[loop[s]],ids[loop[(s+1)%loop.length]],s<mid?a:b);
        push(ids[loop[mid%loop.length]],b,a);
      }
    }
    const list=[add(rings[start].center.toArray()),add(rings[end].center.toArray())];
    for(let j=0;j<ix.length;j++)if(ix[j]<0)ix[j]=list[-ix[j]-1];
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));
    g.setIndex(ix);g.computeVertexNormals();g.computeBoundingBox();return g;
  }
  S.ends={design,shape,orient,profiles,boneSpec,tendonSpec,tendons,envelope};
})(AltSolid,THREE,AltCAD);
