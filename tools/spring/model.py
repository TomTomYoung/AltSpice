import os
os.environ['OPENBLAS_NUM_THREADS']='1'
os.environ['OMP_NUM_THREADS']='1'
import casadi as c, numpy as np, sys, time
from scipy.spatial import cKDTree
from math import sin,cos,pi
def dist2(ax,ay,bx,by,px=0.,py=0.):
 dx,dy=bx-ax,by-ay
 f=c.fmin(1,c.fmax(0,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy+1.e-18)))
 return (ax+f*dx-px)**2+(ay+f*dy-py)**2
class Spring:
 def __init__(self,n,hair,block=True):
  self.n=n; self.hair=hair
  self.a,self.b,self.t,self.w,self.core,self.out=(.76,4.7,.144,.22,.68,5.8) if hair else (.78,4.33,.144,.67,.68,4.55)
  self.E=190000.; self.B=self.E*self.w*self.t**3/12
  angles=np.linspace(0,8*pi,n+1)
  ref=(self.a+(self.b-self.a)*angles/(8*pi))*np.exp(angles*1j)
  self.lengths=np.abs(np.diff(ref));self.len=self.lengths.sum()
  self.A=np.unwrap(np.angle(np.diff(ref)));self.D=np.diff(self.A)
  self.ds=(self.lengths[1:]+self.lengths[:-1])/2
  self.s0=np.r_[ref.real,ref.imag,self.A]
  self.state=self.s0.copy()
  self.block=block;self.solver=self.make([])
 def make(self,pairs):
  n=self.n
  X=c.SX.sym('x',3*n+2);q=c.SX.sym('q')
  x=X[:n+1];y=X[n+1:2*n+2];a=X[2*n+2:]
  f=.5*c.sum1((a[1:]-a[:-1]-self.D)**2/self.ds)
  g=[x[0]-self.a*c.cos(q),y[0]+self.a*c.sin(q),x[-1]-self.b,y[-1],a[0]-self.A[0]+q,a[-1]-self.A[-1],x[1:]-x[:-1]-self.lengths*c.cos(a),y[1:]-y[:-1]-self.lengths*c.sin(a)]
  if self.block:
   g+=[dist2(x[:-1],y[:-1],x[1:],y[1:])-(self.core+self.t/2)**2]
   if not self.hair:g+=[(self.out-self.t/2)**2-x*x-y*y]
  if len(pairs):
   u,v=np.array(pairs).T;g+=[dist2(x[v],y[v],x[v+1],y[v+1],x[u],y[u])-self.t**2]
  g=c.vertcat(*g);count=g.numel()
  solver=c.nlpsol('rod','ipopt',dict(x=X,f=f,g=g,p=q),{'ipopt.sb':'yes','print_time':False,'ipopt.print_level':0,'ipopt.tol':1.e-9,'ipopt.constr_viol_tol':1.e-9,'ipopt.bound_relax_factor':0.,'ipopt.mu_strategy':'adaptive','ipopt.max_iter':100})
  hi=np.zeros(count);hi[6+2*n:]=np.inf
  return solver,hi
 def gaps(self,p):
  # all nonlocal points within a search radius of any segment
  z=np.c_[p.real,p.imag];d=np.diff(z,axis=0)
  mids=(z[:-1]+z[1:])/2
  lim=2.0
  ij=cKDTree(z).sparse_distance_matrix(cKDTree(mids),lim+max(self.lengths)/2,output_type='coo_matrix')
  i,j=ij.row,ij.col
  arc=np.r_[0,np.cumsum(self.lengths)]
  mask=np.minimum(abs(arc[i]-arc[j]),abs(arc[i]-arc[j+1]))>1.0
  i,j=i[mask],j[mask];v=z[i]-z[j];dd=d[j];f=np.clip((v*dd).sum(axis=1)/(dd*dd).sum(axis=1),0,1)
  r=np.linalg.norm(v-f[:,None]*dd,axis=1)
  return i,j,r
 def solve(self,q):
  n=self.n;x0=self.state;solver,hi=self.solver;pairs=set()
  for k in range(12):
   ans=solver(x0=x0,p=q,lbg=0,ubg=hi);s=solver.stats()
   if not s['success']:raise RuntimeError((q,s['return_status'],k,len(pairs)))
   w=ans['x'].full().ravel();p=w[:n+1]+1j*w[n+1:2*n+2];a=w[2*n+2:]
   i,j,g=self.gaps(p);viol=g<self.t-2.e-7
   if not self.block or not viol.any():break
   close=g<self.t+.009
   pairs.update(zip(i[close].tolist(),j[close].tolist()))
   solver,hi=self.make(sorted(pairs));x0=w
  else:raise RuntimeError(('contact',q,min(g)))
  la=ans['lam_g'].full().ravel()
  self.state=w
  T=self.B*(la[0]*self.a*sin(q)+la[1]*self.a*cos(q)+la[4])
  M=self.B*(np.diff(a)-self.D)/self.ds
  U=self.B*float(ans['f'])
  d=np.diff(p);z=p[:-1];ar=abs(z+np.clip(-(z*np.conj(d)).real/abs(d)**2,0,1)*d)-self.core-self.t/2
  wall=self.out-self.t/2-abs(p)
  at=np.where(ar<2.e-6)[0];ot=np.where(wall<2.e-6)[0] if not self.hair else np.array([],dtype='int')
  return dict(q=q,T=T,U=U,stress=float(abs(M).max()*6/(self.w*self.t**2)),inner=ar.min(),outer=wall.min(),gap=min(2.0,min(g,default=2.0))-self.t,ar=at.tolist(),wall=ot.tolist(),touch=np.unique(i[g<self.t+2.e-6]).tolist(),points=np.c_[p.real,p.imag].round(6).tolist(),m=M.round(6).tolist(),error=float(abs(abs(d)-self.lengths).max()),iter=s['iter_count'],passes=k+1)
if __name__=='__main__':
 import json
 nm=sys.argv[1];r=Spring(int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]));step=float(sys.argv[5]);nstep=int(sys.argv[6]);data=[];now=time.time()
 print(r.len,r.B)
 with open(nm+'.ndjson','w') as f:
  for j in range(nstep+1):
   v=r.solve(j*step);data.append(v);f.write(json.dumps(v)+'\n');f.flush()
   print(j,*[round(v[k],6) for k in ['q','T','U','inner','outer','gap']],round(v['stress']),len(v['ar']),len(v['wall']),len(v['touch']),v['passes'],round(time.time()-now,1),flush=True)

