// Construction notes and design dimensions for the adult study model.
// Canonical frame: +x lateral (mirror for right), +y superior, +z anterior.
(function(S,C){
  'use strict';
  const rad=Math.PI/180;
  function boneDesign(p,id,v,settings={}){
    C.check(settings&&typeof settings==='object'&&!Array.isArray(settings),'骨形状の設定を確認してください。');
    const params={},specs=[],ops=[],marks=[];
    const side=p.side==='R'?-1:1,points=p.path;
    let origin=[0,0,0],step=3;
    const control=(key,name,def,min,max,unit='mm',inc=1)=>{
      const value=Object.hasOwn(settings,key)?settings[key]:def;
      C.check(Number.isFinite(value)&&value>=min&&value<=max,p.name+'の「'+name+'」は '+min+'〜'+max+' '+unit+' です。');
      specs.push([key,name,def,min,max,unit,inc]);params[key]=value;return value;
    };
    function frame(at,res){origin=at;step=res}
    const mark=(name,x,y,z)=>marks.push({name,point:[x,y,z]});
    function span(a,b,k=2,cut=0){ops.push([cut,k,...a,...b])}
    const bulb=(x,y,z,rx,ry,rz,k=2)=>span([x,y,z,rx,ry,rz],[x,y,z,rx,ry,rz],k);
    const carve=(x,y,z,rx,ry,rz,k=1)=>span([x,y,z,rx,ry,rz],[x,y,z,rx,ry,rz],k,1);
    function path(list,k=2){
      for(let i=1;i<list.length;i++)span(list[i-1],list[i],k);
    }
    const lengthTitle={femur:'大腿長の補正',humerus:'上腕長の補正',radius:'前腕長の補正',tibia:'下腿長の補正'};
    if(lengthTitle[id])control('lengthOffset',lengthTitle[id],0,-40,40);
    const H=v.torso,W=v.shoulders/2,Q=v.chest/2,R=v.depth/2,P=v.hips/2;
    if(id==='femur'){
      const L=v.thigh;
      const r=control('headDia','骨頭径',46,32,60)/2;
      const neck=control('neckLen','頸部長',57,42,73);
      const angle=control('incline','頸体角',128,112,147,'°')*rad;
      const torsion=control('version','前捻角',13,-12,40,'°')*rad;
      const n=control('neckDia','頸部径',28,20,38)/2;
      const g=control('trochanter','大転子の高さ',29,15,44);
      const lt=control('lesser','小転子の張出し',12,4,20);
      const w=control('shaftDia','骨幹幅',27,19,37)/2;
      const d=control('shaftAP','骨幹厚',29,20,39)/2;
      const bow=control('anterior','前弯量',14,0,32);
      const ca=control('condyles','両顆の中心間',41,31,53)/2;
      const cd=control('condyleDepth','顆の前後径',57,42,72)/2;
      const pit=control('notch','顆間窩幅',16,8,26)/2;
      const x=neck*Math.sin(angle)*Math.cos(torsion),y=neck*Math.cos(angle),z=-neck*Math.sin(angle)*Math.sin(torsion);
      const end=-9;
      frame([0,0,0],3.65);
      bulb(0,0,0,r,r,r,2);
      span([7,-5,z*.2,n*.85,n*.87,n*.83],[x,y,z,n+3,n+4,n],5);
      span([x+7,y+g-10,z-2,12,12,14],[x+1,y-17,z,20,24,22],6);
      bulb(x-lt,y-27,z-10,11,13,10,4);
      const start=[x,y-22,z,18,22,17];
      const shaft=[start];
      for(let i=1;i<=6;i++){
        const t=i/6,mid=Math.sin(t*Math.PI);
        shaft.push([x+(end-x)*t,start[1]+(-L+55-start[1])*t,z*(1-t)+bow*mid,
          w*(1.16-.18*mid),19,d*(1.11-.11*mid)]);
      }
      path(shaft,3);
      const lower=shaft.at(-1);
      span(lower,[end,-L+26,1,29,21,22],5);
      for(const s of [-1,1]){
        span([end+s*ca*.73,-L+25,1,16,17,21],[end+s*ca,-L+12,-4,17,16,cd],4);
        bulb(end+s*(ca+7),-L+21,-1,11,11,15,4);
      }
      bulb(end,-L+15,16,25,16,13,4);
      carve(end,-L+4,-19,pit,23,23,2);
      carve(end,-L+15,35,8,19,10,2);
      mark('骨頭',0,0,0);mark('大転子',x+9,y+g-8,z);
      mark('小転子',x-lt,y-27,z-10);mark('骨幹',...shaft[3].slice(0,3));
      mark('膝蓋面',end,-L+14,27);
      mark('内側顆',end-ca,-L+12,-4);mark('外側顆',end+ca,-L+12,-4);
    }else if(id==='humerus'){
      const L=v.arm,r=control('headDia','骨頭径',44,32,56)/2;
      const tub=control('greater','大結節の張出し',21,14,29);
      const front=control('lesser','小結節の張出し',16,9,22);
      const groove=control('groove','結節間溝幅',8,4,13)/2;
      const w=control('shaftDia','骨幹幅',21,15,30)/2;
      const delta=control('deltoid','三角筋粗面の高さ',5,1,10);
      const cond=control('epi','上顆間幅',61,49,75)/2;
      const capit=control('capitulum','小頭径',22,15,29)/2;
      const fossa=control('fossa','肘頭窩の深さ',9,4,14);
      frame([0,0,0],2.9);
      bulb(-4,0,-2,r,r,r,3);
      span([tub-5,-6,-5,11,14,14],[tub-8,-37,0,8,15,10],4);
      bulb(2,-13,front,10,14,10,4);
      path([[8,-21,0,17,19,16],[6,-L*.28,2,w+2,19,w+2],
        [4,-L*.5,4,w,17,w],[0,-L*.78,0,w+1,17,w-1],[0,-L+25,-1,21,16,11]],4);
      span([w+4,-L*.37,1,4,9,7],[w+delta,-L*.5,1,4,11,6],3);
      for(const s of [-1,1])span([0,-L+25,0,13,14,10],[s*(cond-7),-L+12,-2,7,9,10],3);
      bulb(14,-L+5,4,capit,capit,capit,3);
      span([-17,-L+5,0,6,11,15],[-2,-L+5,0,6,9,13],3);
      bulb(-4,-L+4,0,5,11,14,2);
      carve(-5,-L+21,-20+fossa,10,9,10,2);
      span([11,-5,16,groove,6,6],[12,-36,12,groove*.73,4,5],1,1);
      mark('骨頭',-10,3,-2);mark('大結節',tub,-6,-5);mark('三角筋粗面',w+delta,-L*.5,1);
      mark('肘頭窩',-5,-L+21,-10+fossa);
      mark('上腕骨小頭',14,-L+5,4);mark('滑車',-10,-L+5,0);
    }else if(id==='radius'||id==='ulna'){
      const radius=id==='radius',L=v.fore;
      const w=control('shaftDia','骨幹幅',radius?13:14,9,20)/2;
      const bow=control('bowing','骨間側の弯曲',radius?8:4,0,16);
      const tip=control('styloid','茎状突起長',8,3,14);
      frame([0,0,0],2.45);
      if(radius){
        const r=control('headDia','橈骨頭径',21,15,27)/2;
        const tub=control('tuberosity','粗面の張出し',5,2,10);
        const end=control('distal','手根面幅',32,22,42)/2;
        span([14,-7,3,r,5,r],[14,-14,3,r*.95,4,r],2);
        path([[14,-13,3,6,9,6],[16,-L*.17,3,7,11,7],[14+bow,-L*.48,1,w,13,w],
          [15,-L*.8,1,w+2,11,w+2],[13,-L+9,1,end,10,12]],2);
        bulb(14-tub,-L*.16,5,5,9,6,3);
        span([13+end-6,-L+12,1,6,7,7],[13+end-4,-L-tip+3,0,4,4,5],2);
        carve(14,2,3,r*.82,6,r*.82);
        mark('手根関節面',13,-L,1);
        mark('橈骨頭',14,-7,3);mark('橈骨粗面',14-tub,-L*.16,5);mark('茎状突起',13+end-4,-L-tip+3,0);
      }else{
        const ole=control('olecranon','肘頭高',15,8,21);
        const notch=control('notch','滑車切痕径',24,16,29)/2;
        const cor=control('coronoid','鉤状突起長',15,9,23);
        path([[-11,ole-8,-14,11,9,9],[-12,-18,-8,13,15,14],[-12,-L*.25,-4,w+2,12,w+2],
          [-11-bow,-L*.55,-5,w,14,w],[-14,-L+12,-2,5.7,10,6]],2);
        bulb(-14,-L+9,-2,9,8,9);
        span([-13,-L+10,0,5,6,6],[-19,-L-tip+5,0,3,5,4]);
        span([-11,-20,-3,11,12,12],[-11,-14,cor-4,10,7,6]);
        carve(-11,0,4,18,notch,notch+2,1);
        mark('滑車切痕',-11,-notch,2);mark('茎状突起',-19,-L-tip+5,0);
        mark('肘頭',-11,ole-6,-14);mark('鉤状突起',-11,-14,cor-4);mark('尺骨頭',-14,-L+9,-2);
      }
    }else if(id==='tibia'||id==='fibula'){
      const L=v.shin;
      frame([0,0,0],id==='tibia'?3.35:2.45);
      const dia=control('shaftDia','骨幹幅',id==='tibia'?24:12,id==='tibia'?16:8,id==='tibia'?32:17)/2;
      const end=control('ankle',id==='tibia'?'内果長':'外果長',id==='tibia'?12:18,7,25);
      if(id==='tibia'){
        const plat=control('plateau','上端幅',71,55,84);
        const tub=control('tuberosity','脛骨粗面の張出し',9,3,15);
        const crest=control('crest','前縁の高さ',6,2,11);
        for(const s of [-1,1]){
          bulb(-9+s*plat*.235,-16,0,plat*.264,12,23,4);
          bulb(-9+s*4,-6,-2,4,5,6,1);
        }
        path([[-9,-19,1,30,15,19],[-9,-L*.18,4,dia+4,26,dia+5],
          [-7,-L*.53,0,dia,25,dia+1],[-6,-L*.82,0,dia-1,24,dia],
          [-5,-L+11,-2,20,13,17]],4);
        bulb(-9,-L*.125,16+tub,10,15,7,4);
        span([-9,-L*.16,dia+crest+3,6,14,8],[-6,-L*.73,dia+crest-5,4,14,7],3);
        span([-18,-L+15,0,8,9,11],[-20,-L-end+4,1,6,6,9],3);
        mark('内側顆',-9-plat*.235,-16,0);mark('外側顆',-9+plat*.235,-16,0);
        mark('下関節面',-3,-L,-2);
        mark('脛骨粗面',-9,-L*.125,16+tub);mark('内果',-20,-L-end,0);
      }else{
        const top=control('headDia','腓骨頭径',20,14,25)/2;
        const gap=control('offset','骨幹の外弯',5,0,12);
        bulb(26,-31,-5,top,top*1.3,top);
        path([[26,-33,-5,7,9,8],[23+gap,-L*.4,-7,dia,10,dia],
          [21,-L*.8,-7,dia-1,9,dia],[21,-L-end+11,0,9,12,11]]);
        mark('外果関節面',14,-L-end+14,0);
        mark('腓骨頭',26,-31,-5);mark('外果',21,-L-end,0);
      }
    }else if(id==='pelvis'){
      frame([0,0,0],3.4);
      const flare=control('ilium','腸骨翼の張出し',45,24,64);
      const top=control('crest','腸骨稜高',122,96,145);
      const sheet=control('plate','腸骨翼の厚さ',15,10,25)/2;
      const cup=control('acetabulum','寛骨臼径',52,40,62)/2;
      const socket=control('cupDepth','寛骨臼の深さ',19,9,26);
      const hole=control('hole','閉鎖孔幅',39,25,47)/2;
      const tall=control('holeHeight','閉鎖孔高',35,22,40)/2;
      const pub=control('pubis','恥骨の前方位置',64,48,81);
      const seat=control('ischium','坐骨結節の下方位置',73,61,91);
      const x=P-17;
      // Fan from the acetabular column to the iliac crest.
      const rim=[];
      for(let j=0;j<=14;j++){
        const t=j/14,theta=t*Math.PI;
        const end=[42+(P+flare-42)*Math.sin(theta*.76),top-35+35*Math.sin(theta),-54+89*t];
        rim.push([...end,10,11,11]);
        span([x-6,22,-5+16*(t-.5),17,19,16],[...end,sheet,15,16],5);
      }
      path(rim,4);
      bulb(x,0,-1,30,39,32,6);
      span([42,top-36,-50,14,22,20],[x-9,12,-12,19,25,19],6);
      path([[x,-9,-4,18,25,20],[P*.67,-seat+6,0,19,15,21],
        [P*.34,-seat+13,pub*.71,12,11,16],[7,-37,pub,9,17,14]],5);
      span([x,-7,10,19,17,17],[8,-23,pub,10,13,13],5);
      span([8,-34,pub,8,17,14],[P*.56,-39,pub*.46,26,32,22],4);
      bulb(P*.43,-41,pub*.56,34,25,24,5);
      // Cup opens laterally. The obturator aperture passes obliquely through both cortices.
      carve(x+30+cup-socket,.2,3,cup,cup,cup,2);
      span([P*.48-35,-40,pub*.52-35,hole,tall,hole],[P*.48+35,-40,pub*.52+35,hole,tall,hole],2,1);
      mark('腸骨稜',...rim[8].slice(0,3));mark('寛骨臼',P,0,5);mark('坐骨結節',P*.67,-seat,0);
      mark('恥骨',8,-29,pub);mark('閉鎖孔',P*.48,-40,pub*.52);
    }else if(/^(Lumb|C|T)\d+$/.test(id)){
      const neck=id.startsWith('C'),lumbar=id.startsWith('Lumb'),atlas=id==='C1';
      const h=points[0][1]-points[1][1];
      const half=control('body',atlas?'前弓幅':'椎体幅',atlas?24:neck?23:lumbar?47:34,neck?19:27,neck?33:56)/2;
      const height=control('height',atlas?'前弓高':'椎体高',100,75,117,'%')*.005*h;
      const hw=control('canalWidth','椎孔幅',neck?22:lumbar?21:17,12,26)/2;
      const hz=control('canalDepth','椎孔前後径',atlas?29:neck?16:15,12,atlas?34:21)/2;
      const tp=control('transverse','横突起の全幅',atlas?76:neck?55:lumbar?79:68,neck?48:57,94)/2;
      const sp=atlas?0:control('spinous','棘突起長',neck?14:lumbar?27:34,8,45);
      const z=points[0][2],dy=neck?1.65:2.1;
      frame([0,(points[0][1]+points[1][1])*.5,z],dy);
      if(atlas)bulb(0,0,hz+2,half,height,5,2);
      else span([0,-height*.5,hz+8,half,height*.51,neck?9:14],[0,height*.5,hz+8,half,height*.51,neck?9:14],2);
      for(const s of [-1,1]){
        path([[s*(hw+3),0,hz+5,6,height*.77,6],[s*(hw+4),0,-2,6,height*.9,8],[s*5,0,-hz-4,6,height*.54,5]],2);
        span([s*(hw+3),0,-2,7,height*.68,7],[s*(tp-4),2,neck?0:-10,5,4,6],2);
        bulb(s*(hw+5),height*.45,-4,6,5,6,1.5);
      }
      bulb(0,0,-hz-3,11,5,5,2);
      if(sp){
        const drop=control('drop','棘突起の下傾',neck?5:lumbar?6:15,0,23);
        span([0,0,-hz-4,6,6,6],[0,-drop,-hz-sp,4,lumbar?8:4,5],2);
        mark('棘突起',0,-drop,-hz-sp);
      }
      if(id==='C2'){
        const dens=control('dens','歯突起高',13,8,18);
        span([0,height*.5,hz+5,6,6,6],[0,height+dens-4,hz+5,4,5,5],2);
        mark('歯突起',0,height+dens,hz+5);
      }
      span([0,-28,0,hw,4,hz],[0,28,0,hw,4,hz],1,1);
      if(neck){
        const r=control('lateralHole','横突孔径',6,4,8)/2;
        for(const s of [-1,1])span([s*(hw+8),-18,0,r,3,r],[s*(hw+8),18,0,r,3,r],.5,1);
      }
      mark(atlas?'前弓':'椎体',0,0,hz+8);mark('椎孔',0,0,0);mark('横突起',tp-4,0,-6);
    }else if(id==='sacrum'){
      const width=control('ala','仙骨翼の幅',108,88,128);
      const holes=control('holes','仙骨孔径',10,7,13)/2;
      const bow=control('curve','仙骨の弯曲',17,6,25);
      frame([0,0,0],2.3);
      const line=[];
      for(let i=0;i<=5;i++){
        const u=i/5;
        line.push([0,88-90*u,-42-bow*4*u*(1-u),width*(.5-.37*u),12,19-11*u]);
      }
      path(line,4);
      for(let j=0;j<4;j++)for(const s of [-1,1]){
        const x=s*(25-j*4)*width/108,y=75-j*19;
        span([x,y,-95,holes,holes,6],[x,y,-15,holes,holes,6],1,1);
      }
      mark('仙骨底',0,99,-42);
      mark('仙骨翼',40,85,-42);mark('仙骨尖',0,-2,-42);
    }else if(id==='scapula'){
      const width=control('bladeW','肩甲骨体の幅',103,82,129);
      const height=control('bladeH','下角までの高さ',151,113,183);
      const thick=control('blade','肩甲骨体の厚さ',10,7,17)/2;
      const spine=control('spine','肩甲棘の高さ',19,9,28);
      const ac=control('acromion','肩峰の張出し',21,11,32);
      const cor=control('coracoid','烏口突起長',39,22,52);
      const glenoid=control('glenoid','関節窩の高さ',35,27,44);
      frame([W-24,H,-10],2.45);
      const originX=-width*.93,innerZ=-R*.95;
      for(let j=0;j<=8;j++){
        const t=j/8;
        span([-16,-13,-22,12,15,10],[originX+13*t,-13-height*.85*t,innerZ-5*Math.sin(t*Math.PI),12,15,thick],4);
      }
      path([[originX,-32,innerZ,10,11,thick],[-34,-32,-62,12,10,8],[-11,-6,-14,16,17,20]],4);
      span([originX,-36,innerZ-5,7,7,8],[-22,-19,-56-spine,10,9,spine],3);
      path([[-25,-18,-54,13,11,17],[0,17,-38,11,9,12],[ac,28,-4,12,7,14]],3);
      path([[-14,3,-14,10,9,12],[-23,11,cor-19,7,7,11],[-9,4,cor-10,8,6,9]],2);
      bulb(-3,0,3,13,glenoid*.5,17,3);
      carve(24,0,10,23,23,23,1);
      mark('肩峰',ac,28,-4);mark('烏口突起',-9,4,cor-10);mark('関節窩',2,0,8);
      mark('肩甲棘',-34,-26,-60-spine);mark('下角',originX+13,-height,innerZ);
    }else if(id==='jaw'){
      const half=control('ramus','下顎枝間幅',102,80,128)/2;
      const ht=control('height','下顎枝高',57,42,72);
      const chin=control('chin','オトガイ突出',89,75,105);
      const thick=control('thickness','下顎体の厚さ',16,12,24)/2;
      const notch=control('notch','下顎切痕幅',20,12,26);
      frame([0,0,0],2.1);
      for(const s of [-1,1]){
        // Lingual support under the permanent arch, continuous into the ramus.
        path([[0,-6,chin+1,10,8,6],[s*15,-6,chin-3,9,8,7],[s*26,-4,74,8,8,8],
          [s*30,0,58,8,10,10],[s*31,2,40,8,10,10],[s*(half-4),2,31,7,9,10]],3);
        // Taper the chin and rise along the oblique line to the angle.
        path([[0,-13,chin-4,14,12,thick],[s*17,-12,chin-8,12,11,thick],
          [s*30,-10,chin-19,9,10,thick+2],[s*(half-9),-6,44,thick*.87,10,15],
          [s*(half-3),1,28,thick*.84,11,12],[s*half,ht-34,22,thick*.7,16,15],
          [s*half,ht-15,15,5,8,7]],5);
        span([0,-7,chin-5,11,8,thick*.8],[s*22,-6,chin-13,9,8,thick*.86],3);
        span([s*21,-7,chin-12,8,9,thick],[s*(half-7),1,38,6,9,17],4);
        span([s*half,1,32,6,9,13],[s*half,ht-35,33,6,12,11],3);
        bulb(s*half,ht-12,16,10,6,7);
        span([s*half,ht-34,34,6,10,10],[s*(half-4),ht-12,16+notch,3,5,5],2);
      }
      mark('筋突起',half-4,ht-12,16+notch);
      mark('下顎頭',half,ht-12,16);mark('下顎角',half,1,28);mark('オトガイ',0,-13,chin);
    }else if(id==='frontal'){
      const width=control('forehead','前頭部幅',148,128,168);
      const arch=control('brow','眉弓の突出',9,4,16);
      const orbit=control('socket','眼窩上縁幅',43,33,50)/2;
      frame([0,0,0],2.9);
      bulb(0,125,-1,width/2,76,94);
      bulb(0,111,50,65,27,39,5);
      for(const s of [-1,1]){
        path([[s*7,98,81,11,10,arch],[s*27,99,79,10,9,arch+2],
          [s*49,95,69,10,10,arch],[s*56,90,57,8,10,11]],3);
      }
      carve(0,121,-7,width*.418,64,87,1);
      carve(0,118,-191,380,360,197,2);
      carve(0,42,12,110,55,125,2);
      for(const s of [-1,1]){
        span([s*25,98,69,21,9,14],[s*32,89,29,20,8,18],3);
        span([s*32,73,29,orbit*.76,17,12],[s*32,74,84,orbit,24,18],2,1);
      }
      mark('眉弓',24,101,90);mark('前頭鱗',0,153,83);mark('眼窩上縁',38,97,82);
    }else if(id==='parietal'||id==='occipital'){
      const back=id==='occipital';
      const x=control('breadth',back?'後頭幅':'頭頂幅',back?142:156,127,175)/2;
      const r=control('wall','骨壁の厚さ',8,6,14);
      const height=back?control('height','後頭骨の高さ',161,147,175):control('dome','頭頂の高さ',202,188,216);
      frame([0,0,0],3.1);
      if(back){
        const hole=control('foramen','大後頭孔幅',33,26,40)/2;
        const ry=(height-11)/2;
        bulb(0,11+ry,-26,x,ry,83);
        bulb(0,21,-28,55,16,47,3);
        carve(0,12+ry,-26,x-r,ry-r,83-r,1);
        carve(0,134,180,358,200,209,2);
        span([0,-28,-24,hole,8,20],[0,54,-24,hole,8,20],1,1);
        mark('左後頭顆',hole+10,6,-21);mark('右後頭顆',-hole-10,6,-21);
        mark('大後頭孔',0,14,-24);mark('外後頭隆起',0,78,-108);mark('上項線',36,66,-94);
      }else{
        bulb(0,118,-10,x,height-118,96);
        carve(0,118,-10,x-r,height-118-r,96-r,.6);
        span([-90,10,0,90,800,800],[-90,260,0,90,800,800],.5,1);
        carve(0,-187,0,350,277,400,1);
        carve(0,108,329,400,337,306,1);
        mark('頭頂結節',x*.93,135,-37);mark('矢状縁',0,height,-12);mark('側頭線',x*.97,134,5);
      }
    }else if(id==='sternum'){
      const head=control('manubrium','胸骨柄幅',48,32,64);
      const body=control('bodyW','胸骨体幅',30,21,39);
      const notch=control('jugular','頸切痕の深さ',6,2,11);
      const tip=control('xiphoid','剣状突起長',33,15,48);
      frame([0,H,0],2.8);
      path([[0,7,R*.72,head*.5,9,9],[0,-32,R*.82,head*.36,13,9],
        [0,-H*.29,R,body/2,15,8],[0,-H*.29-tip,R*.95,4,6,4]],3);
      carve(0,25-notch,R*.72,11,11,26);
      mark('頸切痕',0,14-notch,R*.72);mark('剣状突起',0,-H*.29-tip,R*.95);
      mark('左鎖骨切痕',head*.36,12,R*.72);mark('右鎖骨切痕',-head*.36,12,R*.72);
    }else if(id==='patella'){
      const w=control('baseWidth','膝蓋骨底幅',41,31,54);
      const length=control('length','膝蓋骨高',47,34,60);
      const ridge=control('keel','関節面稜の高さ',5,2,10);
      frame([-8,0,36],1.7);
      span([0,length*.22,1,w/2,length*.27,10],[0,-length*.39,1,6,length*.12,5],3);
      span([0,12,-ridge,6,7,7],[0,-10,-ridge,4,6,6],2);
      mark('後面の関節稜',0,3,-ridge-6);
      mark('膝蓋骨底',0,length*.42,0);mark('膝蓋骨尖',0,-length*.47,1);
    }
    let detail;
    if(ops.length){
      const multiplier=p.frame==='skull'?v.head/100:1;
      if(multiplier!==1){
        for(const op of ops)for(let j=1;j<op.length;j++)op[j]*=multiplier;
        marks.forEach(m=>m.point=m.point.map(x=>x*multiplier));
        step*=multiplier;
      }
      // Principal dimensions live in the solid recipe. A local scale remains
      // independent of the original station drawing and the global bone factor.
      control('wide','左右幅の倍率',100,70,135,'%');
      control('thick','前後厚の倍率',100,70,135,'%');
      if(['humerus','radius','ulna','femur','fibula','tibia'].includes(id)){
        control('bend','骨幹の外側変位',0,-15,15);
        control('depthBend','骨幹の前後変位',0,-15,15);
        control('turn','遠位端のねじれ',0,-28,28,'°');
      }
    }else{
      const rib=id.startsWith('rib'),phalanx=/^(finger|toe)/.test(id);
      const compact=/^(carp|tars)/.test(id);
      const max=Math.max(...p.base.flatMap(a=>a.slice(1)));
      const bend=Math.max(.4,Math.round(max*(compact?.14:.32)*10)/10);
      if(rib){
        const fall=control('fall','肋骨角の下がり',0,-14,18);
        const spread=control('spread','外側の張出し',0,-15,19);
        const taper=control('flare','前端の広がり',100,60,145,'%');
        for(let i=1;i<points.length-1;i++){
          const u=Math.sin(i*Math.PI/(points.length-1));
          points[i][0]+=u*spread*side;points[i][1]-=u*fall;
        }
        p.profile.at(-1)[1]*=taper/100;
      }
      if(id==='clavicle'){
        points[1][2]+=control('medial','内側の前弯',0,-15,18);
        points[2][2]-=control('lateral','外側の後弯',0,-15,18);
      }
      if(phalanx){
        control('segment','骨長の倍率',100,65,140,'%');
        const root=control('proximal','近位端の幅',100,70,135,'%');
        const tip=control('distal','遠位端の幅',100,65,140,'%');
        for(const a of p.profile)a[1]*=1+(root/100-1)*Math.max(0,1-3*a[0])+(tip/100-1)*Math.max(0,3*a[0]-2);
      }
      control('wide',rib?'肋骨の幅倍率':'断面の幅倍率',100,60,150,'%');
      control('thick','断面の厚さ倍率',100,60,150,'%');
      control('bend','幅方向の反り',0,-bend,bend,'mm',.1);
      control('depthBend','厚さ方向の反り',0,-bend,bend,'mm',.1);
      control('turn','終端のねじれ',0,-65,65,'°');
      control('full','断面の角張り',compact?3.6:phalanx?2.45:rib?2.6:2,1.4,5,'',.1);
      control('ridge','三角断面の強さ',phalanx?7:0,-20,20,'%');
      detail=S.detailBone(p,id,v,{control,mark,span,path,bulb,carve,side});
      origin=detail.origin;
      step=detail.step;
      detail.round=compact?3.6:phalanx?2.45:rib?2.6:2;
      C.check(ops.length>0&&marks.length>0,'骨の作図定義がありません。'+id);
    }
    C.check(Object.keys(settings).every(k=>Object.hasOwn(params,k)),'この骨にない形状パラメータです。');
    p.shapeSpecs=specs;
    origin[0]*=side;
    const holes=id==='sacrum'?8:/^C\d+$/.test(id)?3:
      /^(Lumb|T)\d+$/.test(id)||id==='pelvis'||id==='occipital'?1:0;
    p.sculpt={params,origin,side,marks,detail,widthSide:p.axis[0]?side:1,reference:p.base,
      field:{ops,step,holes:detail?.holes??holes}};
  }
  S.boneDesign=boneDesign;
})(AltSolid,AltCAD);
