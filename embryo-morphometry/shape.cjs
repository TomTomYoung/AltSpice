'use strict'
const {min,max}=Math
function centre(p){
 const mx=[0,1].map(j=>{const a=p.map(x=>x[j]);return (max(...a)+min(...a))/2})
 return p.map(v=>v.map((x,i)=>x-mx[i]))
}
function contour(ds){return centre(ds.p.map(([x,y,z])=>[x,z]))}
function lines(poly,x){
 let ys=[]
 for(let i=0;i<poly.length;i++){
  const [a,b]=poly[i],[c,d]=poly[(i+1)%poly.length]
  if((a>x)!=(c>x))ys.push(b+(d-b)*(x-a)/(c-a))
 }
 ys.sort((a,b)=>a-b)
 const r=[];for(let j=0;j+1<ys.length;j+=2)r.push([ys[j],ys[j+1]])
 return r
}
function iou(a,b,dx=.1){
 let area=0,isect=0
 for(let x=-200+dx/2;x<200;x+=dx){
  const A=lines(a,x),B=lines(b,x)
  for(const [p,q] of A){area+=q-p;for(const [r,s] of B)isect+=max(0,min(q,s)-max(p,r))}
  for(const [r,s] of B)area+=s-r
 }
 return isect/(area-isect)
}
const span=(p,j)=>max(...p.map(x=>x[j]))-min(...p.map(x=>x[j]))
module.exports={centre,contour,span,iou}
