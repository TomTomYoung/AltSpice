// Limits of size. Internal units are mm. Each row stores lower and upper limits, never +/- half of a nominal diameter.
// M: d, pitch, lower & upper normal engagement lengths, then d,d2,D2,D1 in micrometres.
// JIS B 0209-2:2001, fit medium. Source links in elements.html.
const metricLimits=[
[1,.25,.6,1.7,933,1000,785,838,838,894,729,785],
[1.2,.25,.6,1.7,1133,1200,985,1038,1038,1094,929,985],
[1.4,.3,.7,2,1325,1400,1149,1205,1205,1265,1075,1142],
[1.6,.35,.8,2.6,1496,1581,1291,1354,1373,1458,1221,1321],
[1.8,.35,.8,2.6,1696,1781,1491,1554,1573,1658,1421,1521],
[2,.4,1,3,1886,1981,1654,1721,1740,1830,1567,1679],
[2.5,.45,1.3,3.8,2380,2480,2117,2188,2208,2303,2013,2138],
[3,.5,1.5,4.5,2874,2980,2580,2655,2675,2775,2459,2599],
[3.5,.6,1.7,5,3354,3479,3004,3089,3110,3222,2850,3010],
[4,.7,2,6,3838,3978,3433,3523,3545,3663,3242,3422],
[5,.8,2.5,7.5,4826,4976,4361,4456,4480,4605,4134,4334],
[6,1,3,9,5794,5974,5212,5324,5350,5500,4917,5153],
[8,1.25,4,12,7760,7972,7042,7160,7188,7348,6647,6912],
[10,1.5,5,15,9732,9968,8862,8994,9026,9206,8376,8676],
[8,1,3,9,7794,7974,7212,7324,7350,7500,6917,7153],
[10,1.25,4,12,9760,9972,9042,9160,9188,9348,8647,8912]
];
// UN: number or fraction, TPI, then d,d2,D2,D1 in 0.0001 inch. 2A/2B.
const inchLimits=[
['#0',80,563,595,496,514,519,542,465,514],
['#1',64,686,724,603,623,629,655,561,623],
['#2',56,813,854,717,738,744,772,667,737],
['#3',48,938,983,825,848,855,885,764,845],
['#4',40,1061,1112,925,950,958,991,849,939],
['#5',40,1191,1242,1054,1080,1088,1121,979,1062],
['#6',32,1312,1372,1141,1169,1177,1214,1040,1140],
['#8',32,1571,1631,1399,1428,1437,1475,1300,1390],
['#10',24,1818,1890,1586,1619,1629,1672,1450,1560],
['#12',24,2078,2150,1845,1879,1889,1933,1710,1810],
['1/4',20,2408,2489,2127,2164,2175,2224,1960,2070],
['1/4',28,2425,2490,2225,2258,2268,2311,2110,2200],
['5/16',18,3026,3113,2712,2752,2764,2817,2520,2650],
['5/16',24,3042,3114,2806,2843,2854,2902,2670,2770],
['3/8',16,3643,3737,3287,3331,3344,3401,3070,3210],
['3/8',24,3667,3739,3430,3468,3479,3528,3300,3400]
];
// S: pitch in mm, then es_G and tolerances TD2(3,4), TD1(5,6), Td(3), Td2(5) in µm.
// ISO 1501:2009 Tables 2,4,6. Class 6 for D1 is absent at the two smallest pitches.
const miniature=[
[.3,.08],[.35,.09],[.4,.1],[.45,.1],[.5,.125],[.55,.125],[.6,.15],[.7,.175],[.8,.2],[.9,.225],
[1,.25],[1.1,.25],[1.2,.25],[1.4,.3]
];
const sTol={
 .08:[6,14,20,17,null,16,20],.09:[6,16,22,22,null,18,22],.1:[6,18,24,26,38,20,24],
 .125:[8,18,26,35,55,20,26],.15:[8,20,28,46,66,25,28],.175:[10,22,32,53,73,25,32],
 .2:[10,26,36,57,77,30,36],.225:[10,30,40,64,81,30,40]
};
const um=x=>Math.round(x*1000);
const round6=x=>Number(x.toFixed(6));
function threadLimits(r,pair='4H5'){
 let values,engage=null,standard,classes;
 if(r.family==='M'){
   const row=metricLimits.find(([d,P])=>d===r.d&&P===r.P);
   if(!row)return null;
   values=row.slice(4);engage=row.slice(2,4);standard='JIS B 0209-2:2001';
   classes=r.d<=1.4?['6h','5H']:['6g','6H'];
 }else if(r.family==='UN'){
   const row=inchLimits.find(([n,t])=>n===r.name&&r.pf===t);
   if(!row)return null;
   values=row.slice(2).map(x=>x*2.54);standard='ASME B1.1-2024';classes=['2A','2B'];
 }else{
   const d=um(r.d),d2=um(r.d2),D1=um(r.D1),P=r.P;
   if(r.family==='S'){
     const [es,t3,t4,t5,t6,td,tp]=sTol[P],g=pair.includes('G'),ti=pair.endsWith('6')?t6:t5;
     if(!ti||!['4H5','4H6','3G5','3G6'].includes(pair))return null;
     const min=d2+(g?es:0);
     values=[d-td,d,d2-tp,d2,min,min+(g?t3:t4),D1,D1+ti];
     standard='JIS B 0201:2017';classes=['5h3',pair];
   }else if(r.family==='UNM'){
     const td=um(.12*P+.006),tp=um(.08*P+.008),ti=um(.32*P+.012);
     values=[d-td,d,d2-tp,d2,d2,d2+tp,D1,D1+ti];
     standard='ASME B1.10M-2004 (S2024)';classes=['UNM','UNM'];
   }else return null;
 }
 const pairs=Array.from({length:4},(_,i)=>values.slice(2*i,2*i+2).map(x=>round6(x/1000)));
 return {standard,classes,engage,pairs,gap:[round6(values[4]-values[3]),round6(values[5]-values[2])]};
}
function gearLimits(r,A=6){
 if(!Number.isInteger(A)||A<1||A>11||!(r.b>=4&&r.b<=1200&&r.m>=.5&&r.m<=70))return null;
 const f=Math.pow(2,(A-5)/2),m=r.m,b=Math.sqrt(r.b);
 function limit(t){
   const x=t*f,step=x<5?.1:x<=10?.5:1;
   return round6(Math.round(x/step+1e-10)*step);
 }
 if(![r.d1,r.d2].every(d=>d>=5&&d<=15000)||![r.z1,r.z2].every(z=>z>=5&&z<=1000))return null;
 return [r.d1,r.d2].map(d=>{
   const a=.4*m+.001*d+4,c=.55*m+5,h=.05*Math.sqrt(d)+.35*b+4,g=.07*Math.sqrt(d)+.45*b+4;
   return [.001*d+.4*m+5,.002*d+.55*Math.sqrt(d)+.7*m+12,a,c,Math.hypot(a,c),h,g,Math.hypot(h,g)].map(limit);
 });
}
const gearTests=['単一ピッチ fp','累積ピッチ Fp','歯形勾配 fHα','歯形形状 ffα','全歯形 Fα','歯すじ勾配 fHβ','歯すじ形状 ffβ','全歯すじ Fβ'];
function rangeRows(p,r,A,pair){
 if(p===3){
   const q=gearLimits(r,A);
   return q?q.flatMap((limits,j)=>limits.map((hi,i)=>({id:'g'+j+'_'+i,label:(j?'出力 ':'入力 ')+gearTests[i],lo:[0,2,5].includes(i)?-hi:0,hi,unit:'µm'}))):[];
 }
 const t=threadLimits(r,pair);
 if(!t)return [];
 const names=['おねじ外径 d','おねじ有効径 d₂','めねじ有効径 D₂','めねじ内径 D₁'];
 return t.pairs.map(([lo,hi],i)=>({id:'d'+i,label:names[i],lo,hi,unit:'mm',side:i<2?'male':'female'}));
}
if(typeof module!=='undefined')module.exports={gearLimits,threadLimits,rangeRows,miniature,metricLimits,inchLimits};
