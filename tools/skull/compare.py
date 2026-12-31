"""Project CT, previous and current skull exports at equal height, using depth.cpp."""
import json, ctypes as c, base64
from pathlib import Path
import vtk
import numpy as np
from scipy.ndimage import gaussian_filter as blur, label
from vtk.util.numpy_support import numpy_to_vtk, vtk_to_numpy
dep=c.CDLL('./depth.so').depth
def geometry(name):
    if name=='CT':
        reader=vtk.vtkSTLReader()
        reader.SetFileName('cran-ref/CT122.stl')
        reader.Update()
        m=reader.GetOutput()
        v=vtk_to_numpy(m.GetPoints().GetData()).astype(float)[:,[0,2,1]]*[1,1,-1]
        f=vtk_to_numpy(m.GetPolys().GetConnectivityArray()).reshape(-1,3)
        pieces=[(v,f)]
    else:
        pieces=[(np.array(v).reshape(-1,3),np.array(t).reshape(-1,3))
                for v,t in json.loads(Path(name+'obj.json').read_text()).values()]
        assert len(pieces)==54
    points=np.vstack([v for v,f in pieces])
    low,high=points.min(0),points.max(0)
    return [((v-(low+high)*.5)*532/(high[1]-low[1]),f) for v,f in pieces]

def project(obj,deg):
    t=np.deg2rad(deg)
    cs,sn=np.cos(t),np.sin(t)
    rotation=np.array([[cs,0,sn],[0,-1,0],[-sn,0,cs]])
    z=np.full((600,600),-1e3,dtype='f')
    for v,f in obj:
        q=np.require(v@rotation+[300,300,0],'f','C')
        ix=np.require(f,np.int32,'C')
        dep(len(f),c.c_void_p(q.ctypes.data),c.c_void_p(ix.ctypes.data),600,c.c_void_p(z.ctypes.data))
    return z

def draw(z):
    # Derive illumination from the depth surface. Measure silhouettes before shading.
    m=z>-999
    a,c=label(m,np.ones((3,3)))
    m&=np.bincount(a.ravel())[a]>400
    left=m.argmax(1)
    right=600-m[:,::-1].argmax(1)
    v,u=np.gradient(blur(z,.95))
    occ=sum([np.clip((blur(np.maximum(z,-100),a)-z)/a,0,1) for a in [4,8,15,35]])/4
    light=(.50+.55*(.8+.4*u+.6*v)/np.sqrt(1+u*u+v*v))*(1-.72*occ)
    pixels=np.where(z>-999,np.minimum(255,light*224),23).astype('uint8')
    img=vtk.vtkImageData()
    img.SetDimensions(600,600,1)
    img.GetPointData().SetScalars(numpy_to_vtk(pixels[::-1].flatten(),deep=True))
    w=vtk.vtkJPEGWriter()
    w.SetInputData(img)
    w.SetQuality(94)
    w.WriteToMemoryOn()
    w.Write()
    jpeg=base64.b64encode(vtk_to_numpy(w.GetResult()).tobytes()).decode('ascii')
    rows=np.column_stack((left,right))
    rows[~m.any(1)]=0
    return dict(image=jpeg,lines=rows.tolist())

if __name__=='__main__':
    dest=Path(__file__).resolve().parents[2]/'skull-projections.js'
    views={a:[] for a in (0,90,45)}
    for name in ['CT','old','late']:
        parts=geometry(name)
        for angle in views:
            views[angle].append(draw(project(parts,angle)))
    dest.write_text('// CT 122 (exanvub, MIT) and adapted BodyParts3D (DBCLS, CC BY-SA 2.1 JP). See docs/SKULL.md.\n'
                    +'const projections='+json.dumps(views,separators=(',',':'))+';\n')
