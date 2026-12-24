// Shared source for the interactive circuit guide and the AltSpice reader.
// Only predefined discrete choices can appear in a URL.
(function(root) {
  'use strict';
  const list=[];
  function lesson(id,title,control,labels,tokens,rows) {
    const cases=tokens.map((value,i)=>{
      const lines=rows.map(line=>line.replaceAll('@',value));
      if (!lines.some(line=>/^\.(?:ac|tran|dc)\b/i.test(line))) lines.push('.OP');
      return {label:labels[i],netlist:['* '+title+' / '+control+' '+labels[i],...lines,'.END'].join('\n')};
    });
    list.push({id,title,control,cases});
  }
  const r=['4.7 kΩ','10 kΩ','22 kΩ'], rv=['4.7k','10k','22k'];
  const times=['470 Ω','1 kΩ','2.2 kΩ'], tv=['470','1k','2.2k'];
  const gains=['10 kΩ','22 kΩ','47 kΩ'], gv=['10k','22k','47k'];
  const peaks=['3 V','5 V','8 V'], pv=['3','5','8'];
  const supply='V1 IN 0 DC 5', ac='V1 IN 0 AC 1', band='.AC DEC 60 10 100k';
  const rectifier='.MODEL DS D (IS=1e-14 N=1)';
  const bridge=['D1 A OUT DS','D2 B OUT DS','D3 0 A DS','D4 0 B DS','RL OUT 0 1k'];
  lesson('divider','抵抗分圧回路','下側の抵抗 R2',r,rv,[supply,'R1 IN OUT 10k','R2 OUT 0 @']);
  lesson('load','負荷をつないだ分圧回路','負荷抵抗 RL',['1 kΩ','10 kΩ','100 kΩ'],['1k','10k','100k'],
    [supply,'R1 IN OUT 10k','R2 OUT 0 10k','RL OUT 0 @']);
  lesson('led','LED の電流制限','直列抵抗 R1',['220 Ω','330 Ω','680 Ω'],['220','330','680'],
    [supply,'R1 IN OUT @','D1 OUT 0 RED','.MODEL RED D (IS=1e-18 N=2)']);
  lesson('bridge','ホイートストンブリッジ','右下の抵抗 R4',['900 Ω','1 kΩ','1.1 kΩ'],['900','1k','1.1k'],
    [supply,'R1 IN A 1k','R2 A 0 1k','R3 IN B 1k','R4 B 0 @']);
  lesson('charge','RC の充放電','直列抵抗 R1',times,tv,
    ['V1 IN 0 PULSE(0 5 0 1u 1u 5m 12m)','R1 IN OUT @','C1 OUT 0 1u','.TRAN 10u 10m']);
  lesson('coil','RL の電流の立ち上がり','インダクタンス L1',['10 mH','22 mH','47 mH'],['10m','22m','47m'],
    ['V1 IN 0 PULSE(0 1 0 1u 1u 12m 24m)','R1 IN OUT 22','L1 OUT 0 @','.TRAN 10u 8m']);
  lesson('lowpass','RC ローパスフィルタ','直列抵抗 R1',times,tv,[ac,'R1 IN OUT @','C1 OUT 0 100n',band]);
  lesson('highpass','RC ハイパスフィルタ','出力側の抵抗 R1',times,tv,[ac,'C1 IN OUT 100n','R1 OUT 0 @',band]);
  lesson('resonance','直列 RLC の共振','静電容量 C1',['47 nF','100 nF','220 nF'],['47n','100n','220n'],
    [ac,'L1 IN MID 10m','C1 MID OUT @','R1 OUT 0 100','.AC DEC 100 100 100k']);
  lesson('half','半波整流回路','交流のピーク電圧 V1',peaks,pv,
    ['V1 IN 0 SIN(0 @ 50)','D1 IN OUT DS','RL OUT 0 1k',rectifier,'.TRAN 50u 40m']);
  lesson('full','ブリッジ全波整流回路','交流のピーク電圧 V1',peaks,pv,
    ['V1 A B SIN(0 @ 50)',...bridge,rectifier,'.TRAN 50u 40m']);
  lesson('smooth','コンデンサによる平滑','平滑容量 C1',['10 µF','47 µF','220 µF'],['10u','47u','220u'],
    ['V1 A B SIN(0 5 50)',...bridge,'C1 OUT 0 @',rectifier,'.TRAN 50u 100m']);
  lesson('npn','NPN トランジスタのスイッチ','入力電圧 V1',['0 V','0.9 V','5 V'],['0','0.9','5'],
    ['VCC VCC 0 DC 5','V1 IN 0 DC @','RB IN BASE 10k','RC VCC OUT 1k','Q1 OUT BASE 0 QN','.MODEL QN NPN (IS=1e-15 BF=100)']);
  lesson('mos','N チャネル MOSFET のスイッチ','ゲート電圧 V1',['0 V','2 V','5 V'],['0','2','5'],
    ['VCC VCC 0 DC 5','V1 IN 0 DC @','RD VCC OUT 1k','M1 OUT IN 0 0 MN W=10u L=10u','.MODEL MN NMOS (LEVEL=1 VTO=1.5 KP=20m)']);
  lesson('invert','オペアンプの反転増幅','帰還抵抗 RF',gains,gv,
    ['V1 IN 0 DC 0.2','R1 IN FB 10k','RF OUT FB @','E1 OUT 0 0 FB 100k']);
  lesson('noninvert','オペアンプの非反転増幅','帰還抵抗 RF',gains,gv,
    ['V1 IN 0 DC 0.2','R1 FB 0 10k','RF OUT FB @','E1 OUT 0 IN FB 100k']);
  // Coordinates for the editable versions. All electrical connections and
  // values still come from the exact same parsed netlist as the reader.
  function placement(id) {
    const down=[470,210,1], across=[280,110,0];
    const simple={V1:[90,210]};
    const positions={
      divider:{...simple,R1:across,R2:down},
      load:{...simple,R1:across,R2:down,RL:[670,210,1]},
      led:{...simple,R1:across,D1:down},
      charge:{...simple,R1:across,C1:down},
      coil:{...simple,R1:across,L1:down},
      lowpass:{...simple,R1:across,C1:down},
      highpass:{...simple,C1:across,R1:down},
      half:{...simple,D1:across,RL:down},
      resonance:{...simple,L1:[260,110],C1:[420,110],R1:[590,210,1]},
      bridge:{...simple,R1:[290,130,1],R2:[290,290,1],R3:[510,130,1],R4:[510,290,1]},
      npn:{V1:[90,300],RB:[280,250],Q1:[440,250],RC:[460,100,1],VCC:[670,200]},
      mos:{V1:[90,300],M1:[440,250],RD:[460,100,1],VCC:[670,200]},
      invert:{V1:[90,310],R1:[240,260],RF:[420,90,2],E1:[570,240],grounds:{'E1.CP':[420,220,1]}},
      noninvert:{V1:[360,170,1],R1:[160,330,1],RF:[350,60,2],E1:[570,260],grounds:{'V1.-':[220,170,1]}}
    };
    if (id==='full'||id==='smooth') return {
      D1:[90,120,3],D3:[90,300,3],D2:[450,120,3],D4:[450,300,3],
      V1:[270,210,3],RL:[630,210,1],C1:[800,210,1]
    };
    return positions[id];
  }
  function resolve(query) {
    const p=new URLSearchParams(query);
    const item=list.find(x=>x.id===p.get('lesson'));
    const v=p.get('v')??'1';
    return item && /^[012]$/.test(v) ? {item,variant:Number(v),...item.cases[Number(v)]} : null;
  }
  root.CircuitLessons={list,resolve,placement};
  if (typeof module!=='undefined') module.exports=root.CircuitLessons;
})(globalThis);
