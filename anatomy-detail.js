// Dimensioned local drawings. All lengths are study dimensions in mm.
// Paired patterns are drawn on the left and reflected by the part frame.
(function(S){
  'use strict';
  const digitLengths=[
    [[42,31,24],[65,41,24,18],[69,45,28,19],[63,42,25,18],[57,33,19,16]],
    [[63,32,24],[71,26,15,12],[68,24,14,11],[67,21,12,10],[69,19,10,9]]
  ];
  function detailBone(p,id,v,{control:c,mark,span,path,bulb:b,carve:cut,side}){
    const [a,...rest]=p.path, last=rest.at(-1);
    const origin=a.map((x,i)=>(x+last[i])*.5*(i===0?side:1));
    const out={origin,step:1,scale:1,holes:0,follow:0};
    const dim=(key,label,ref,min,max,inc=.1)=>c(key,label,ref,min,max,'mm',inc);
    const pct=(key,label,lo=75,hi=125)=>c(key,label,100,lo,hi,'%')/100;
    const bore=(a,d,r,k=.35)=>span([...a,r,r,r],[...d,r,r,r],k,1);
    const digit=/^(finger|toe)(\d)_(\d)$/.exec(id);
    if(digit){
      const foot=digit[1]==='toe',i=+digit[2],j=+digit[3],first=i===0;
      const lengths=digitLengths[+foot][i],met=j===0,tip=j===lengths.length-1;
      const L=out.follow=lengths[j]-.6;
      out.scale=foot?v.foot/100:v.hand/100;
      // Base, shaft and head widths by digit and ray. Distal phalanges have a tuft.
      const widths=foot?
        [[[25,16,24],[23,15,21],[21,13,18]],[[16,9,14],[13,7,10],[10,6,8.5],[9,5.5,7]],
         [[15,9,13],[12,7,10],[10,6,8],[8,5,7]],[[15,8.5,13],[12,6.5,9],[9,5.5,8],[8,5,7]],
         [[17,9,13],[11,6,9],[9,5.5,7.5],[8,5,7]]]:
        [[[17,11,16],[16,10,14],[14,8,11]],[[16,9,15],[14,9,12],[12,7,10],[10,6,8]],
         [[17,10,16],[15,9,13],[12,7.5,11],[11,6.5,9]],[[15,9,14],[14,8,12],[11,7,10],[10,6,8]],
         [[14,8,13],[12,7,10],[10,6,9],[9,5,7]]];
      const [base,waist,end]=widths[i][j];
      const w=base*.5*pct('baseW',met?'底の幅':'近位関節面幅',80,120);
      const d=waist*.5*pct('shaftW','骨体の幅',78,130);
      const h=end*.5*pct('headW',tip?'末節骨粗面幅':met?'骨頭幅':'滑車幅',80,120);
      const socket=dim('baseCup',met?'底のくぼみ':'近位関節窩深さ',L<17?.8:1.6,.4,L<17?1.3:2.4);
      const offset=dim('arch',foot?'背側への反り':'掌側への弯曲',met?2.4:.7,-2,met?6:2);
      const ap=foot?1.12:.88;
      out.step=Math.max(.57,Math.min(1.32,waist*.115));
      const ry=Math.min(L*.17,w*.69),ey=Math.min(L*.19,h*(tip?.53:.85));
      const z=foot?offset:-offset,distal=-L+ey;
      span([0,-ry,0,w,ry,w*ap],[0,-L*.29,z*.68,d*1.12,ry,d*ap],1);
      path([[0,-L*.23,z*.5,d*1.24,ry,d*ap],[0,-L*.5,z,d,ry,d*.98*ap],
        [0,-L*.77,z*.58,d*1.1,ry,d*ap],[0,distal,0,h*.89,ey,h*ap*(tip?.48:.85)]],.95);
      if(tip){
        const pad=dim('tuft','粗面の厚さ',first?5:3,2,first?8:5);
        span([-h*.57,distal,0,h*.45,ey,pad/2],[h*.57,distal,0,h*.45,ey,pad/2],.75);
        mark('末節骨粗面',0,distal,0);
      }else if(met){
        const dome=dim('dome','骨頭の前後径',end+1,end-3,end+5);
        b(0,distal,0,h,ey,dome*.5,.95);
        if(foot&&first){
          const sep=dim('sesamoid','種子骨溝の間隔',10,7,13);
          for(const s of [-1,1])cut(s*sep/2,distal,-dome*.5-1,3.7,ey*.85,3.2,.5);
          mark('種子骨溝',sep/2,distal,-dome*.5);
        }
        mark('骨頭',0,distal,0);
      }else{
        const notch=dim('trochlea','滑車溝の幅',first?4:2.8,1.7,first?5:3.9);
        for(const s of [-1,1])b(s*h*.47,distal,0,h*.55,ey,h*.8,.62);
        cut(0,-L-.4,0,notch/2,ey*.52+.6,h,.25);
        mark('滑車',0,distal,0);
      }
      if(met&&((foot&&i===4)||(!foot&&i===2))){
        const spur=dim('spur',foot?'第5中足骨粗面':'茎状突起長',foot?7:4,2,9);
        const x=foot?w*.68:w*.52;
        span([x,-ry,0,w*.58,ry*.82,w*.68],[x+spur*.45,spur-ry*.65,foot?0:-4,w*.34,ry*.65,w*.37],1);
        mark(foot?'粗面':'茎状突起',x+spur*.45,spur-ry*.65,foot?0:-4);
      }
      if(met&&first&&!foot){
        const lip=dim('saddle','鞍状面の縁高',2,1,3.6);
        for(const s of [-1,1])b(s*w*.68,lip-ry,0,w*.35,ry*.9,w*.61,.6);
        mark('鞍状関節面',0,-socket,0);
      }else mark(met?'底':j===1?'近位関節窩':'近位関節面',0,-socket,0);
      if(!met&&j>=2){
        for(const s of [-1,1])cut(s*w*.42,ry-socket,0,w*.38,ry,w*.86,.3);
      }else cut(0,ry-socket,0,w*.8,ry,w*.85,.42);
      mark('骨体',0,-L*.5,z);
    }else if(id.startsWith('rib')){
      const i=+id.slice(3),floating=i>=11,first=i===1;
      const L=out.follow=[175,218,260,289,313,336,351,345,315,267,228,151][i-1];
      const high=dim('bodyHeight','骨体高',[8,13,14,14.5,15,16,16,15,14,13,11,9][i-1],6,21);
      const deep=dim('bodyDepth','骨体厚',first?18:i===2?11:8,6,first?23:14);
      const head=dim('costalHead','肋骨頭高',floating?11:14,9,18);
      const cup=dim('headFacet','肋骨頭関節面の深さ',1.6,.6,2.8);
      const neck=floating?L*.1:dim('neck','肋骨頸長',first?17:24,13,33);
      const tip=dim('end',floating?'遊離端幅':'前端幅',floating?4:first?17:11,3,20);
      const w=high*.5,d=deep*.5;
      out.step=first?1.45:1.67;
      path([[0,-4,0,head/2,6,6],[0,-neck*.57,0,4,6,3.8],[0,-neck,0,w,9,d],
        [0,-L*.43,0,w,10,d],[0,-L*.78,0,w*.93,10,d],[0,-L+4,0,floating?tip*.46:w*.81,5,tip*.5]],1.9);
      if(!floating){
        const tub=dim('tubercle','肋骨結節の突出',5,2,8);
        b(0,-neck,d+tub-4,5,7,5,1.8);
        cut(-1,-neck,d+tub+4,5.4,5.4,4.8,.5);
        mark('肋骨結節',0,-neck,d+tub);
      }
      if(i>=2&&i<=9){
        for(const s of [-1,1])cut(s*head*.22,7-cup,0,head*.24,5.3,5,.5);
        mark('肋骨頭稜',0,0,0);
      }else cut(0,7-cup,0,head*.44,5.3,5,.5);
      if(first){
        const sc=dim('scalene','斜角筋結節高',4,2,7);
        b(w+sc-4,-L*.6,-d*.68,4,6,4,1.2);
        for(const f of [.51,.68])cut(w+1,-L*f,0,3,5,d*1.37,.65);
        mark('斜角筋結節',w+sc-2,-L*.6,-d*.68);
      }else if(i<12){
        const groove=dim('costalGroove','肋骨溝の深さ',i===11?1.3:2,.6,3);
        bore([-w*.54,-L*.21,-d-2.8+groove],[-w*.45,-L*.69,-d-2.8+groove],2.9,.4);
        mark('肋骨溝',-w*.5,-L*.51,-d+groove);
      }
      if(i===2){
        const serr=dim('serratus','前鋸筋粗面の高さ',3.5,2,6);
        b(w*.49,-L*.39,d+serr-3.5,5,12,4,1.7);
        mark('前鋸筋粗面',w*.5,-L*.39,d+serr);
      }
      mark('肋骨頭',0,-4,0);mark(floating?'遊離端':'前端',0,-L,0);
    }else if(id==='clavicle'){
      out.follow=175;out.step=1.65;
      const s=dim('sternal','胸骨端高',24,18,32)*.5;
      const t=dim('acromial','肩峰端幅',28,21,38)*.5;
      const knob=dim('conoid','円錐靱帯結節高',5,2,9);
      const groove=dim('subclavian','鎖骨下筋溝深さ',2,1,4);
      const facet=dim('acFacet','肩峰関節面高',12,9,16)*.5;
      path([[0,-6,0,s,8,12],[0,-35,0,9,14,10],[0,-91,0,7,14,7],
        [0,-139,0,6,10,t*.71],[0,-170,0,facet,6,t]],2.6);
      span([-5,-133,-4,4,7,5],[-4-knob,-132,-5,4,8,5],1.6);
      span([-4,-132,-5,3,5,3],[-6,-157,6,2,4,4],1.4);
      bore([-10+groove,-48,0],[-10+groove,-110,0],3.5,.5);
      cut(0,31,0,26,31,28,1);cut(0,-196,0,18,22,27,.8);
      mark('胸骨端',0,-6,0);mark('鎖骨下筋溝',-7,-86,0);
      mark('円錐靱帯結節',-4-knob,-132,-5);mark('肩峰端',0,-170,0);
    }else if(id.startsWith('carp')){
      out.scale=v.hand/100;
      const i=+id.slice(4);
      out.step=[.97,.94,.91,.68,.89,.89,1,1][i];
      if(i===0){
        const pole=dim('proxPole','近位極幅',14,11,17)*.5;
        const tub=dim('tubercle','舟状骨結節高',6,3,9);
        const waist=dim('waist','腰部径',10,8,13)*.5;
        const pit=dim('capitate','有頭骨関節窩の深さ',2.8,1.4,4);
        path([[-3,3,-2,pole,6,7],[1,-1,0,waist,5,waist],[5,-5,1,7,5,7]],1.4);
        b(5,-4,tub+2,4.7,5,4,1.4);
        cut(-11+pit,-7,-1,7,7,8,.45);
        mark('橈骨関節面',-3,7,-2);mark('舟状骨結節',5,-4,tub+3);
        mark('有頭骨関節面',-4,-5,0);
      }else if(i===1){
        const moon=dim('dome','橈骨関節面幅',17,13,20)*.5;
        const horn=dim('palmar','掌側角の長さ',6,4,9);
        const hollow=dim('concavity','有頭骨関節窩深さ',5,3,6);
        b(0,1,0,moon,8,9);
        span([0,1,5,7,5,5],[0,-horn,7,6,4,3],1.2);
        span([0,1,-4,7,5,5],[0,-5,-7,6,4,3],1);
        cut(0,-17+hollow,0,11,10,7,.7);
        mark('橈骨関節面',0,9,0);mark('有頭骨関節窩',0,-7+hollow,0);mark('掌側角',0,-horn,7);
      }else if(i===2){
        const apex=dim('apex','尺側端の張出し',9,6,12);
        const pis=dim('pisiform','豆状骨関節面径',9,6,11);
        const distal=dim('hamate','有鉤骨関節面幅',14,10,18);
        span([3,1,0,6,8,8],[-apex+2,1,-1,4,4,5],1.4);
        b(-1,-3,0,distal*.51,5,6,1.2);
        cut(-2,0,11,pis*.66,pis*.65,5,.6);cut(0,-20,-3,13,13,10,.55);
        mark('豆状骨関節面',-2,0,6);mark('尺側端',-apex,1,-1);mark('有鉤骨関節面',0,-6,-2);
      }else if(i===3){
        const h=dim('height','豆状骨高',12,10,15)/2;
        const width=dim('jointW','三角骨関節面幅',8,6,10);
        const tip=dim('palmar','掌側隆起高',4.5,3,6);
        b(0,0,0,width*.58,h,4.7);
        b(0,1,tip-3,3.8,h*.72,3.6,1.2);
        cut(0,0,-12,width,10,9,.45);
        mark('三角骨関節面',0,0,-3);mark('掌側隆起',0,1,tip);
      }else if(i===4){
        const lip=dim('crest','大菱形骨結節高',6,3,8);
        const groove=dim('furrow','腱溝の幅',5,3,7);
        const saddle=dim('saddle','鞍状面の深さ',3,1,4);
        b(0,0,0,9,8,8);
        for(const s of [-1,1])b(s*4,-4,0,5,5,7,1.2);
        b(4,0,4+lip,4,6,4,1.3);
        bore([-1,-8,8],[-1,8,8],groove*.51);
        cut(0,-15+saddle,0,5,6,12,.4);
        mark('大菱形骨結節',4,0,4+lip);mark('腱溝',-1,0,7);mark('鞍状関節面',0,-9+saddle,0);
      }else if(i===5){
        const back=dim('dorsum','背側幅',16,13,20)/2;
        const front=dim('palm','掌側幅',10,8,14)/2;
        const seat=dim('second','第2中手骨関節窩深さ',2.5,1,4);
        span([0,0,-4,back,8,5],[0,0,5,front,6,4],1.2);
        b(1,-4,-1,6,4,6,1);
        cut(1,-16+seat,-1,6,8,9,.45);
        mark('舟状骨関節面',0,7,-2);mark('第2中手骨関節面',1,-8+seat,-1);mark('背側面',0,0,-8);
      }else if(i===6){
        const head=dim('capHead','骨頭径',13,10,16)/2;
        const neck=dim('capNeck','頸部幅',10,8,13)/2;
        const third=dim('third','第3中手骨関節面幅',15,12,18)/2;
        b(0,8,0,head,head,head);
        path([[0,7,0,neck,5,5],[0,2,0,neck,5,6],[0,-5,-1,third,6,8]],1.5);
        cut(0,-24,-1,14,15,15,.5);
        mark('骨頭',0,9,0);mark('頸部',0,2,0);mark('第3中手骨関節面',0,-9,0);
      }else{
        const hook=dim('hook','有鉤骨鉤の高さ',11,8,14);
        const x=dim('hookLean','鉤の橈側偏位',5,2,8);
        const base=dim('metacarpal','遠位関節面幅',19,15,22)/2;
        span([1,7,-1,4,5,6],[0,-5,-1,base,6,8],1.2);
        path([[-3,0,3,4,6,5],[-3,0,hook+2,3,5,4],[x-3,0,hook+4,3.2,4,3]],1.15);
        for(const s of [-1,1])cut(s*4.5,-16,-1,5.4,7,10,.4);
        mark('有鉤骨鉤',x-3,0,hook+4);mark('第4中手骨関節面',4,-9,0);mark('第5中手骨関節面',-5,-9,0);
      }
    }else if(id.startsWith('tars')){
      const i=+id.slice(4);
      out.scale=v.foot/100;
      out.step=[2.15,2.42,1.7,1.8,1.65,1.48,1.58][i];
      if(i===0){
        const troch=dim('pulley','距骨滑車幅',33,27,40)*.5;
        const head=dim('talusHead','距骨頭径',30,24,36)*.5;
        const neck=dim('neck','頸部長',18,14,24);
        const post=dim('posterior','後突起長',10,6,14);
        const sulcus=dim('sinus','距骨溝の幅',9,6,13);
        span([0,-1,-16,19,14,16],[0,2,2,19,14,16],3);
        span([0,6,-11,troch,13,12],[0,7,3,troch+2,12,11],2.6);
        span([-3,-1,3,15,13,12],[-9,-5,neck+7,head,head*.83,head],2.4);
        b(16,-7,-3,9,7,10);
        for(const s of [-1,1])b(s*6,-3,-21-post,5,7,7);
        cut(0,35,-5,8,18,25,1);
        bore([-21,-16,3],[19,-14,13],sulcus*.5,.9);
        mark('距骨滑車',0,17,-5);mark('距骨頭',-9,-5,neck+9);mark('外側突起',20,-7,-3);
        mark('後突起',6,-3,-21-post);
      }else if(i===1){
        const heel=dim('tuber','踵骨隆起幅',37,29,46)/2;
        const shelf=dim('shelf','載距突起の張出し',13,8,18);
        const body=dim('heelLength','踵骨体長',88,76,100);
        const groove=dim('sulcus','踵骨溝幅',11,7,15);
        const seat=dim('cuboid','立方骨関節面高',23,18,29);
        path([[0,-5,-body*.34,heel,22,body*.21],[0,0,0,18,18,21],
          [5,1,body*.39,16,seat*.6,body*.17]],3.2);
        span([-8,11,12,10,7,11],[-12-shelf,11,15,8,5,10],2);
        b(3,13,-6,17,9,17,2.4);b(15,0,8,7,7,10);
        bore([-18,18,3],[21,14,21],groove*.5,1);
        cut(5,0,body*.55+17,22,seat,20,1);
        mark('踵骨隆起',0,-9,-body*.41);mark('載距突起',-12-shelf,11,15);
        mark('後距骨関節面',3,20,-6);mark('立方骨関節面',5,0,body*.5);
      }else if(i===2){
        const lip=dim('navicular','舟状骨粗面の張出し',8,4,13);
        const socket=dim('socket','距骨頭関節窩深さ',7,4,10);
        const width=dim('mid','中間楔状骨関節面幅',13,10,17);
        span([-13,0,0,12,15,12],[12,0,0,10,13,11],2);
        b(-16-lip,-6,-1,8,8,9);
        cut(-3,0,-27+socket,22,17,16,1);
        for(const s of [-1,0,1])cut(s*14,0,22,s===0?width*.6:9,19,13,.5);
        mark('舟状骨粗面',-16-lip,-6,-1);mark('距骨頭関節窩',-3,0,-11+socket);
        mark('楔状骨関節面',0,0,9);
      }else if(i===3){
        const groove=dim('fibular','長腓骨筋腱溝幅',9,6,12);
        const lip=dim('tuberosity','立方骨粗面高',6,3,9);
        const width=dim('front','遠位関節面幅',26,21,32);
        span([0,0,-9,13,15,12],[2,1,10,width*.5,12,11],2);
        b(-6,-11,-4,8,lip+2,9,1.7);
        bore([-16,-15,3],[17,-13,10],groove*.5,.6);
        for(const s of [-1,1])cut(2+s*6,0,30,8,17,12,.6);
        cut(-1,0,-33,19,19,15,.8);
        mark('中足骨側の関節面',2,0,18);
        mark('踵骨関節面',0,0,-18);mark('長腓骨筋腱溝',0,-12,6);mark('立方骨粗面',-6,-11-lip,-4);
      }else{
        const k=i-4;
        const upper=dim('dorsum','背側幅',[14,17,18][k],10,22)/2;
        const sole=dim('sole','足底側幅',[22,10,13][k],8,25)/2;
        const depth=dim('depth','楔状骨前後径',[29,21,24][k],17,34)/2;
        const lip=dim('projection',['足底側隆起','背側隆起','外側面の隆起'][k],4,2,6);
        const h=[17,14,14][k];
        span([0,-h*.6,0,sole,h*.49,depth],[0,h*.6,-1,upper,h*.49,depth*.94],1.3);
        if(k===0)b(-3,-h+1,-4,7,lip+1,8);
        if(k===1)b(0,h-1,-2,6,lip+1,7);
        if(k===2)b(upper-1,4,-4,lip+2,7,7);
        cut(0,0,-depth-17,17,22,19,.7);
        cut(0,0,depth+17,18,24,19,.7);
        mark('舟状骨関節面',0,0,-depth+2);mark('第'+(k+1)+'中足骨関節面',0,0,depth-2);
        mark(['足底側隆起','背側隆起','外側面隆起'][k],k===2?upper:0,k===0?-h:h*.86,-3);
      }
    }else{
      out.scale=p.frame==='skull'?v.head/100:1;
      if(id==='coccyx'){
        const root=dim('baseWidth','尾骨底幅',27,22,33);
        const horn=dim('horn','尾骨角の高さ',7,4,10);
        const curve=dim('curve','前方への弯曲',11,6,16);
        out.step=1.24;
        path([[0,10,-9,root*.44,6,8],[0,1,-5,8,6,6],[0,-7,1,6,5,5],[0,-13,curve,3,4,4]],1.15);
        for(const s of [-1,1]){
          span([s*7,10,-11,4,4,5],[s*9,11+horn,-12,2.5,3,3],1);
          b(s*root*.4,10,-9,5,3,4,1.8);
        }
        cut(0,23,-8,9,9,10,.6);
        mark('尾骨角',9,11+horn,-12);mark('仙尾関節面',0,14,-8);mark('尾骨尖',0,-13,curve);
      }else if(id==='hyoid'){
        const width=dim('hBody','舌骨体幅',28,22,34)/2;
        const large=dim('greater','大角長',31,24,38);
        const little=dim('lesser','小角高',7,4,10);
        const opening=dim('spreadH','大角間幅',56,46,64)/2;
        out.step=1;
        span([-width+4,-2,17,5,6,4],[width-4,-2,17,5,6,4],1.8);
        for(const s of [-1,1]){
          path([[s*(width-4),-2,17,5,5,4],[s*width,0,13,4,4,5],
            [s*(opening-3),1,1,3,3.5,5],[s*opening,4,14-large,3.2,3.4,4]],1.5);
          span([s*width,0,13,3,3,3],[s*(width+1),little,13,2,2,2],.9);
        }
        mark('舌骨体',0,-2,17);mark('大角',opening,4,14-large);mark('小角',width+1,little,13);
      }else if(id==='sphenoid'){
        const spanW=dim('ala','大翼全幅',124,108,138)/2;
        const ptery=dim('plate','翼状突起長',32,25,40);
        const sella=dim('sella','下垂体窩深さ',6,3,8);
        const oval=dim('ovale','卵円孔幅',6,5,7);
        const round=dim('rotundum','正円孔径',5,4,6);
        const optic=dim('optic','視神経管径',5.5,4.5,6.5);
        out.step=1.55;out.holes=6;
        b(0,0,1,18,16,18);
        for(const s of [-1,1]){
          span([s*9,1,2,17,10,18],[s*39,1,-2,14,8,19],3);
          span([s*38,0,-4,14,8,20],[s*(spanW-6),15,-7,7,15,18],3);
          span([s*9,11,12,13,7,10],[s*43,14,15,9,4,7],2);
          // The lateral orbital wall rises between the temple and the orbit.
          span([s*(spanW-7),10,1,9,16,18],[s*50,12,33,10,20,15],2);
          span([s*(spanW-6),14,19,8,16,19],[s*50,13,39,6,14,11],2.8);
          span([s*51,10,29,7,20,12],[s*33,4,25,15,22,7],2);
          for(const j of [-1,1])span([s*17,-5,1,7,8,10],[s*(17+j*5),-ptery,0,3.5,5,8],1.4);
        }
        cut(0,26-sella,0,9,10,11,.8);
        for(const s of [-1,1]){
          span([s*32,-20,-8,oval/2,4,4.6],[s*32,22,-8,oval/2,4,4.6],.4,1);
          bore([s*25,-23,7],[s*25,24,7],round/2);
          bore([s*12,10,-23],[s*12,10,30],optic/2);
        }
        mark('下垂体窩',0,16-sella,0);mark('大翼',spanW-5,13,-6);mark('小翼',36,14,15);
        mark('翼状突起',17,-ptery,0);mark('卵円孔',32,0,-8);mark('正円孔',-25,0,7);mark('視神経管',-12,10,15);
      }else if(id==='ethmoid'){
        const mid=dim('perp','垂直板高',32,24,39);
        const crest=dim('crista','鶏冠高',12,8,15);
        const pore=dim('cribriform','篩孔径',2,1.6,2.5);
        const labyrinth=dim('labyrinth','篩骨迷路幅',9,7,12);
        out.step=.86;out.holes=8;
        span([0,8,0,1.8,4,21],[0,10-mid,1,1.4,3,14],1);
        b(0,10,0,14,2.4,23,1.2);
        b(0,10+crest*.42,0,2.3,crest*.7,9,1);
        for(const s of [-1,1]){
          span([s*11,6,0,labyrinth/2,6,21],[s*12,-8,2,labyrinth/2,6,17],1);
          span([s*10,-3,0,2,3,14],[s*7,-14,2,1.7,4,13],.7);
        }
        for(const s of [-1,1])for(const z of [-10,-3,4,11])bore([s*4.5,4,z],[s*4.5,18,z],pore/2,.15);
        mark('鶏冠',0,10+crest,0);mark('篩板',4.5,10,4);mark('垂直板',0,10-mid,1);mark('篩骨迷路',11,-5,0);
      }else if(id==='vomer'){
        const fin=dim('ala','鋤骨翼全幅',14,10,18)/2;
        const depth=dim('plate','骨板厚',2.6,2,3.5);
        const lower=dim('lower','下縁長',38,28,44);
        out.step=.88;
        span([0,14,-2,depth*.51,5,24],[0,-15,5,depth*.5,4,lower*.5],.65);
        for(const s of [-1,1])span([0,14,-6,2,3,15],[s*fin,19,-6,1.5,2,13],.6);
        mark('鋤骨翼',fin,19,-6);mark('鼻中隔板',0,1,0);mark('下縁',0,-17,5);
      }else if(id==='temporal'){
        const mast=dim('mastoid','乳様突起長',22,15,29);
        const arch=dim('arch','頬骨突起長',53,45,63);
        const ear=dim('ear','外耳孔径',9,7,12);
        const sty=dim('styloid','茎状突起長',26,18,33);
        const socket=dim('fossa','下顎窩の深さ',6,3,9);
        const scale=dim('squama','鱗部高',59,49,71);
        out.step=1.88;out.holes=1;
        b(5,12,-6,10,scale*.59,42);
        span([3,5,7,9,22,18],[0,14,34,8,17,13],3);
        b(1,-13,-4,18,15,29,3);
        span([2,-14,0,13,13,18],[-31,-16,6,12,8,11],2.8);
        span([5,-12,-20,11,12,14],[4,-15-mast,-23,7,9,8],2);
        span([-4,-21,4,4,7,6],[-9,-23-sty,11,2.8,5,3],1);
        path([[9,-10,11,8,10,14],[11,-8,35,4,4,12],[8,-6,arch,4,4,9]],2);
        cut(6,-36+socket,22,12,13,12,1);
        bore([-53,-12,1],[29,-12,1],ear/2,.75);
        mark('外耳孔',17,-12,1);mark('乳様突起',4,-15-mast,-23);mark('茎状突起',-9,-23-sty,11);
        mark('頬骨突起',8,-6,arch);mark('下顎窩',6,-23+socket,22);
      }else if(id==='maxilla'){
        const high=dim('frontal','前頭突起高',40,34,48);
        const arch=dim('alveolar','歯槽弓の張出し',12,7,16);
        const canal=dim('infraorbital','眼窩下孔径',5,4,6.5);
        const sinus=dim('sinus','上顎洞の深さ',14,10,17);
        const lip=dim('palatal','口蓋突起厚',6,4,9);
        out.step=1.45;out.holes=1;
        b(0,3,0,19,18,15);
        span([-16,-10,11,8,10,7],[-15,2,6,5,10,6],2);
        span([-17,-10,11,8,6,6],[-16,15,8,4,7,5],3);
        span([-10,7,3,8,13,8],[-12,high+4,7,5,13,10],2);
        span([-10,21,5,6,15,9],[-11,high*.78,11,4,9,7],2);
        span([6,9,1,10,9,12],[19,12,-2,9,9,10],2);
        span([-10,19,4,6,8,9],[15,19,-3,9,6,10],2);
        span([-8,18,2,6,9,10],[-6,29,-25,6,12,18],2);
        span([3,19,-3,14,6,13],[8,25,-34,17,6,14],3);
        span([2,-15,2,11,8,9],[9,7,-6,13,13,16],3);
        span([-15,-14,11,9,7,8],[-9,4,4,7,11,8],3);
        path([[-18,-20,arch,6,10,7],[-7,-20,arch-2,9,10,8],[6,-18,1,7,10,10],[10,-14,-15,7,10,10]],4);
        path([[-18,-20,arch+1,6,9,6],[-5,-20,arch-3,9,10,7],[5,-21,0,8,10,9],
          [7,-23,-15,8,10,10],[8,-23,-29,8.5,10,10],[8,-23,-36,8.5,10,8]],3);
        span([-17,-14,-10,6,lip*.5,21],[9,-12,-8,8,lip*.65,17],1.4);
        cut(-22+sinus-10,0,-2,15,10,11,.7);
        bore([4,8,24],[4,8,-28],canal/2,.4);
        cut(-24,6,18,15,16,20,.8);
        mark('前頭突起',-12,high,1);mark('眼窩下孔',4,8,14);mark('歯槽突起',-8,-21,arch-2);mark('口蓋突起',-16,-14,-8);
      }else if(id==='zygomatic'){
        const brow=dim('frontal','前頭突起の高さ',23,16,28);
        const arm=dim('arch','側頭突起長',29,21,38);
        const hole=dim('foramen','頬骨顔面孔径',3.5,3,5);
        out.step=1.2;out.holes=1;
        span([-10,-14,5,11,9,10],[9,-5,-2,10,15,12],3);
        span([-9,-17,4,9,7,9],[7,-11,-3,10,11,11],3);
        span([9,-3,-2,10,12,11],[8,brow,-4,5,8,8],1.8);
        span([9,-1,-6,9,13,9],[6,9,-21,7,14,9],2);
        span([10,-7,-2,10,8,10],[21,-9,-arm,5,5,10],1.8);
        cut(-11,14,8,15,17,18,1);
        bore([3,-5,-27],[3,-5,22],hole/2,.3);
        mark('頬骨顔面孔',3,-5,10);mark('側頭突起',21,-9,-arm);mark('前頭突起',10,brow,-5);
      }else if(id==='nasal'){
        const root=dim('rootW','上縁幅',8,6,10);
        const end=dim('tipW','下縁幅',12,9,15);
        const bridge=dim('dorsum','鼻背の突出',7,4,10);
        const aperture=dim('foramen','鼻骨孔径',1.7,1.4,2.1);
        out.step=.5;out.holes=1;
        span([-1.3,13,-5,root/2,6,5],[.4,-13,bridge,end/2,4,3.5],.6);
        span([2,9,-5,5,7,6],[4,-10,bridge-6,4,6,7],1);
        bore([0,1,-13],[0,1,14],aperture/2,.15);
        mark('鼻骨孔',0,1,1);mark('上縁',-1,16,-5);mark('下縁',1,-15,bridge);
      }else if(id==='lacrimal'){
        const crest=dim('crest','後涙嚢稜高',4,2,6);
        const groove=dim('sac','涙嚢溝幅',6,4,8);
        const hook=dim('hamulus','涙骨鉤長',4,2,6);
        out.step=.55;
        span([0,8,0,1.8,5,6],[0,-7,0,2,5,7],.6);
        span([0,8,-2,1.8,4,2],[crest,-7,-2,2,4,2],.8);
        span([crest,-7,-2,2,3,2],[crest*.65,-10,hook,2,2,2],.6);
        cut(3,0,3,2.5,10,groove/2,.22);
        mark('後涙嚢稜',crest,-6,-2);mark('涙嚢溝',1,0,3);mark('涙骨鉤',crest*.65,-10,hook);
      }else if(id==='palatine'){
        const high=dim('vertical','垂直板高',25,19,31);
        const depth=dim('horizontal','水平板の前後径',28,23,34);
        const hole=dim('palatineHole','大口蓋孔径',4,3,5);
        const spur=dim('pyramid','錐体突起長',7,4,10);
        out.step=.98;out.holes=1;
        span([-7,0,0,6,2.7,depth*.5],[6,0,0,7,3,depth*.5],1);
        span([10,0,0,3,4,12],[10,high,0,2.4,4,9],1.2);
        span([9,2,-5,5,4,6],[13,0,-10-spur,4,4,5],.9);
        cut(10,high+3,0,6,7,4,.4);
        bore([3,-11,-5],[3,12,-5],hole/2,.34);
        mark('垂直板',10,high,5);mark('大口蓋孔',3,0,-5);mark('錐体突起',13,0,-10-spur);
      }else if(id==='concha'){
        const curl=dim('coil','巻き込み幅',7,5,9);
        const high=dim('maxillary','上顎突起長',8,6,11);
        const lac=dim('lacrimal','涙骨突起高',7,4,10);
        out.step=.73;
        path([[3,4,0,2,3,18],[0,0,0,2.5,3,20],[-1,-5,0,2,3,18],
          [curl-3,-6,0,2,2,14]],.9);
        b(3,high*.62,-7,2,high*.6,5,.7);
        b(3,lac*.64,10,2,lac*.65,4,.7);
        mark('下鼻甲介体',-1,-5,0);mark('上顎突起',3,high,-7);mark('涙骨突起',3,lac,10);
      }else if(id==='malleus'){
        out.step=.17;
        const h=dim('head','ツチ骨頭径',2.5,2,3)*.5;
        const len=dim('handle','ツチ骨柄長',4.6,3.6,5.6);
        const proc=dim('anterior','前突起長',1.8,1.2,2.4);
        b(0,2.5,0,h,1.5,h,.2);
        path([[0,1.9,0,.72,.8,.7],[.3,.6,.1,.54,.75,.53],[.8,1-len,-.6,.34,.55,.41]],.22);
        span([.3,.7,.3,.5,.5,.5],[.3,.3,proc,.25,.27,.4],.17);
        b(.97,.2,0,.46,.4,.46,.22);
        cut(-h-1.3,2.5,0,1.6,1.2,1.1,.09);
        mark('ツチ骨頭',0,2.6,0);mark('前突起',.3,.3,proc);mark('ツチ骨柄',.8,1-len,-.6);
      }else if(id==='incus'){
        out.step=.16;
        const long=dim('long','長脚長',4.6,3.6,5.5);
        const short=dim('short','短脚長',3,2.3,4.1);
        const lent=dim('lenticular','豆状突起径',.9,.7,1.2);
        b(0,1.5,0,1.25,1.45,1.6,.2);
        span([0,1.5,-.5,.9,.8,1],[.1,1.1,-short,.37,.42,.52],.2);
        path([[0,1.4,.4,.85,1,.9],[.1,.3,.86,.5,.6,.52],[-.45,1.3-long,.8,.37,.52,.47],
          [-1,1.3-long,.8,lent/2,lent/2,lent/2]],.17);
        cut(2.3,1.8,.3,1.4,1.1,1.5,.11);
        mark('キヌタ骨体',0,1.5,0);mark('短脚',.1,1.1,-short);mark('豆状突起',-1,1.3-long,.8);
      }else if(id==='stapes'){
        out.step=.103;out.holes=1;
        const plate=dim('plate','底板の長径',3,2.6,3.5);
        const gap=dim('crura','前後脚の間隔',1.9,1.6,2.3);
        const high=dim('arch','アーチ高',2.6,2.1,3.1);
        const thick=dim('leg','脚の太さ',.4,.3,.6,.05)/2;
        b(-1.25,0,0,.25,.68,plate/2,.15);
        for(const s of [-1,1]){
          path([[-1.25,0,s*gap*.42,thick,.3,thick],[0,0,s*gap*.5,thick,.29,thick],
            [high-1.25,0,0,thick+.08,.32,thick+.07]],.1);
        }
        b(high-1.2,0,0,.42,.53,.52,.12);
        cut(high-.5,0,0,.44,.49,.52,.05);
        mark('アブミ骨底',-1.25,0,0);mark('前脚',0,0,gap/2);mark('後脚',0,0,-gap/2);
        mark('脚間孔',0,0,0);mark('アブミ骨頭',high-1.2,0,0);
      }
    }
    // Coordinates are in the unmirrored frame even for the right-hand part.
    return out;
  }
  S.detailBone=detailBone;
  S.digitLengths=digitLengths;
})(AltSolid);
