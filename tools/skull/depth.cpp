#include <algorithm>
#include <cmath>
using namespace std;
extern "C" void depth(int n,float *p,int *ix,int w,float *z){
for(int j=0;j<n;j++){
 float *a=p+ix[j*3]*3,*b=p+ix[j*3+1]*3,*c=p+ix[j*3+2]*3;
 float u=b[0]-a[0],v=b[1]-a[1],r=c[0]-a[0],s=c[1]-a[1],d=u*s-v*r;
 if(d==0)continue;
 for(int y=max(0,(int)ceil(min({a[1],b[1],c[1]})));y<=min(w-1,(int)floor(max({a[1],b[1],c[1]})));y++)
 for(int x=max(0,(int)ceil(min({a[0],b[0],c[0]})));x<=min(w-1,(int)floor(max({a[0],b[0],c[0]})));x++){
 float l=((x-a[0])*s-(y-a[1])*r)/d,h=(u*(y-a[1])-v*(x-a[0]))/d;
 if(l>=0&&h>=0&&l+h<=1.0000001f)z[y*w+x]=max(z[y*w+x],a[2]*(1-l-h)+l*b[2]+h*c[2]);
 }
}
}
