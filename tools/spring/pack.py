import json, numpy as np, os, math
from pathlib import Path
from scipy.integrate import solve_ivp
def simple(data):
 p=np.array(data);i,j=np.triu_indices(len(p)-1,2);
 m=(np.maximum(p[i],p[i+1])>=np.minimum(p[j],p[j+1])).all(axis=1)& (np.maximum(p[j],p[j+1])>=np.minimum(p[i],p[i+1])).all(axis=1)
 i=i[m];j=j[m]
 def side(i,j):
  a=p[i+1]-p[i];b=p[j]-p[i];return a[:,0]*b[:,1]-b[:,0]*a[:,1]
 return not ((side(i,j)*side(i,j+1)<=0)&(side(j,i)*side(j,i+1)<=0)).any()
from model import Spring
def load(key,n):
 a=[json.loads(x) for x in open(key+'.ndjson')][:n+1]
 assert len(a)==n+1
 return a
main=load('main400',88)
hair=list(reversed(load('neg400',44)))[:-1]+load('pos400',44)
def norm(v): return round(v,7)
def make(a,ishair):
 m=Spring(400,ishair)
 q,T,U=[np.array([v[k] for v in a]) for k in ['q','T','U']]
 zero=44 if ishair else 0
 T[zero]=0; U[zero]=0
 assert np.all(np.diff(T)>0)
 assert np.allclose(np.diff(q),.05)
 assert all(simple(v["points"]) for v in a)
 assert all(v['error']<1e-7 and v['inner']>=-1e-6 and v['outer']>=-1e-6 and v['gap']>=-1e-6 for v in a)
 work=np.cumsum(np.r_[0,.025*(T[1:]+T[:-1])]);work-=work[zero]
 mask=(q>=-.0001)&(q<=3.6)
 print('integration',max(abs(work-U)),max(abs((T[1:-1]-(U[2:]-U[:-2])/.1)[mask[1:-1]])),max(abs((T[1:-1]-(U[2:]-U[:-2])/.1))),max(v['error'] for v in a))
 k=(T[zero+1]-T[max(0,zero-1)])/(.1 if ishair else .05)
 J=k*1.e-3/(8*np.pi)**2 if ishair else 6.92e-9
 C=2*.02*8*np.pi*J if ishair else 50e-9
 def rhs(t,y):
  return [y[1],(-.001*np.interp(y[0],q,T)-C*y[1])/J,C*y[1]**2]
 def stop(t,y):return y[0]
 stop.terminal=True;stop.direction=-1
 fun=solve_ivp(rhs,(0,1.0 if ishair else .02),[2.2,0,0],events=None if ishair else stop,max_step=1e-4 if ishair else 1e-6,rtol=1.e-10,atol=1e-12)
 print('J,c,final t,angle,speed,loss',J,C,fun.t[-1],fun.y[:,-1], 'E',np.interp(fun.y[0,-1],q,U)+.5*J*fun.y[1,-1]**2*1e3+fun.y[2,-1]*1e3)
 return dict(arc=norm(m.len),B=norm(m.B),err=float(max(abs(work-U))),k=k,J=J,C=C,t=[norm(float(v)) for v in T],u=[norm(float(v)) for v in U],ref=[float(fun.t[-1]),*fun.y[:,-1].tolist()],stress=[round(v['stress'],2) if i!=zero else 0 for i,v in enumerate(a)],touch=[v['touch'] for v in a],gap=[norm(v['gap']) for v in a],mom=[(np.rint(np.array(v['m'])*10000)).astype(int).tolist() if i!=zero else [0]*399 for i,v in enumerate(a)],pts=[(np.rint(1e5*np.array(v['points']).reshape(-1))).astype(int).tolist() for v in a])
models=[make(main,False),make(hair,True)]
print('meshes')
for k,n in [('main200',44),('main400',88),('main800',44)]:
 a=load(k,n)
 print(k,a[n//2]['T'],a[-1]['T'],next(v['q'] for v in a if v['touch']))
Path('records.json').write_text(json.dumps(models,separators=(',',':')))

