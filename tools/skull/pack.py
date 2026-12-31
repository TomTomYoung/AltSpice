"""Pack a watertight resliced 22-bone drawing in the script folder, in millimetres."""
import base64, json
from pathlib import Path
from bake import names, size, np
root=Path(__file__).resolve().parents[2]
def delta(buf,values):
    for i in np.diff(np.r_[0,values]).tolist():
        n=2*i if i>=0 else -2*i-1
        while n>127:
            buf.append((n&127)|128)
            n>>=7
        buf.append(n)
def pack(key,i):
    o=np.load('baked/'+key+'.npz')
    p,f=o['v'],o['f']
    # Order vertices by first traversal to reduce index residuals.
    first,ind=np.unique(f.ravel(),return_index=True)
    order=first[ind.argsort()]
    f=order.argsort()[f]
    v=np.rint(p[order]*500).astype(int)
    a,b,c=v[f].transpose(1,0,2)
    assert np.all(np.linalg.norm(np.cross(b-a,c-a),axis=1)>0)
    e,d=f.ravel(),f[:,[1,2,0]].ravel()
    assert np.array_equal(np.sort(e*len(v)+d),np.sort(d*len(v)+e))
    assert len(np.unique(e*len(v)+d))==len(e)
    buf=bytearray()
    for col in v.T:delta(buf,col)
    delta(buf,e)
    return dict(fma=i,step={'Lmaxilla':.39,'Rmaxilla':.35}.get(key,size[key.lstrip('LR')][0]),vertices=len(v),faces=len(f),
                genus=int(1-(len(v)-len(f)/2)/2),data=base64.b64encode(buf).decode())
header="""// Resliced, registered and retopologised by tools/skull. See docs/SKULL.md.
// BodyParts3D, (c) The Database Center for Life Science licensed under CC Attribution-Share Alike 2.1 Japan.
// Adapted data in this file: https://creativecommons.org/licenses/by-sa/2.1/jp/
"""
for region,ids in [('vault',['frontal','occipital','parietal','temporal']),('face',['maxilla','zygomatic','jaw','nasal']),('base',['sphenoid','ethmoid','vomer','palatine','lacrimal','concha'])]:
    parts={k:pack(k,i) for i,k in names.items() if k.lstrip('LR') in ids}
    payload=',\n'.join(json.dumps(k)+':'+json.dumps(v,separators=(',',':')) for k,v in parts.items())
    (root/('skull-'+region+'.js')).write_text(header+'Object.assign(AltSolid.skullData??={}, {\n'+payload+'\n});\n')
