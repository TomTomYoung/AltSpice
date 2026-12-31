// AltSpice anatomy study. Adult topology, illustrative drafting dimensions in mm.
// The input document contains independent controls and local drawing overrides only.
(function (S,C) {
  'use strict';
  const {check}=C, X=[1,0,0], Y=[0,1,0], Z=[0,0,1];
  const specs = [
    ['arm','上腕長',300,220,390],['fore','前腕長',245,180,325],
    ['thigh','大腿長',430,340,535],['shin','下腿長',405,310,505],
    ['shoulders','両肩の中心間',360,290,460],['hips','股関節の中心間',182,145,235],
    ['torso','股関節から肩',490,410,610],['chest','胸郭の幅',285,225,340],
    ['depth','胸郭の奥行',194,150,235],['neck','肩から頭蓋底',116,86,152],
    ['head','頭部の倍率',100,85,115,'%'],['hand','手の倍率',100,75,125,'%'],
    ['foot','足の倍率',100,75,125,'%'],['bone','骨の断面倍率',100,75,125,'%'],
    ['muscle','筋の断面倍率',100,55,150,'%']
  ];
  const pose = [['turn','頭部の回旋',0,-65,65,'°'],['twist','体幹の回旋',0,-32,32,'°']];
  const paired = [['raise','肩の外転',12,0,105],['swing','肩の屈曲',0,-30,95],
    ['elbow','肘の屈曲',0,0,130],['wrist','手首の屈曲',0,-50,60],
    ['hip','股関節の屈曲',0,-20,95],['knee','膝の屈曲',0,0,125],['ankle','足首の背屈',0,-35,25]];
  for (const [side,label] of [['L','左'],['R','右']])
    for(const [key,title,value,min,max] of paired) pose.push([side+key,label+title,value,min,max,'°']);
  // Common cranial stations in the unscaled skull frame. A single change
  // reshapes both sides of a suture before applying per-bone corrections.
  const skull=[
    ['crown','頭頂の平坦化',12,0,17],['slope','額の後退量',14,3,22],
    ['temple','側頭窩の深さ',10,3,14],['eminence','頭頂結節の突出',3,0,8],
    ['rear','後頭部の張出し',9,0,19],['nape','項部の絞り',15,3,22],
    ['inion','外後頭隆起',5,0,9]
  ];
  // Assign by anatomical function rather than the tree's skeletal region.
  // These ratios scale belly diameters. Individual drawings stay in mm.
  const areas=[
    ['pec','胸','pec pecTop serratus0 serratus1 serratus2 serratus3'],
    ['shoulder','肩','deltoid deltoidA deltoidP'],
    ['arm','腕・手','biceps bicepsShort brachialis triceps tricepsLat tricepsMed brachioradialis pronator flexR flexU extR extU inter0 inter1 inter2 inter3'],
    ['back','背中','trap trapLow lat erector'],
    ['core','腹','abs oblique'],
    ['seat','殿部','gluteus gluteusM'],
    ['leg','脚・足','adductor sartorius rectus vastLat vastMed vastInt bifem semiT semiM gastroM gastroL soleus tibialis fibLong footAb toeExt'],
    ['neck','首・顎','masseter scm splenius']
  ];
  const byMuscle=new Map(areas.flatMap(([key,,ids])=>ids.split(' ').map(id=>[id,key])));
  const layers=[['fat','皮下脂肪',12,0,65,'mm'],['belly','腹への配分',100,45,190,'%'],
    ['hip','腰・殿部',100,45,180,'%'],['limb','腕・脚',100,45,180,'%'],['skin','皮膚厚',2,1,5,'mm']];
  const bodyDefaults=()=>({linked:true,regions:Object.fromEntries(areas.map(([k])=>[k,{L:100,R:100}])),
    ...Object.fromEntries(layers.map(([k,,def])=>[k,def]))});
  function bodySettings(doc){
    if(doc.physique===undefined)return bodyDefaults();
    const q=doc.physique;
    check(q&&typeof q.linked==='boolean'&&q.regions&&typeof q.regions==='object','体型の設定を確認してください。');
    for(const [key,title,,lo,hi] of layers)
      check(Number.isFinite(q[key])&&q[key]>=lo&&q[key]<=hi,title+'の範囲を確認してください。');
    for(const [key,title] of areas)for(const side of ['L','R']){
      const v=q.regions[key]?.[side];
      check(Number.isFinite(v)&&v>=55&&v<=175,title+'の倍率は55〜175%です。');
    }
    return q;
  }
  function regionScale(q,key,side,val){
    check(['L','R'].includes(side)&&areas.some(([k])=>k===key));
    q.regions[key][side]=val;
    if(q.linked)q.regions[key][side==='L'?'R':'L']=val;
  }
  // Nominal standing height from the shared joint spacings and standard head.
  const height=v=>v.thigh+v.shin+v.torso+v.neck+76*v.foot/100+171*v.head/100;
  const lengths=['thigh','shin','torso','neck','arm','fore','foot','hand','head'];
  function setHeight(v,cm,initial=v){
    for(const k of lengths)v[k]=initial[k];
    const target=cm*10,ratio=target/height(v);
    for(const [key,,,lo,hi] of specs)if(lengths.includes(key)){
      const factor=key==='head'?1+(ratio-1)*.42:ratio;
      v[key]=Math.min(hi,Math.max(lo,Math.round(v[key]*factor)));
    }
    for(const key of ['torso','thigh','shin','neck']){
      const [,,,lo,hi]=specs.find(([k])=>k===key);
      v[key]=Math.min(hi,Math.max(lo,v[key]+Math.round(target-height(v))));
    }
  }
  // Templates are design examples. No anthropometric or medical classification.
  const presets=[
    ['standard','標準',null,{},{}],
    ['tall','高身長',191,{shoulders:389,hips:192,chest:303,depth:204},{}],
    ['short','低身長',151,{shoulders:330,hips:168,chest:262,depth:175, bone:94,muscle:94},{fat:10}],
    ['slim','細身',null,{shoulders:339,hips:169,chest:258,depth:174,muscle:84},{fat:5}],
    ['athletic','筋肉質',null,{shoulders:397,chest:308,depth:214,bone:104},{fat:7},[148,143,145,142,123,126,129,116]],
    ['heavy','肥満',null,{shoulders:385,hips:200,chest:301,depth:213},{fat:52,belly:147,hip:124,limb:115}]
  ];
  function preset(doc,id){
    const item=presets.find(([k])=>k===id);
    check(item,'体型の見本を選択してください。');
    const [,,cm,frame,cover,muscles]=item;
    for(const [k,,val] of specs)doc.values[k]=val;
    if(cm)setHeight(doc.values,cm);
    Object.assign(doc.values,frame);
    const q=doc.physique=Object.assign(bodyDefaults(),cover);
    if(muscles)areas.forEach(([k],i)=>regionScale(q,k,'L',muscles[i]));
  }
  // Extra channels are optional in pre-motion design files.
  const motionPose=[
    ['lean','上体の前傾',0,-18,50,'°'],['nod','頭部の前傾',0,-45,45,'°'],
    ['pivot','骨盤の回旋',0,-48,48,'°'],['riseY','骨盤の上下',0,-1100,650,'mm'],
    ['travelZ','骨盤の前後',0,-1150,650,'mm'],['grip','手の握り',0,0,100,'%'],
    ...['L','R'].flatMap(s=>[[s+'yaw',(s==='L'?'左':'右')+'腕の旋回',0,-115,115,'°'],
      [s+'step',(s==='L'?'左':'右')+'股の旋回',0,-48,48,'°']])
  ];
  // Piecewise rigid phalanges. The base segment remains in the palm.
  function handPath(doc,v,side,digit){
    const hand=v.hand/100,sign=side==='L'?1:-1,flex=(v.grip||0)/100;
    const [x,y]=[[29,28],[19,30],[0,31],[-14,30],[-24,28]][digit];
    const dx=[.45,.106,0,-.13,-.22][digit];
    let point=[sign*x*hand,-y*hand,0];
    return S.digitLengths[0][digit].map((l,j)=>{
      const id=side+'finger'+digit+'_'+j;
      l*=(doc.edits[id]?.shape?.segment??100)/100;
      const a=flex*(digit?[0,77,160,214]:[23,61,102])[j]*Math.PI/180;
      const vector=digit?[sign*dx*(1-.85*flex),-Math.cos(a),-Math.sin(a)]:
        [sign*(dx-flex*[.36,1.18,1.38][j]),-Math.cos(a)*(1-.42*flex),.23*(1-flex)-Math.sin(a)*(1-.55*flex)];
      const pos=t=>point.map((p,k)=>p+hand*t*vector[k]);
      const pair=[point,pos(l-.6)];point=pos(l);
      return pair;
    });
  }
  const textile={style:'form',softness:100,tension:100,hem:100,flare:100};
  function tissue(doc){
    const t={...textile,...doc.tissue};
    check(['form','sport','dress'].includes(t.style),'外皮の種類を確認してください。');
    for(const [k,min,max] of [['softness',30,180],['tension',40,180],['hem',78,120],['flare',40,175]])
      check(Number.isFinite(t[k])&&t[k]>=min&&t[k]<=max,'皮膚・衣服の値を確認してください。');
    return t;
  }
  const physique={tissue,areas,layers,defaults:bodyDefaults,settings:bodySettings,regionScale,height,setHeight,presets,preset};
  const defaults=()=>({format:'AltSpice-Anatomy-1',
    values:Object.fromEntries([...specs,...pose,...skull,...S.teeth.motion].map(([k,,v])=>[k,v])), edits:{}});
  const spindle=[[0,.12],[.08,.3],[.23,.78],[.46,1],[.64,.91],[.83,.43],[.94,.18],[1,.12]];
  const ovoid=[[0,.12],[.09,.58],[.29,.92],[.5,1],[.71,.92],[.91,.58],[1,.12]];
  const shaft=[[0,.42],[.05,1],[.14,.73],[.32,.47],[.66,.43],[.86,.64],[.95,.99],[1,.56]];
  const taper=[[0,.35],[.09,.85],[.25,1],[.5,.77],[.7,.37],[.87,.16],[1,.12]];
  function design(doc){
    check(doc?.format==='AltSpice-Anatomy-1' && doc.values && doc.edits &&
      typeof doc.edits==='object' && !Array.isArray(doc.edits),'人体設計の JSON を選択してください。');
    const body=bodySettings(doc);tissue(doc);
    check(doc.values.stool===undefined||[0,1].includes(doc.values.stool),'腰掛けの設定を確認してください。');
    const v=doc.values, frames=[], parts=[],vault={};
    for(const [key,title,def,lo,hi] of skull){
      const value=Object.hasOwn(v,key)?v[key]:def;
      check(Number.isFinite(value)&&value>=lo&&value<=hi,title+' は '+lo+'〜'+hi+' mm です。');
      vault[key]=value;
    }
    for(const [key,name,,min,max] of motionPose)
      check(v[key]===undefined||Number.isFinite(v[key])&&v[key]>=min&&v[key]<=max,name+' の値を確認してください。');
    for(const [key,name,,min,max] of [...specs,...pose])
      check(Number.isFinite(v[key]) && v[key]>=min && v[key]<=max,name+' は '+min+'〜'+max+' です。');
    const {torso:H,arm:A,fore:F,thigh:D,shin:B,neck:N}=v,
      W=v.shoulders/2,P=v.hips/2,Q=v.chest/2,R=v.depth/2,head=v.head/100,hand=v.hand/100,foot=v.foot/100;
    const frame=(id,parent,origin,rotation,label)=>frames.push({id,parent,origin,rotation,label});
    const local=(frame,...point)=>({frame,point});
    const on=(on,t,angle)=>({on,t,angle});
    const scale=(pr,w,h)=>pr.map(([t,x,y=x])=>[t,w*x,h*y]);
    let region='脊柱', side='', label='', dimensions=v;
    function add(kind,id,name,frame,path,profile,axis=X,detail=1){
      const key=side+id, edit=Object.hasOwn(doc.edits,key)?doc.edits[key]:{};
      check(edit && typeof edit==='object','断面設定を確認してください。');
      const ratio=(kind==='bone'?v.bone:v.muscle)/100;
      const base=profile.map(row=>row.map(n=>+n.toFixed(5)));
      const drawing=edit.profile??base;
      check(Array.isArray(drawing)&&drawing.length<=40 && drawing.every(p=>Array.isArray(p)&&
        p.length===3 && p.every(Number.isFinite) && p[1]>=.01 && p[2]>=.01 && Math.max(p[1],p[2])<=450),
        '断面の幅と厚さは 0.01〜450 mm です。');
      if(edit.anchors!=null){
        check(kind==='muscle' && Array.isArray(edit.anchors) && edit.anchors.length===2);
        edit.anchors.forEach((a,i)=>{
          const p=path[i?path.length-1:0];
          check(Number.isFinite(a.t)&&a.t>=0&&a.t<=1 && Number.isFinite(a.angle)&&Math.abs(a.angle)<=360 &&
            typeof a.on==='string','筋の付着位置を確認してください。');
          Object.assign(p,{on:a.on,t:a.t,angle:a.angle});
        });
      }
      if(edit.guides!=null){
        check(kind==='muscle' && Array.isArray(edit.guides) && edit.guides.length===path.length-2);
        edit.guides.forEach((offset,i)=>{
          check(Array.isArray(offset)&&offset.length===3&&offset.every(x=>Number.isFinite(x)&&Math.abs(x)<=200));
          const g=path[i+1];
          g.point=g.point.map((x,k)=>x+offset[k]);
        });
      }
      const color=kind==='bone'?'#f5e6c7':(parts.length%2?'#c34a41':'#de6454');
      parts.push({id:key,name:label+name,region,kind,side,frame,path,axis,base,drawing,
        profile:scale(drawing,ratio,ratio),sides:[12,16,24][detail],steps:[6,16,28][detail],
        finish:{color,metal:0,gloss:.27}});
      if(kind==='bone'){
        const part=parts.at(-1);
        S.boneDesign(part,id,dimensions,edit.shape);
        if(frame==='skull'&&['frontal','parietal','occipital','temporal'].includes(id))
          part.sculpt.vault={...vault,scale:head};
        if(frame==='skull'&&['nasal','maxilla','zygomatic','jaw'].includes(id))
          part.sculpt.face={part:id,scale:head};
      }
      else {
        check(!edit.shape,'骨の寸法には骨ノードを指定してください。');
        const part=parts.at(-1),area=byMuscle.get(id);
        check(area,'筋の部位が未設定です　'+id);
        S.muscleDesign(part,id,edit);
        part.area=area;
        const bulk=body.regions[area][side]/100;
        if(bulk!==1)part.muscle.bulk=bulk;
      }
      S.ends.design(parts.at(-1),id,edit.ends);
    }
    const bone=(id,name,frame,path,w,h,pr=shaft,axis=X,detail=1)=>
      add('bone',id,name,frame,path,scale(pr,w,h),axis,detail);
    const oval=(id,name,f,x,y,z,w,h,d,detail=0)=>
      bone(id,name,f,[[x,y+h/2,z],[x,y-h/2,z]],w,d,ovoid,X,detail);
    const muscle=(id,name,f,path,w,h,pr=spindle,axis=X)=>
      add('muscle',id,name,f,path,scale(pr,w,h),axis,1);

    frame('root',null,[0,D+B+76*foot+(v.riseY||0),v.travelZ||0],[0,v.pivot||0,0],'骨盤基準');
    frame('body','root',[0,0,0],[v.lean||0,v.twist,0],'体幹');
    frame('skull','body',[0,H+N-19*head,0],[v.nod||0,v.turn,0],'頭蓋底');
    bone('sacrum','仙骨','root',[[0,98,-45],[0,41,-61],[0,-7,-51]],106,42,
      [[0,.85],[.15,1],[.57,.65],[1,.22]]);
    bone('coccyx','尾骨','root',[[0,-5,-51],[0,-22,-43],[0,-32,-28]],22,15,[[0,1],[1,.3]]);
    // Vertebral centres are shared with the posterior ends of the ribs.
    const level=i=>100+(.39*H-100)*i/5;
    const thorax=i=>H-(i-1)*(.61*H/12);
    const back=i=>-R*(.52+.23*Math.sin((i-1)*Math.PI/11));
    function vertebra(id,name,_frame,x,y,z,w,h,d){
      bone(id,name,'body',[[x,y+h/2,z],[x,y-h/2,z]],w,d,
        [[0,.79,.82],[.09,.9,.94],[.33,.83,.91],[.55,1.32,1.1],[.72,.89,.91],[.93,.98,.94],[1,.85,.84]],X,0);
    }
    for(let i=1;i<=5;i++)
      vertebra('Lumb'+i,'第'+i+'腰椎','body',0,(level(6-i)+level(5-i))/2,-43+9*Math.sin(i*.72),
        57-i, .94*(level(1)-100),50);
    for(let i=1;i<=12;i++) vertebra('T'+i,'第'+i+'胸椎','body',0,thorax(i)-.024*H,back(i),
      43+.7*i,.048*H,42);
    for(let i=1;i<=7;i++) vertebra('C'+i,'第'+i+'頸椎','body',0,H+N*(7.5-i)/7,
      -22-(i/7)**3*(.52*R-22),39,.135*N,35);
    region='胸郭';
    bone('sternum','胸骨','body',[[0,H+15,R*.72],[0,H-55,R*.89],[0,H-.32*H,R],[0,H-.38*H,R*.97]],
      1,1,[[0,40,18],[.1,49,21],[.28,26,16],[.7,32,16],[.88,30,14],[1,6,8]]);
    region='頭頸部';
    const cranial=(id,name,x,y,z,w,h,d)=>oval(id,name,'skull',...[x,y,z,w,h,d].map(n=>n*head),1);
    const skullPlate=(id,name,path,pr)=>bone(id,name,'skull',path.map(p=>p.map(x=>x*head)),head,head,pr,X,2);
    skullPlate('frontal','前頭骨',[[0,201,-7],[0,163,25],[0,123,42],[0,91,50]],
      [[0,13,9],[.095,81,43],[.25,124,80],[.57,150,107],[.88,138,95],[1,119,84]]);
    cranial('occipital','後頭骨',0,84,-54,142,151,100);
    cranial('sphenoid','蝶形骨',0,70,3,122,48,55);
    cranial('ethmoid','篩骨',0,75,51,23,37,53);
    cranial('vomer','鋤骨',0,39,54,4,36,45);
    bone('jaw','下顎骨','skull',[[ -54,43,14],[-49,-3,36],[-30,-9,69],[0,-10,85],
      [30,-9,69],[49,-3,36],[54,43,14]].map(p=>p.map(x=>x*head)),18*head,25*head,
      [[0,1],[.22,.9],[.5,1.24],[.78,.9],[1,1]],X,2);
    bone('hyoid','舌骨','body',[[-18,H+N-38,23],[0,H+N-42,45],[18,H+N-38,23]],7,6,[[0,.5],[.5,1],[1,.5]],Y);
    for(const s of [1,-1]){
      side=s===1?'L':'R'; label=s===1?'左 ':'右 ';
      const k=side, id=t=>k+t;
      // The paired forearm and lower leg share their proximal and distal frames.
      const adjust=key=>doc.edits[id(key)]?.shape?.lengthOffset??0;
      const A=v.arm+adjust('humerus'), F=v.fore+adjust('radius');
      const D=v.thigh+adjust('femur'), B=v.shin+adjust('tibia');
      dimensions={...v,arm:A,fore:F,thigh:D,shin:B};
      const upper=id('upper'), lower=id('lower'), palm=id('palm'), fem=id('thigh'), shin=id('shin'), sole=id('sole');
      frame(upper,'body',[s*W,H,0],[-v[k+'swing'],v[k+'yaw']||0,s*v[k+'raise']],label+'肩');
      frame(lower,upper,[0,-A,0],[-v[k+'elbow'],0,0],label+'肘');
      frame(palm,lower,[0,-F,0],[-v[k+'wrist'],0,0],label+'手首');
      frame(fem,'root',[s*P,0,0],[-v[k+'hip'],v[k+'step']||0,0],label+'股関節');
      frame(shin,fem,[0,-D,0],[v[k+'knee'],0,0],label+'膝');
      frame(sole,shin,[0,-B,0],[-v[k+'ankle'],0,0],label+'足首');
      region='頭頸部';
      skullPlate('parietal','頭頂骨',[[s*4,202,-8],[s*27,172,-22],[s*39,130,-25],[s*38,73,-33]],
        [[0,22,37],[.12,60,96],[.31,87,135],[.62,86,145],[.83,77,126],[1,72,93]]);
      cranial('temporal','側頭骨',s*60,67,-12,36,84,112);
      skullPlate('maxilla','上顎骨',[[s*31,55,69],[s*23,41,75],[s*15,25,75],[s*15,9,77]],
        [[0,34,29],[.16,39,42],[.55,29,37],[.86,34,45],[1,32,40]]);
      skullPlate('zygomatic','頬骨',[[s*53,94,59],[s*57,66,71],[s*49,52,71],[s*35,44,71]],
        [[0,13,27],[.32,18,30],[.63,27,41],[1,13,27]]);
      cranial('nasal','鼻骨',s*5,77,88,12,37,20);
      cranial('lacrimal','涙骨',s*14,70,74,6,24,11);
      cranial('palatine','口蓋骨',s*11,28,39,23,10,33);
      cranial('concha','下鼻甲介',s*8,46,58,7,11,23);
      cranial('malleus','ツチ骨',s*63,56,-6,3,8,3);
      cranial('incus','キヌタ骨',s*60,57,-8,4,6,3);
      cranial('stapes','アブミ骨',s*57,55,-7,3,3,2);
      region='胸郭';
      for(let i=1;i<=12;i++){
        const w=Q*[.5,.67,.79,.87,.94,.98,1,1,.97,.92,.8,.67][i-1],
          y=thorax(i)-H*.024,z=back(i);
        const path=[[s*17,y,z],[s*w*.56,y+5,-R*.88],[s*w*.91,y-11,-R*.54],[s*w,y-32,0]];
        if(i<=10){
          path.push([s*w*.8,y-52,.55*R]);
          const end=i<=7?17:17+(i-7)*Q*.16;
          path.push([s*end,H-H*(i<=7?.056*i:.392+(i-7)*.043),R*(i<=7?.73+i*.037:.97-(i-7)*.067)]);
        } else if(i===11)path.push([s*w*.91,y-55,R*.31]);
        bone('rib'+i,'第'+i+'肋骨','body',path,14,9,[[0,.82],[.17,.86],[.65,1],[1,i>=11?.3:1.07]],Y,2);
      }
      region='肩・上肢';
      bone('clavicle','鎖骨','body',[[s*13,H+7,.73*R],[s*W*.38,H+14,.79*R],
        [s*W*.76,H+20,.36*R],[s*(W-6),H+26,0]],19,22,[[0,1.25],[.46,.72],[.83,.84],[1,1.18]],Y);
      bone('scapula','肩甲骨','body',[[s*(W-14),H+19,-7],[s*(W-41),H-17,-.62*R],
        [s*Q*.64,H-58,-.96*R],[s*Q*.68,H-.3*H,-R]],1,1,
        [[0,30,18],[.18,43,22],[.41,92,15],[.54,101,12],[.83,52,10],[1,8,5]],X,2);
      bone('humerus','上腕骨',upper,[[0,14,0],[s*6,-26,0],[s*4,-A*.5,3],[0,-A,0]],1,1,
        [[0,19,21],[.055,50,48],[.13,39,36],[.25,24,24],[.55,19,19],[.8,23,18],[.93,46,30],[.97,57,33],[1,40,24]],X,2);
      bone('radius','橈骨',lower,[[s*14,-4,3],[s*16,-F*.14,4],[s*21,-F*.55,1],[s*13,-F,0]],1,1,
        [[0,20,21],[.047,21,19],[.09,13,14],[.2,15,16],[.59,13,14],[.85,21,18],[.97,31,24],[1,30,20]]);
      bone('ulna','尺骨',lower,[[-s*12,7,-12],[-s*11,-F*.17,-2],[-s*11,-F*.65,-5],[-s*14,-F,-3]],1,1,
        [[0,22,20],[.055,29,32],[.16,21,20],[.44,15,16],[.8,11,12],[.97,17,17],[1,11,12]]);
      region='手';
      ['舟状骨','月状骨','三角骨','豆状骨','大菱形骨','小菱形骨','有頭骨','有鉤骨'].forEach((name,i)=>{
        const [x,y,z,w]=[[17,9,0,18],[0,10,-1,16],[-16,10,0,16],[-19,10,10,9],
          [26,23,2,15],[11,24,-1,15],[-3,24,-2,16],[-19,23,2,16]][i];
        oval('carp'+i,'手・'+name,palm,s*x*hand,-y*hand,z*hand,w*hand,16*hand,14*hand);
      });
      region='骨盤・下肢';
      bone('pelvis','寛骨','root',[[s*P*.93,117,-37],[s*P*1.11,69,-32],[s*P,12,-8],
        [s*P*.8,-37,4],[s*P*.43,-28,49],[s*5,-18,65]],1,1,
        [[0,68,35],[.14,P*1.35,95],[.29,P,82],[.45,55,59],[.62,49,41],[.8,24,29],[1,25,31]],X,2);
      bone('femur','大腿骨',fem,[[0,10,0],[s*38,-27,0],[s*37,-67,2],[s*13,-D*.53,11],
        [-s*9,-D*.86,1],[-s*10,-D,0]],1,1,[[0,24,26],[.035,47,48],[.073,35,35],[.119,59,51],
        [.22,33,34],[.49,26,27],[.78,30,29],[.92,54,49],[.967,75,65],[1,58,53]],Z,2);
      oval('patella','膝蓋骨',shin,-s*8,0,36,39,46,20,1);
      bone('tibia','脛骨',shin,[[-s*9,-3,2],[-s*8,-55,6],[-s*6,-B*.56,0],[-s*6,-B,-1]],1,1,
        [[0,65,44],[.04,66,48],[.13,43,35],[.3,29,30],[.67,22,23],[.88,27,27],[.98,42,36],[1,34,27]],X,2);
      bone('fibula','腓骨',shin,[[s*26,-22,-4],[s*23,-B*.24,-6],[s*21,-B*.74,-5],[s*20,-B-10,0]],20,19);
      region='足';
      ['距骨','踵骨','舟状骨','立方骨','内側楔状骨','中間楔状骨','外側楔状骨'].forEach((name,i)=>{
        const [x,y,z,w,h,d]=[[0,-16,3,47,39,62],[1,-48,-7,49,56,98],[-10,-25,51,41,32,39],
          [23,-40,54,31,34,51],[-24,-36,81,22,35,38],[-4,-35,80,19,30,29],[11,-36,79,18,30,31]][i];
        oval('tars'+i,'足・'+name,sole,s*x*foot,y*foot,z*foot,w*foot,h*foot,d*foot,1);
      });
      for(let i=0;i<5;i++){
        const digit='第'+(i+1), names=i?['基節骨','中節骨','末節骨']:['基節骨','末節骨'];
        for(const isHand of [true,false]){
          region=isHand?'手':'足';
          const size=isHand?hand:foot;
          const lengths=S.digitLengths[isHand?0:1][i];
          const origin=isHand?[[29,28],[19,30],[0,31],[-14,30],[-24,28]][i]:
            [[-25,94],[-7,90],[8,87],[20,76],[31,62]][i];
          const dx=(isHand?[.45,.106,0,-.13,-.22]:[-.098,-.036,.011,.072,.126])[i];
          const point=t=>[s*(origin[0]+dx*t)*size,
            (isHand?-origin[1]-t:-39-25*Math.min(1,t/67))*size,
            (isHand?(i===0?.23*t:0):origin[1]+t)*size];
          const fingers=isHand&&v.grip?handPath(doc,v,k,i):null;
          let len=0;
          lengths.forEach((l,j)=>{
            const diam=(isHand?14:i?15:23)*size*(1-j*.13);
            const phalanx=(isHand?'finger':'toe')+i+'_'+j;
            l*=(doc.edits[id(phalanx)]?.shape?.segment??100)/100;
            bone(phalanx,region+'・'+digit+(j?names[j-1]:isHand?'中手骨':'中足骨'),
              isHand?palm:sole,fingers?fingers[j]:[point(len),point(len+l-.6)],diam,diam,shaft,X,0);
            len+=l;
          });
        }
      }

      // Bone surface angles refer to the transported section frame, never world coordinates.
      const a=(key,t,angle)=>on(id(key),t,angle);
      const bilateral=angle=>s===1?angle:180-angle;
      const outer=s===1?0:180, inner=180-outer;
      const trunk=(x,y,z)=>local('body',s*x,y,z);
      const arm=(x,u,z)=>local(upper,s*x,-u*A,z);
      const forearm=(x,u,z)=>local(lower,s*x,-u*F,z);
      const leg=(x,u,z)=>local(fem,s*x,-u*D,z);
      const calf=(x,u,z)=>local(shin,s*x,-u*B,z);
      const fan=[[0,.56],[.16,.94],[.39,1],[.7,.65],[.92,.26],[1,.15]];
      region='頭頸部';
      muscle('masseter','咬筋','skull',[a('zygomatic',.7,outer),
        local('skull',s*56*head,29*head,49*head),on('jaw',s===1?.82:.18,0)],19,33,spindle,Z);
      muscle('scm','胸鎖乳突筋','body',[on('sternum',.03,bilateral(59)),trunk(26,H+33,42),
        trunk(43,H+N*.78,12),a('temporal',.94,outer-8*s)],20,14);
      muscle('splenius','頭板状筋','body',[on('T3',.5,-90),trunk(28,H+29,-64),
        on('occipital',.78,s===1?-38:-142)],31,17);
      region='体幹';
      muscle('trap','僧帽筋・上部','body',[on('occipital',.77,-90),trunk(39,H+53,-71),
        trunk(W*.61,H+18,-57),a('clavicle',.86,0)],62,23,spindle,Y);
      muscle('trapLow','僧帽筋・下部','body',[on('T12',.38,-90),trunk(32,H*.65,-R*1.03),
        trunk(64,H*.82,-1.1*R),a('scapula',.31,-90)],72,19);
      muscle('lat','広背筋','body',[a('pelvis',.11,-90),trunk(81,H*.39,-R*.84),
        trunk(Q*.78,H*.6,-R*.88),trunk(Q,H*.77,-47),a('humerus',.2,inner)],101,26,fan);
      muscle('erector','脊柱起立筋群','body',[on('sacrum',.49,s===1?-41:-139),
        trunk(31,H*.39,-69),trunk(33,H*.68,-R*.98),on('T2',.4,s===1?-35:-145)],30,32);
      muscle('pec','大胸筋・胸肋部','body',[on('sternum',.59,s===1?40:140),
        trunk(.42*Q,.852*H,R+12),trunk(.81*Q,.873*H,.85*R),a('humerus',.24,bilateral(77))],116,33,fan,Y);
      muscle('pecTop','大胸筋・鎖骨部','body',[a('clavicle',.23,0),trunk(Q*.66,H-21,R*.94),
        trunk(Q*.99,H-35,R*.65),a('humerus',.26,90)],50,23,spindle,Y);
      muscle('abs','腹直筋','body',[a('pelvis',.965,bilateral(75)),trunk(30,65,R*.81),
        trunk(32,H*.36,R*.92),trunk(31,H*.51,R*1.01),a('rib6',.965,0)],55,24,
        [[0,.4],[.13,.77],[.38,.96],[.41,.86],[.45,.97],[.63,1],[.66,.89],[.7,1],[.84,1],[.87,.88],[.91,1],[1,.85]]);
      muscle('oblique','外腹斜筋','body',[a('rib7',.65,0),trunk(Q*.88,H*.53,.58*R),
        trunk(Q*.73,H*.35,.64*R),a('pelvis',.17,bilateral(80))],76,29,fan,[.7,0,-s*.7]);
      for(let j=0;j<4;j++) muscle('serratus'+j,'前鋸筋・第'+(j+5)+'肋骨部','body',
        [a('rib'+(j+5),.76,0),trunk(Q*(.99+j*.025),H*(.68-.039*j),-.26*R),
          a('scapula',.65+.1*j,inner)],21,10,spindle,Y);
      region='肩・上肢';
      muscle('deltoid','三角筋・中部',upper,[a('scapula',.035,outer),arm(28,.01,-4),
        arm(41,.14,0),arm(34,.29,0),a('humerus',.49,outer)],63,36,spindle,Z);
      muscle('deltoidA','三角筋・前部',upper,[a('clavicle',.84,0),arm(7,.065,38),
        arm(23,.22,30),a('humerus',.47,s===1?25:155)],42,24);
      muscle('deltoidP','三角筋・後部',upper,[a('scapula',.4,bilateral(-83)),arm(-10,.06,-47),
        arm(21,.21,-30),a('humerus',.46,s===1?-27:-153)],47,28);
      muscle('biceps','上腕二頭筋・長頭',upper,[a('scapula',.052,90),arm(7,.045,27),
        arm(10,.27,31),arm(9,.59,38),arm(7,.86,30),a('radius',.144,inner)],30,34);
      muscle('bicepsShort','上腕二頭筋・短頭',upper,[a('scapula',.16,bilateral(82)),arm(-19,.15,25),
        arm(-14,.5,32),arm(-12,.73,29),a('radius',.144,inner)],25,32);
      muscle('brachialis','上腕筋',upper,[a('humerus',.49,90),arm(0,.76,19),
        arm(-4,.94,22),a('ulna',.115,90)],39,20);
      muscle('triceps','上腕三頭筋・長頭',upper,[a('scapula',.22,-90),arm(-12,.22,-29),
        arm(-15,.59,-27),a('ulna',.022,-90)],35,36);
      muscle('tricepsLat','上腕三頭筋・外側頭',upper,[a('humerus',.21,-90),arm(15,.41,-26),
        arm(13,.68,-25),a('ulna',.022,-90)],35,35);
      muscle('tricepsMed','上腕三頭筋・内側頭',upper,[a('humerus',.49,-90),
        arm(-2,.77,-17),a('ulna',.022,-90)],27,24);
      muscle('brachioradialis','腕橈骨筋',lower,[a('humerus',.84,outer),
        forearm(35,.13,10),forearm(33,.42,8),a('radius',.96,outer)],25,29,taper);
      muscle('pronator','円回内筋',lower,[a('humerus',.949,inner),forearm(1,.18,23),
        a('radius',.53,outer)],29,20);
      muscle('flexR','橈側手根屈筋',lower,[a('humerus',.945,inner),forearm(-3,.24,29),
        forearm(9,.6,18),a('finger1_0',.06,90)],26,23,taper);
      muscle('flexU','尺側手根屈筋',lower,[a('humerus',.96,inner),forearm(-22,.27,18),
        forearm(-21,.57,12),a('carp3',.66,90)],22,24,taper);
      muscle('extR','長橈側手根伸筋',lower,[a('humerus',.86,outer),forearm(20,.22,-17),
        forearm(17,.69,-15),a('finger1_0',.04,-90)],28,22,taper);
      muscle('extU','尺側手根伸筋',lower,[a('humerus',.957,outer),forearm(-6,.25,-25),
        forearm(-17,.67,-14),a('finger4_0',.09,-90)],28,25,taper);
      region='手';
      for (let i=0;i<4;i++) muscle('inter'+i,'第'+(i+1)+'背側骨間筋',palm,
        [a('finger'+i+'_0',.2,-90),local(palm,s*[24,9,-9,-24][i]*hand,-67*hand,-9*hand),
          a('finger'+[1,2,2,3][i]+'_1',.06,-90)],12*hand,10*hand);
      region='骨盤・下肢';
      muscle('gluteus','大殿筋',fem,[on('sacrum',.16,s===1?-42:-138),
        local('root',s*82,37,-88),leg(29,.049,-71),a('femur',.24,180)],114,68,fan);
      muscle('gluteusM','中殿筋',fem,[a('pelvis',.087,outer),leg(48,-.11,-16),
        a('femur',.12,-s*90)],74,42,fan,Z);
      muscle('adductor','長内転筋',fem,[a('pelvis',.91,bilateral(110)),leg(-42,.19,28),
        leg(-32,.37,9),a('femur',.53,s*90)],55,39);
      muscle('sartorius','縫工筋',fem,[a('pelvis',.195,bilateral(70)),leg(40,.1,51),
        leg(-2,.45,71),leg(-52,.81,27),a('tibia',.1,inner)],22,14);
      muscle('rectus','大腿直筋',fem,[a('pelvis',.27,bilateral(85)),leg(24,.18,58),
        leg(13,.42,61),leg(-4,.77,43),a('patella',.1,90)],57,44);
      muscle('vastLat','外側広筋',fem,[a('femur',.139,-s*90),leg(65,.32,24),
        leg(51,.63,32),leg(29,.85,29),a('patella',.31,outer)],69,63);
      muscle('vastMed','内側広筋',fem,[a('femur',.23,s*90),leg(-12,.44,26),
        leg(-39,.76,28),a('patella',.38,inner)],52,48,
        [[0,.2],[.26,.61],[.63,.94],[.75,1],[.93,.53],[1,.17]]);
      muscle('vastInt','中間広筋',fem,[a('femur',.2,0),leg(20,.45,32),
        leg(3,.73,23),a('patella',.12,90)],58,34);
      muscle('bifem','大腿二頭筋・長頭',fem,[a('pelvis',.57,-90),leg(34,.22,-47),
        leg(32,.59,-41),leg(30,.89,-27),a('fibula',.033,outer)],50,51);
      muscle('semiT','半腱様筋',fem,[a('pelvis',.61,-90),leg(-6,.26,-48),
        leg(-24,.63,-37),leg(-40,.96,-18),a('tibia',.11,inner)],40,46);
      muscle('semiM','半膜様筋',fem,[a('pelvis',.6,bilateral(-107)),leg(-15,.42,-27),
        leg(-39,.78,-18),a('tibia',.027,inner)],45,37);
      muscle('gastroM','腓腹筋・内側頭',shin,[a('femur',.953,s*127),
        calf(-23,.17,-50),calf(-22,.39,-53),calf(-7,.69,-36),a('tars1',.4,-90)],49,49,taper);
      muscle('gastroL','腓腹筋・外側頭',shin,[a('femur',.945,-s*127),
        calf(17,.19,-49),calf(16,.4,-48),calf(6,.69,-35),a('tars1',.4,-90)],44,44,taper);
      muscle('soleus','ヒラメ筋',shin,[a('fibula',.094,-90),calf(0,.28,-28),
        calf(-3,.55,-32),calf(0,.85,-36),a('tars1',.4,-90)],70,33);
      muscle('tibialis','前脛骨筋',shin,[a('tibia',.11,outer),calf(15,.29,24),
        calf(9,.55,17),calf(-4,.95,21),a('tars4',.45,inner)],32,33,taper);
      muscle('fibLong','長腓骨筋',shin,[a('fibula',.04,outer),calf(37,.24,-4),calf(30,.59,-3),
        calf(23,.96,-18),local(sole,s*36*foot,-58*foot,44*foot),a('toe0_0',.03,-90)],26,28,taper);
      region='足';
      muscle('footAb','母趾外転筋',sole,[a('tars1',.74,inner),
        local(sole,-s*37*foot,-59*foot,82*foot),a('toe0_1',.035,inner)],22*foot,17*foot);
      muscle('toeExt','短母趾伸筋',sole,[a('tars1',.32,outer),
        local(sole,-s*3*foot,-15*foot,78*foot),a('toe0_1',.06,90)],16*foot,12*foot);
    }
    S.bodyFEM?.validate(doc.bodyFEM,parts);
    S.teeth.add(parts,frames,doc);
    const ids=new Map(parts.map(p=>[p.id,p.kind])), names=new Map(parts.map(p=>[p.id,p.name]));
    for(const key of Object.keys(doc.edits)) check(ids.has(key),'未知の編集ノードです。');
    for(const p of parts) if(p.kind==='muscle') {
      const ends=[p.path[0],p.path.at(-1)];
      for(const end of ends)check(ids.get(end.on)==='bone','起始・停止には骨を指定してください。');
      p.attachments=ends.map(e=>names.get(e.on));
    }
    return {format:'AltSpice-Sections-1',parts,frames};
  }
  const reusable=new Map();
  function build(doc,scope,edited){
    const source=design(doc);
    const joints=[...pose,...motionPose,...S.teeth.motion];
    if(joints.some(([k,,v])=>(doc.values[k]??v)!==v)){
      const values={...doc.values};
      for(const [k,,v] of joints)values[k]=v;
      source.restFrames=design({...doc,values}).frames;
    }
    let defer;
    if(scope==='skin')defer=()=>true;
    else if(scope==='head'||scope==='headEdit'){
      const head=new Set(source.parts.filter(skullBone).map(p=>p.id));
      // Validate any displaced tendon insertions before committing a head edit.
      const touched=edited&&head.has(edited)?new Set([edited]):head;
      defer=p=>!p.tooth&&!head.has(p.id)&&!(scope==='headEdit'&&p.path.some(q=>touched.has(q.on)));
    }else if(scope==='split')defer=p=>p.kind==='muscle'&&p.side==='R';
    const result=S.buildSections(source,reusable,defer);
    return S.bite.bind({...result,source},doc);
  }
  function settings(sheet,part,kind){
    C.valid(sheet);
    const source=sheet[kind+'Sheet'], specs=kind==='tooth'?part.toothSpecs:kind==='bone'?part.shapeSpecs:part.muscleSpecs;
    // The earlier CAD form did not have the three local plate settings.
    const legacy=part.sculpt?.field?.atlas&&source?.fields?.length===specs.length-3;
    check(part.kind===kind&&source?.version===1&&source.id===part.id&&sheet.unit==='mm'&&
      Array.isArray(source.fields)&&(legacy||source.fields.length===specs.length),
      '選択した部品に対応する部品図の CAD JSON を指定してください。');
    const byId=new Map(sheet.items.map(e=>[e.id,e])),used=new Set(),result={};
    for(const [key,name,initial,lo,hi] of (legacy?specs.slice(0,-3):specs)){
      const record=source.fields.find(f=>f.key===key),e=byId.get(record?.entity);
      check(e?.k==='text'&&!used.has(e.id)&&/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(e.text.trim()),
        '図面の「'+name+'」の設定値を確認してください。');
      const value=Number(e.text);
      check(value>=lo&&value<=hi,name+' は '+lo+'〜'+hi+' です。');
      used.add(e.id);
      if(value!==initial||kind==='muscle')result[key]=value;
    }
    return result;
  }
  const readBoneSheet=(sheet,p)=>settings(sheet,p,'bone');
  function readMuscleSheet(sheet,p){
    const {start,az,end,bz,...muscle}=settings(sheet,p,'muscle'),ids=sheet.muscleSheet.parents;
    check(Array.isArray(ids)&&ids.length===2&&ids.every(k=>typeof k==='string')&&
      Number.isInteger(muscle.count),'付着先または表示束数を確認してください。');
    const anchors=[{on:ids[0],t:start/100,angle:az},{on:ids[1],t:end/100,angle:bz}];
    return {anchors,muscle};
  }
  const readToothSheet=(sheet,p)=>settings(sheet,p,'tooth');
  const skullBone=p=>p.kind==='bone'&&(p.frame==='skull'||p.id==='jaw')&&!/^(L|R)(malleus|incus|stapes)$/.test(p.id);
  S.anatomy={specs,pose,motionPose,handPath,physique,skull,skullBone,defaults,design,build,readToothSheet,readBoneSheet,readMuscleSheet};
})(AltSolid,AltCAD);
