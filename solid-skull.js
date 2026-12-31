// Parametric cranial surfaces. Signed skull axes are +X left, +Y superior, +Z anterior.
// Stored offsets are referenced to the registered neutral cross sections, in mm.
(function(S,T,C){
  'use strict';
  const definitions={
    frontal:{origin:[0,0,0],marks:[["眉弓",23,87,88],["前頭鱗",0,135,82],["眼窩上縁",35,87,78],["眉間",0,79,87],["眼窩部",24,80,54]],
      specs:[["forehead","前頭部幅",148,128,168,"mm",1],["brow","眉弓の突出",9,4,16,"mm",1],["socket","眼窩上縁幅",43,33,50,"mm",1],["wide","左右幅の倍率",100,70,135,"%",1],["thick","前後厚の倍率",100,70,135,"%",1]]},
    occipital:{origin:[0,0,0],marks:[["左後頭顆",21,22,-15],["右後頭顆",-21,22,-15],["大後頭孔",0,24,-19],["外後頭隆起",0,75,-92],["上項線",30,66,-82]],
      specs:[["breadth","後頭幅",142,127,175,"mm",1],["wall","骨壁の厚さ",8,6,14,"mm",1],["height","後頭骨の高さ",161,147,175,"mm",1],["foramen","大後頭孔幅",33,26,40,"mm",1],["wide","左右幅の倍率",100,70,135,"%",1],["thick","前後厚の倍率",100,70,135,"%",1]]},
    parietal:{origin:[0,0,0],marks:[["頭頂結節",75,118,-26],["矢状縁",0,182,-20],["側頭線",74,107,10],["頭頂角",40,150,-63]],
      specs:[["breadth","頭頂幅",156,127,175,"mm",1],["wall","骨壁の厚さ",8,6,14,"mm",1],["dome","頭頂の高さ",202,188,216,"mm",1],["wide","左右幅の倍率",100,70,135,"%",1],["thick","前後厚の倍率",100,70,135,"%",1]]},
    sphenoid:{origin:[0,70,3],marks:[["下垂体窩",0,65,26],["大翼",55,81,42],["小翼",22,81,45],["翼状突起",14,26,34],["卵円孔",25,50,22],["正円孔",18,62,37],["視神経管",13,72,40]],
      specs:[["wide","断面の幅倍率",100,60,150,"%",1],["thick","断面の厚さ倍率",100,60,150,"%",1],["bend","幅方向の反り",0,-39,39,"mm",0.1],["depthBend","厚さ方向の反り",0,-39,39,"mm",0.1],["turn","終端のねじれ",0,-65,65,"°",1],["full","断面の角張り",2,1.4,5,"",0.1],["ridge","三角断面の強さ",0,-20,20,"%",1],["ala","大翼全幅",124,108,138,"mm",0.1],["plate","翼状突起長",32,25,40,"mm",0.1],["sella","下垂体窩深さ",6,3,8,"mm",0.1],["ovale","卵円孔幅",6,5,7,"mm",0.1],["rotundum","正円孔径",5,4,6,"mm",0.1],["optic","視神経管径",5.5,4.5,6.5,"mm",0.1]]},
    ethmoid:{origin:[0,75,51],marks:[["鶏冠",-1,78,63],["篩板",4,69,59],["垂直板",1,45,66],["篩骨迷路",13,61,55]],
      specs:[["wide","断面の幅倍率",100,60,150,"%",1],["thick","断面の厚さ倍率",100,60,150,"%",1],["bend","幅方向の反り",0,-17,17,"mm",0.1],["depthBend","厚さ方向の反り",0,-17,17,"mm",0.1],["turn","終端のねじれ",0,-65,65,"°",1],["full","断面の角張り",2,1.4,5,"",0.1],["ridge","三角断面の強さ",0,-20,20,"%",1],["perp","垂直板高",32,24,39,"mm",0.1],["crista","鶏冠高",12,8,15,"mm",0.1],["cribriform","篩孔径",2,1.6,2.5,"mm",0.1],["labyrinth","篩骨迷路幅",9,7,12,"mm",0.1]]},
    vomer:{origin:[0,39,54],marks:[["鋤骨翼",5,52,36],["鼻中隔板",-1,41,55],["下縁",-1,30,58]],
      specs:[["wide","断面の幅倍率",100,60,150,"%",1],["thick","断面の厚さ倍率",100,60,150,"%",1],["bend","幅方向の反り",0,-14.4,14.4,"mm",0.1],["depthBend","厚さ方向の反り",0,-14.4,14.4,"mm",0.1],["turn","終端のねじれ",0,-65,65,"°",1],["full","断面の角張り",2,1.4,5,"",0.1],["ridge","三角断面の強さ",0,-20,20,"%",1],["ala","鋤骨翼全幅",14,10,18,"mm",0.1],["plate","骨板厚",2.6,2,3.5,"mm",0.1],["lower","下縁長",38,28,44,"mm",0.1]]},
    jaw:{origin:[0,0,0],marks:[["下顎頭",46,50,16],["筋突起",40,36,51],["下顎角",40,-18,22],["オトガイ",0,-33,89],["オトガイ孔",23,-22,77],["下顎切痕",40,26,32]],
      specs:[["ramus","下顎枝間幅",102,80,128,"mm",1],["height","下顎枝高",57,42,72,"mm",1],["chin","オトガイ突出",89,75,105,"mm",1],["thickness","下顎体の厚さ",16,12,24,"mm",1],["notch","下顎切痕幅",20,12,26,"mm",1],["wide","左右幅の倍率",100,70,135,"%",1],["thick","前後厚の倍率",100,70,135,"%",1]]},
    temporal:{origin:[60,67,-12],marks:[["外耳孔",59,49,3],["乳様突起",61,31,-19],["茎状突起",41,20,9],["頬骨突起",58,51,48],["下顎窩",46,51,16]],
      specs:[["wide","断面の幅倍率",100,60,150,"%",1],["thick","断面の厚さ倍率",100,60,150,"%",1],["bend","幅方向の反り",0,-35.8,35.8,"mm",0.1],["depthBend","厚さ方向の反り",0,-35.8,35.8,"mm",0.1],["turn","終端のねじれ",0,-65,65,"°",1],["full","断面の角張り",2,1.4,5,"",0.1],["ridge","三角断面の強さ",0,-20,20,"%",1],["mastoid","乳様突起長",22,15,29,"mm",0.1],["arch","頬骨突起長",53,45,63,"mm",0.1],["ear","外耳孔径",9,7,12,"mm",0.1],["styloid","茎状突起長",26,18,33,"mm",0.1],["fossa","下顎窩の深さ",6,3,9,"mm",0.1],["squama","鱗部高",59,49,71,"mm",0.1]]},
    maxilla:{origin:[23,32,73],marks:[["前頭突起",10,76,81],["眼窩下孔",25,38,77],["歯槽突起",16,10,84],["口蓋突起",7,21,67],["犬歯窩",22,31,78]],
      specs:[["wide","断面の幅倍率",100,60,150,"%",1],["thick","断面の厚さ倍率",100,60,150,"%",1],["bend","幅方向の反り",0,-14.4,14.4,"mm",0.1],["depthBend","厚さ方向の反り",0,-14.4,14.4,"mm",0.1],["turn","終端のねじれ",0,-65,65,"°",1],["full","断面の角張り",2,1.4,5,"",0.1],["ridge","三角断面の強さ",0,-20,20,"%",1],["frontal","前頭突起高",40,34,48,"mm",0.1],["alveolar","歯槽弓の張出し",12,7,16,"mm",0.1],["infraorbital","眼窩下孔径",5,4,6.5,"mm",0.1],["sinus","上顎洞の深さ",14,10,17,"mm",0.1],["palatal","口蓋突起厚",6,4,9,"mm",0.1]]},
    zygomatic:{origin:[44,69,65],marks:[["頬骨顔面孔",47,49,65],["側頭突起",63,44,39],["前頭突起",52,81,67],["眼窩縁",41,45,72]],
      specs:[["wide","断面の幅倍率",100,60,150,"%",1],["thick","断面の厚さ倍率",100,60,150,"%",1],["bend","幅方向の反り",0,-13.1,13.1,"mm",0.1],["depthBend","厚さ方向の反り",0,-13.1,13.1,"mm",0.1],["turn","終端のねじれ",0,-65,65,"°",1],["full","断面の角張り",2,1.4,5,"",0.1],["ridge","三角断面の強さ",0,-20,20,"%",1],["frontal","前頭突起の高さ",23,16,28,"mm",0.1],["arch","側頭突起長",29,21,38,"mm",0.1],["foramen","頬骨顔面孔径",3.5,3,5,"mm",0.1]]},
    nasal:{origin:[5,77,88],marks:[["鼻骨孔",3.5,61,96],["上縁",3,77,84],["下縁",5,48,99]],
      specs:[["wide","断面の幅倍率",100,60,150,"%",1],["thick","断面の厚さ倍率",100,60,150,"%",1],["bend","幅方向の反り",0,-6.4,6.4,"mm",0.1],["depthBend","厚さ方向の反り",0,-6.4,6.4,"mm",0.1],["turn","終端のねじれ",0,-65,65,"°",1],["full","断面の角張り",2,1.4,5,"",0.1],["ridge","三角断面の強さ",0,-20,20,"%",1],["rootW","上縁幅",8,6,10,"mm",0.1],["tipW","下縁幅",12,9,15,"mm",0.1],["dorsum","鼻背の突出",7,4,10,"mm",0.1],["foramen","鼻骨孔径",1.7,1.4,2.1,"mm",0.1]]},
    lacrimal:{origin:[14,70,74],marks:[["後涙嚢稜",14,57,72],["涙嚢溝",13,57,75],["涙骨鉤",16,44,75]],
      specs:[["wide","断面の幅倍率",100,60,150,"%",1],["thick","断面の厚さ倍率",100,60,150,"%",1],["bend","幅方向の反り",0,-3.5,3.5,"mm",0.1],["depthBend","厚さ方向の反り",0,-3.5,3.5,"mm",0.1],["turn","終端のねじれ",0,-65,65,"°",1],["full","断面の角張り",2,1.4,5,"",0.1],["ridge","三角断面の強さ",0,-20,20,"%",1],["crest","後涙嚢稜高",4,2,6,"mm",0.1],["sac","涙嚢溝幅",6,4,8,"mm",0.1],["hamulus","涙骨鉤長",4,2,6,"mm",0.1]]},
    palatine:{origin:[11,28,39],marks:[["垂直板",17,51,44],["大口蓋孔",11,21,51],["錐体突起",22,17,36]],
      specs:[["wide","断面の幅倍率",100,60,150,"%",1],["thick","断面の厚さ倍率",100,60,150,"%",1],["bend","幅方向の反り",0,-10.6,10.6,"mm",0.1],["depthBend","厚さ方向の反り",0,-10.6,10.6,"mm",0.1],["turn","終端のねじれ",0,-65,65,"°",1],["full","断面の角張り",2,1.4,5,"",0.1],["ridge","三角断面の強さ",0,-20,20,"%",1],["vertical","垂直板高",25,19,31,"mm",0.1],["horizontal","水平板の前後径",28,23,34,"mm",0.1],["palatineHole","大口蓋孔径",4,3,5,"mm",0.1],["pyramid","錐体突起長",7,4,10,"mm",0.1]]},
    concha:{origin:[8,46,58],marks:[["下鼻甲介体",7,30,63],["上顎突起",13,39,60],["涙骨突起",9,42,74]],
      specs:[["wide","断面の幅倍率",100,60,150,"%",1],["thick","断面の厚さ倍率",100,60,150,"%",1],["bend","幅方向の反り",0,-7.4,7.4,"mm",0.1],["depthBend","厚さ方向の反り",0,-7.4,7.4,"mm",0.1],["turn","終端のねじれ",0,-65,65,"°",1],["full","断面の角張り",2,1.4,5,"",0.1],["ridge","三角断面の強さ",0,-20,20,"%",1],["coil","巻き込み幅",7,5,9,"mm",0.1],["maxillary","上顎突起長",8,6,11,"mm",0.1],["lacrimal","涙骨突起高",7,4,10,"mm",0.1]]},
  };
  // Site [x,y,z, axis of measurement/displacement, support radius, label].
  // Plate axes cut the two faces. The other two sites move with a smooth local falloff.
  const sites={
    frontal:[[15,115,87.8,2,21,'前頭鱗'],[30,86,82,2,13,'眼窩上縁'],[31,81,59,1,16,'眼窩上壁']],
    parietal:[[69,129,-37,0,22,'頭頂骨体'],[73,109,8,0,18,'上側頭線'],[65,98,-23,0,15,'側頭窩']],
    occipital:[[17,83,-90,2,21,'後頭鱗'],[24,67,-85,-2,17,'上項線'],[25,53,-62,-2,20,'小脳窩']],
    temporal:[[72,80,-10,0,14,'鱗部'],[57,52,34,0,10,'頬骨突起上縁'],[46,51,16,1,9,'下顎窩']],
    sphenoid:[[42.5,75,45,0,12,'大翼眼窩面'],[28,79,44,1,11,'小翼後縁'],[0,66,26,-1,9,'下垂体窩']],
    ethmoid:[[-.9,70,61,0,5,'鶏冠基部'],[-1,76,63,1,6,'鶏冠'],[4,69,57,-1,6,'篩板']],
    vomer:[[-2,40,55,0,9,'鋤骨板'],[0,31,56,-1,10,'下縁'],[1,51,36,-1,7,'鋤骨溝']],
    jaw:[[42,14,31,0,17,'下顎枝'],[31,-14,60,0,15,'斜線'],[41,28,32,-1,11,'下顎切痕']],
    maxilla:[[22,33,73,2,14,'上顎前壁'],[17,27,83,2,11,'犬歯隆起'],[26,32,76,-2,10,'犬歯窩']],
    zygomatic:[[50,52,62,2,12,'頬骨体'],[42,45,70,2,10,'眼窩縁'],[53,58,54,2,11,'側頭面']],
    nasal:[[3,56,97,2,7,'鼻骨体'],[1,60,98,2,8,'鼻背稜'],[4,67,88,2,6,'内面溝']],
    lacrimal:[[12,56,73,0,6,'涙骨板'],[14,57,72,0,5,'後涙嚢稜'],[13,56,76,0,4,'涙嚢溝']],
    palatine:[[7,22,54,1,10,'水平板'],[8,25,53,1,8,'鼻稜'],[16,33,48,0,7,'大口蓋溝']],
    concha:[[5.6,36,65,0,6,'下鼻甲介体'],[6,30,65,-1,7,'遊離縁'],[10,36,72,0,6,'外側面の窪み']]
  };
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ramp=x=>clamp(x)**2*(3-2*clamp(x));
  const bell=(x,w)=>Math.exp(-((x/w)**2));
  const owned=k=>Object.hasOwn(definitions,k);
  const local=new Map();
  // Decode the neutral indexed surfaces once. Geometry and all edits remain per node.
  function source(id){
    if(!local.has(id)){
      const {data,vertices,faces}=S.skullData[id],bytes=atob(data);
      let cur=0;
      function read(){
        let n=0,b,k=0;
        do{b=bytes.charCodeAt(cur++);n|=(b&127)<<k;k+=7}while(b&128);
        return (n>>>1)^-(n&1);
      }
      const v=new Float32Array(3*vertices),ix=new Uint32Array(3*faces);
      for(let d=0;d<3;d++)for(let j=d,x=0;j<v.length;j+=3)v[j]=(x+=read())/500;
      for(let j=0,x=0;j<ix.length;j++)ix[j]=x+=read();
      C.check(cur===bytes.length);
      local.set(id,{v,ix});
    }
    return local.get(id);
  }

  // All displacements are evaluated in the neutral drawing, avoiding an
  // order dependence when several processes/plates are changed at once.
  function sectionMap(kind,p){
    const d=Object.fromEntries(definitions[kind].specs.map(([k,,ref])=>[k,p[k]-ref]));
    const pair=['frontal','occipital','sphenoid','jaw'].includes(kind);
    return (X,y,z)=>{
      const s=pair?Math.sign(X):1,x=s*X;
      let a=0,b=0,c=0;
      const patch=(cx,cy,cz,w,h=w,r=w)=>bell(x-cx,w)*bell(y-cy,h)*bell(z-cz,r);
      const bore=(i,j,diam,change)=>{
        const r=Math.hypot(i,j),w=diam/2;
        return change/diam*bell(Math.max(0,r-w),1.5*w);
      };
      switch(kind){
        case 'frontal':
          a=x*d.forehead/148+(x-32)*d.socket/43*patch(32,83,74,27,14,22);
          c=d.brow*patch(23,86,87,23,11,14);
          break;
        case 'parietal':
          a=x*d.breadth/156+(x-72)*d.wall/8*patch(72,125,-25,14,35,45);
          b=d.dome*ramp((y-95)/85);break;
        case 'occipital':
          a=x*d.breadth/142+x*d.foramen/33*patch(15,28,-20,14,13,23);
          b=d.height*ramp((y-24)/105);
          c=(z+89)*d.wall/8*patch(20,75,-89,40,40,14);break;
        case 'jaw':
          a=d.ramus*.5*ramp((80-z)/52)*ramp(x/35)+(x-42)*d.thickness/16*patch(42,10,30,14,26,20);
          b=d.height*ramp((y+11)/56);
          c=d.chin*ramp((z-52)/32)+d.notch*patch(41,36,50,12,22,13);break;
        case 'sphenoid':{
          a=x*d.ala/124;
          b=-d.plate*ramp((53-y)/29)-d.sella*patch(0,66,26,11);
          const u=bore(x-25,z-22,6,d.ovale),r=bore(x-18,y-62,5,d.rotundum)*bell(z-37,11);
          const t=bore(x-13,y-72,5.5,d.optic)*bell(z-40,10);
          a+=u*(x-25)+r*(x-18)+t*(x-13);b+=r*(y-62)+t*(y-72);c+=u*(z-22);
          break;
        }
        case 'ethmoid':
          a=d.labyrinth*(x+1)/18;
          b=d.crista*ramp((y-69)/9)-d.perp*ramp((66-y)/24)*bell(x,4);
          for(const u of [-4,4])for(const w of [51,55,59,63]){
            const q=bore(x-u,z-w,2,d.cribriform);
            a+=q*(x-u);c+=q*(z-w);
          }break;
        case 'vomer':
          a=(x+1.5)*d.plate/2.6*bell(y-39,9)+d.ala*x/14*ramp((y-42)/12);
          c=d.lower*(z-56)/38*bell(y-31,9);break;
        case 'temporal':{
          const q=bore(y-49,z-2.8,9,d.ear)*ramp((x-25)/25);
          b=q*(y-49)-d.mastoid*patch(60,31,-18,12,17,13)-d.styloid*patch(41,20,9,7,17,9)
            +d.fossa*patch(46,51,16,10)+d.squama*ramp((y-60)/36);
          c=q*(z-2.8)+d.arch*ramp((z-14)/34);break;
        }
        case 'maxilla':{
          const q=bore(x-25,y-38,5,d.infraorbital)*ramp((z-54)/13);
          a=q*(x-25);
          b=q*(y-38)+d.frontal*ramp((y-43)/34)+(y-22)*d.palatal/6*patch(7,22,67,12,9,18);
          c=d.alveolar*ramp((z-58)/28)*ramp((43-y)/19)+(z-61)*d.sinus/14*patch(22,34,61,13,14,12);
          break;
        }
        case 'zygomatic':{
          const q=bore(x-47,y-49,3.5,d.foramen);
          a=q*(x-47);b=q*(y-49)+d.frontal*ramp((y-53)/28);
          c=-d.arch*ramp((62-z)/23);break;
        }
        case 'nasal':{
          const q=bore(x-3.5,y-61,1.7,d.foramen),t=ramp((y-49)/25);
          a=q*(x-3.5)+x*(t*d.rootW/8+(1-t)*d.tipW/12);b=q*(y-61);
          c=d.dorsum*ramp((z-82)/19);break;
        }
        case 'lacrimal':
          a=d.crest*patch(14,57,72,5,9,3);b=-d.hamulus*ramp((55-y)/11);
          c=(z-75)*d.sac/6*bell(z-75,4);break;
        case 'palatine':{
          const q=bore(x-11,z-51,4,d.palatineHole)*bell(y-22,8);
          a=q*(x-11);b=d.vertical*ramp((y-25)/28);
          c=q*(z-51)+d.horizontal*(z-50)/28*bell(y-21,7)-d.pyramid*patch(22,17,36,9);break;
        }
        case 'concha':
          a=(x-8)*d.coil/7*bell(y-33,8);b=d.maxillary*patch(13,39,60,5,7,9)+d.lacrimal*patch(9,42,74,6,7,6);
          break;
      }
      const out=[x+a,y+b,z+c];
      for(let j=0;j<3;j++){
        const [u,v,w,dir,r]=sites[kind][j],i=Math.abs(dir);
        const amount=j===0?(p.plateScale/100-1)*([x-u,y-v,z-w][i]):j===1?p.edgeLift:p.hollow;
        if(amount)out[i]+=amount*(dir<0?-1:1)*patch(u,v,w,r);
      }
      out[0]*=s;return out;
    };
  }
  function design(p,kind,values,edit={}){
    const meta=definitions[kind],src=S.skullData[p.id],side=p.side==='R'?-1:1;
    const scale=values.head/100,detail=meta.specs.some(s=>s[0]==='bend');
    const unit=detail?1:scale;
    const [wall,edge,pit]=sites[kind],max=Math.floor(Math.min(4,pit[4]*.26)*10)/10;
    const specs=[...meta.specs,
      ['plateScale',wall[5]+'の局所厚',100,72,135,'%',1],
      ['edgeLift',edge[5]+'の起伏',0,-max,max,'mm',.1],
      ['hollow',pit[5]+'の深さ補正',0,-max,max,'mm',.1]];
    C.check(edit&&typeof edit==='object'&&!Array.isArray(edit));
    const params={};
    for(const [k,label,v,lo,hi] of specs){
      const value=Object.hasOwn(edit,k)?edit[k]:v;
      C.check(Number.isFinite(value)&&value>=lo&&value<=hi,p.name+'の「'+label+'」は '+lo+'〜'+hi+' です。');
      params[k]=value;
    }
    C.check(Object.keys(edit).every(k=>Object.hasOwn(params,k)),'頭蓋骨の形状設定を確認してください。');
    const warp=sectionMap(kind,params),origin=meta.origin.map((x,j)=>x*scale*(j?1:side));
    const marks=meta.marks.map(([name,...pt])=>({name,point:warp(...pt).map((q,i)=>(q-meta.origin[i])*unit)}));
    const sitesLocal=sites[kind].map(a=>warp(...a.slice(0,3)).map((q,i)=>(q-meta.origin[i])*unit));
    p.shapeSpecs=specs;
    p.sculpt={origin,side,params,marks,sitesLocal,detail:detail?{scale,round:2,follow:0}:undefined,
      widthSide:p.axis[0]?side:1,reference:p.base,
      field:{atlas:p.id,step:src.step*unit,holes:src.genus,unit,params}};
  }
  function mesh({atlas,unit,params}){
    C.check(Object.hasOwn(S.skullData,atlas)&&unit>=.85&&unit<=1.15);
    const {v,ix}=source(atlas),kind=atlas.replace(/^[LR]/,''),sign=atlas.startsWith('R')?-1:1;
    const base=definitions[kind].origin,warp=sectionMap(kind,params);
    const g=new T.BufferGeometry(),a=new Float32Array(v.length),tri=ix.slice();
    for(let i=0;i<v.length;i+=3){
      const q=warp(sign*v[i],v[i+1],v[i+2]);
      for(let j=0;j<3;j++)a[i+j]=(q[j]-base[j])*unit;
    }
    if(sign<0)for(let i=0;i<tri.length;i+=3)[tri[i],tri[i+1]]=[tri[i+1],tri[i]];
    g.setAttribute('position',new T.BufferAttribute(a,3));g.setIndex(new T.BufferAttribute(tri,1));
    g.computeBoundingBox();
    return g;
  }
  // Head controls are differences from the registered plates; the neutral mesh
  // already includes bossing and temporal lines. Do not reapply the old oval warp.
  function contour(v){
    return (x,y,z)=>{
      const lat=Math.abs(x),back=ramp((-z-20)/60),front=ramp((z+40)/110);
      return [x+Math.sign(x)*ramp((lat-20)/50)*((v.eminence-3)*bell(y-119,33)*bell(z+28,35)
        -(v.temple-10)*bell(y-83,29)*bell(z-24,46)),
      y-(v.crown-12)*ramp((y-125)/56),
      z-(v.slope-14)*ramp((y-93)/76)*front+back*((9-v.rear)*bell(y-103,48)
        +(v.nape-15)*ramp((83-y)/58)+(5-v.inion)*bell(y-75+.008*x*x,8)*bell(x,23))];
    };
  }
  S.skull={owned,mesh,design,contour,sites};
})(AltSolid,THREE,AltCAD);
