// C++17. Discrete triangle intersection audit. Positive result includes contact.
// First sort along AP, reject by boxes. Separating axes include the in-plane
// normals for coplanar triangles. Ignore topology neighbours with common ids.
#include <algorithm>
#include <vector>
#include <cmath>
#include <iostream>
#include <cstdint>
#include <limits>
using namespace std;
struct V{
 double x,y,z;
 V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
 double dot(V b)const{return x*b.x+y*b.y+z*b.z;}
 V cross(V b)const{return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
};
struct Tri{ int i[3]; V lo,hi,p[3],e[3],n;};
bool sep(const Tri&a,const Tri&b,V n){
 double l2=n.dot(n);if(l2<1e-24)return false;
 double tol=1.e-8*sqrt(l2);
 double a1=n.dot(a.p[1]-a.p[0]),a2=n.dot(a.p[2]-a.p[0]);
 double b0=n.dot(b.p[0]-a.p[0]),b1=n.dot(b.p[1]-a.p[0]),b2=n.dot(b.p[2]-a.p[0]);
 return max({0.,a1,a2})+tol<min({b0,b1,b2})||max({b0,b1,b2})+tol<min({0.,a1,a2});
}
bool touch(const Tri&a,const Tri&b){
 if(sep(a,b,a.n)||sep(a,b,b.n))return false;
 for(auto p:a.e)for(auto q:b.e)if(sep(a,b,p.cross(q)))return false;
 for(auto p:a.e)if(sep(a,b,p.cross(a.n)))return false;
 for(auto p:b.e)if(sep(a,b,p.cross(b.n)))return false;
 return true;
}
int main(){
 ios::sync_with_stdio(false); cin.tie(nullptr);
 int nv,nf;const double eps=1.e-8;
 while(cin.read((char*)&nv,4)&&cin.read((char*)&nf,4)){
  vector<V> v(nv);cin.read((char*)v.data(),24*nv);
  vector<Tri> f(nf);double area=1e50;int deg=0;
  for(auto &a:f){
   cin.read((char*)a.i,12);a.lo={1e20,1e20,1e20};a.hi={-1e20,-1e20,-1e20};
   for(int j=0;j<3;j++){
    V b=a.p[j]=v.at(a.i[j]);
    a.lo={min(a.lo.x,b.x),min(a.lo.y,b.y),min(a.lo.z,b.z)};
    a.hi={max(a.hi.x,b.x),max(a.hi.y,b.y),max(a.hi.z,b.z)};
   }
   for(int j=0;j<3;j++)a.e[j]=a.p[(j+1)%3]-a.p[j];
   a.n=a.e[0].cross(a.e[1]);double s=.5*sqrt(a.n.dot(a.n));area=min(area,s);deg+=s<1e-10;
  }
  sort(f.begin(),f.end(),[](const Tri&a,const Tri&b){return a.lo.x<b.lo.x;});
  long long count=0,hits=0;
  for(int i=0;i<nf;i++){
   auto &a=f[i];
   for(int j=i+1;j<nf;j++){
    auto &b=f[j]; if(b.lo.x>a.hi.x+eps)break;
    if(b.lo.y>a.hi.y+eps||a.lo.y>b.hi.y+eps||b.lo.z>a.hi.z+eps||a.lo.z>b.hi.z+eps)continue;
    bool adj=false;for(int x:a.i)for(int y:b.i)adj|=x==y;if(adj)continue;
    count++;hits+=touch(a,b);
   }
  }
  cout<<hits<<' '<<count<<' '<<deg<<' '<<area<<'\n';
 }
}
