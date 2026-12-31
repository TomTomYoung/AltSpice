"""Independent CST assembly and sparse solve on the app's posed tetrahedra."""
import json
from pathlib import Path
import subprocess
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve

root=Path(__file__).resolve().parents[1]
js="""
const fs=require('fs'),vm=require('vm');
vm.runInThisContext(fs.readFileSync('three.r160.js','utf8'));
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-export','solid-sections',
  'skull-vault','skull-base','skull-face','solid-skull',
  'solid-fields','solid-ends','solid-teeth','anatomy-bite','solid-muscle','anatomy-detail','anatomy-bones','anatomy',
  'anatomy-body-fem'])require('./'+f);
const A=AltSolid.anatomy,B=AltSolid.bodyFEM,model=A.build(A.defaults());
const run=B.study(model,{Lfemur:{linked:true},Lradius:{linked:true},Lmasseter:{fine:true}});
for(const id of ['Lbiceps','Lfemur','Lradius','Lmasseter','Lrib1','Lstapes']){
 const a=run(model.parts.get(id));
 console.log(JSON.stringify({id,nodes:a.mesh.nodes.map(v=>v.toArray()),nu:a.opt.nu,
  fixed:[...a.fixed],f:[...a.loads],u:a.displacements.map(v=>v.toArray()),s:[...a.tensor],
  cells:a.mesh.bricks.flatMap(b=>b.tets.map((t,k)=>[...t,b.stiffness[k],b.E,...(b.s0||[0,0,0,0,0,0])]))}));
}
"""
output=subprocess.check_output(['node','-e',js],cwd=root,text=True)
for line in output.splitlines():
    case=json.loads(line)
    nodes=np.array(case['nodes'])
    cells=np.array(case['cells'])
    tet=cells[:,:4].astype(int)
    xyz=nodes[tet]
    nu=case['nu']
    G=1/(2*(1+nu))
    lam=nu/((1+nu)*(1-2*nu))
    D=np.diag([2*G]*3+[G]*3)
    D[:3,:3]+=lam
    M=np.concatenate([np.ones((len(tet),4,1)),xyz],axis=2)
    vol=np.abs(np.linalg.det(M))/6*cells[:,4]
    grad=np.linalg.inv(M)[:,1:,:]
    B=np.zeros((len(tet),6,12))
    for k in range(3):
        B[:,k,k::3]=grad[:,k,:]
        j=(k+1)%3
        B[:,3+k,k::3]=grad[:,j,:]
        B[:,3+k,j::3]=grad[:,k,:]
    dofs=(3*tet[:,:,None]+np.arange(3)).reshape(-1,12)
    Km=(B.transpose(0,2,1)@D@B)*(vol*cells[:,5])[:,None,None]
    row,col=np.broadcast_arrays(dofs[:,:,None],dofs[:,None,:])
    n=nodes.size
    K=coo_matrix((Km.ravel(),(row.ravel(),col.ravel())),shape=(n,n)).tocsr()
    free=np.repeat(np.array(case['fixed'])<0,3)
    rhs=np.array(case['f'],dtype=float)
    np.add.at(rhs,dofs,-np.einsum('ijk,ij,i->ik',B,cells[:,6:],vol))
    u=np.zeros(n)
    u[free]=spsolve(K[free][:,free],rhs[free])
    s=cells[:,6:]+cells[:,5,None]*np.einsum('ijk,ik->ij',D@B,u[dofs])
    error_u=np.max(np.abs(u-np.ravel(case['u'])))
    error_s=np.max(np.abs(s.ravel()-case['s']))
    print(case['id'],len(tet),'max abs errors in mm / MPa',error_u,error_s,flush=True)
    assert error_u<1e-6 and error_s<1e-6
