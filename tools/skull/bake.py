"""Reconstruct neutral plates from BodyParts3D v3.0 binary STLs and neutral dental axes.
Run from a build folder with cran-ref/FMA-number.stl (digits only), sockets.json and baked/.
NumPy, SciPy, VTK 9.3.1. See docs/SKULL.md for provenance and attribution.
"""
import numpy as np, json, sys, os
from scipy.ndimage import gaussian_filter, binary_closing
import vtk
from vtk.util.numpy_support import vtk_to_numpy, numpy_to_vtk

names=dict(zip('52734 52735 52736 52740 9710 52748 52738 52739 52788 52789 52892 52893 53645 53646 53647 53648 53649 53650 53655 53656 54737 54738'.split(),
               'frontal occipital sphenoid ethmoid vomer jaw Rtemporal Ltemporal Rparietal Lparietal Rzygomatic Lzygomatic Rlacrimal Llacrimal Rnasal Lnasal Rmaxilla Lmaxilla Rpalatine Lpalatine Rconcha Lconcha'.split()))
# Horizontal section spacing (mm), target triangles. Retain the two sides separately.
size=dict(frontal=(.58,22000),occipital=(.55,18000),parietal=(.58,16500),temporal=(.44,13500),
          sphenoid=(.42,17400),ethmoid=(.28,11300),vomer=(.23,3400),nasal=(.16,2600),jaw=(.38,22800),
          maxilla=(.32,17500),zygomatic=(.27,7000),lacrimal=(.15,2200),palatine=(.23,4900),concha=(.19,3200))

def read(i,k):
    r=vtk.vtkSTLReader()
    r.SetFileName('cran-ref/'+i+'.stl')
    r.Update()
    g=r.GetOutput()
    a=vtk_to_numpy(g.GetPoints().GetData())
    a[:]=a[:,[0,2,1]]*[1,1,-1]
    x,y,z=a.T
    x[:]=(x+.68)*1.078
    y[:]=(y-1468)*1.07
    z-=92
    z+=3.2*np.exp(-((z-12)/23)**2)
    if k=='jaw':
        y+=np.minimum(0,y+7)*.24
        z+=4.6*np.exp(-((z-85)/15)**2-((y+17)/19)**2)
    g.GetPoints().Modified()
    return g

def sections(g,h,kind,sign):
    b=np.array(g.GetBounds()).reshape(3,2)
    if kind=='jaw':
        b[2,1]=96
    if kind=='maxilla':
        b[1,0],b[2,0]=3,29
    origin=b[:,0]-h*4.21
    dims=np.ceil((b[:,1]-origin)/h).astype(int)+6
    st=vtk.vtkPolyDataToImageStencil()
    st.SetInputData(g)
    st.SetOutputOrigin(*origin)
    st.SetOutputSpacing(h,h,h)
    st.SetOutputWholeExtent(0,dims[0]-1,0,dims[1]-1,0,dims[2]-1)
    im=vtk.vtkImageStencilToImage()
    im.SetInsideValue(1)
    im.SetOutsideValue(0)
    im.SetOutputScalarTypeToUnsignedChar()
    im.SetInputConnection(st.GetOutputPort())
    im.Update()
    a=vtk_to_numpy(im.GetOutput().GetPointData().GetScalars()).reshape(*dims[::-1])
    z,y,x=[(origin[i]+h*v).astype('f') for i,v in zip((2,1,0),np.ogrid[tuple(slice(0,s) for s in dims[::-1])])]
    if kind in ('maxilla','parietal','sphenoid','temporal','frontal','palatine'):
        a=binary_closing(a,iterations=3 if kind=='maxilla' else 2).astype(np.uint8)
    # Preserve the palate and ascending rami, rebuild the crestal sections
    # around the existing 32 tooth necks and all root axes, including molars.
    if kind in ('jaw','maxilla'):
        upper=kind=='maxilla'
        sockets=json.load(open('sockets.json'))
        for key,rec in sockets.items():
            if key[5] not in (('2' if sign==1 else '1') if upper else '34'):
                continue
            start=np.array(rec['center'])
            for tip in rec['tips']:
                end=np.array(tip)
                i=int(key[-1])
                radius=([4.4,3.9,4.2,4.0,4.3,4.2,4.2,4.2] if upper else
                        [3.7,3.8,4.2,4.5,4.7,5.3,5.2,5.1])[i-1]
                low,high=np.floor((np.minimum(start,end)-radius-origin)/h).astype(int),np.ceil((np.maximum(start,end)+radius-origin)/h).astype(int)
                sl=tuple(slice(l,u) for l,u in zip(np.maximum(1,low)[::-1],np.minimum(dims-1,high)[::-1]))
                X,Y,Z=x[:,:,sl[2]],y[:,sl[1]],z[sl[0]]
                u=(Y-start[1])/(end[1]-start[1])
                t=np.clip(u,0,1)
                r=radius*(1-.29*t)
                dx=X-start[0]-(end[0]-start[0])*t
                dz=Z-start[2]-(end[2]-start[2])*t
                if i>=6:
                    dx*=.91
                    dz*=.83
                a[sl]|=(dx*dx+dz*dz+((u-t)*(end[1]-start[1]))**2<r*r)&(u>-.036)
        if upper:
            a&=(x*sign>.03)|(y>21)
            a&=y>5.9+2.4*np.clip((z-52)/34,0,1)
        else:
            # Slope the retromolar floor into the ascending ramus.
            a&=(y < -5.9-2.5*np.clip((z-52)/30,0,1)+.48*np.maximum(0,np.abs(x)-31)**2+.07*np.maximum(0,42-z)**2)|(y>13)
    # Reinstate small openings suppressed by the source resolution. Work
    # slice by slice and drill along the respective local axes.
    if kind=='temporal':
        a&=~(((z-2.8)**2+(.9*(y-49))**2<4.5**2)&(x*sign>36))
    if kind=='ethmoid':
        for s in (1,-1):
            for z0 in (51,55,59,63):
                a&=~(((x-s*4)**2+(z-z0)**2<1.03**2)&(y>45))
    if kind=='nasal':
        a&=~((x*sign-3.5)**2+(y-61)**2<.85**2)
    if kind=='zygomatic':
        a&=~((x*sign-47)**2+(y-49)**2<1.75**2)
    if kind=='maxilla':
        a&=~(((x*sign-25)**2+(y-38)**2<2.5**2)&(z>61))
    if kind=='palatine':
        a&=~(((x*sign-11)**2+(z-51)**2<2**2)&(y<30))
    if kind=='jaw':
        a&=~(((np.abs(x)-23)**2+(y+22)**2<1.6**2)&(z>67))
    v=gaussian_filter(a.astype('f'),.98 if kind in ('maxilla','jaw') else .84)
    if kind in ('maxilla','jaw'):
        # Blend adjacent dental envelopes into a continuous alveolar process.
        # Keep the outline of the cervical margins and the mental foramina.
        active=np.clip((34-np.abs(y))/9,0,1)*np.clip((z-35)/17,0,1)
        if kind=='jaw':
            active=active*(1-np.exp(-((np.abs(x)-23)/4)**2-((y+22)/4)**2))
        v=v*(1-active)+gaussian_filter(v,(1.25/h,.88/h,1.25/h))*active
        if upper:
            v=np.where((x*sign<0)&(y<21),0,v)
    image=vtk.vtkImageData()
    image.SetSpacing(h,h,h)
    image.SetOrigin(*origin)
    image.SetDimensions(*dims)
    image.GetPointData().SetScalars(numpy_to_vtk(v.ravel()))
    cut=vtk.vtkFlyingEdges3D()
    cut.SetInputData(image)
    cut.SetValue(0,.46831)
    cut.ComputeNormalsOff()
    largest=vtk.vtkPolyDataConnectivityFilter()
    largest.SetInputConnection(cut.GetOutputPort())
    largest.SetExtractionModeToLargestRegion()
    clean=vtk.vtkCleanPolyData()
    clean.SetInputConnection(largest.GetOutputPort())
    clean.Update()
    return clean.GetOutput()

def produce(i,key):
    kind=key.lstrip('LR')
    h,count=size[kind]
    if kind=='maxilla':h=.39 if key.startswith('L') else .35
    g=sections(read(i,kind),h,kind,-1 if key.startswith('R') else 1)
    smooth=vtk.vtkWindowedSincPolyDataFilter()
    smooth.SetInputData(g)
    smooth.SetNumberOfIterations(21)
    smooth.NormalizeCoordinatesOn()
    smooth.SetPassBand(.055)
    smooth.BoundarySmoothingOff()
    smooth.FeatureEdgeSmoothingOff()
    dec=vtk.vtkDecimatePro()
    dec.SetInputConnection(smooth.GetOutputPort())
    dec.SetTargetReduction(max(0,1-count/g.GetNumberOfPolys()))
    dec.PreserveTopologyOn()
    dec.SplittingOff()
    dec.BoundaryVertexDeletionOff()
    dec.SetFeatureAngle(65)
    dec.Update()
    res=dec.GetOutput()
    v=vtk_to_numpy(res.GetPoints().GetData()).astype(float)
    f=vtk_to_numpy(res.GetPolys().GetConnectivityArray()).reshape(-1,3)

    # Remove pairs of coincident triangles with opposite winding (a
    # collapsed fin left by vtkDecimatePro), then compact the vertex ids.
    _,src,num=np.unique(np.sort(f,axis=1),axis=0,return_inverse=True,return_counts=True)
    f=f[num[src.ravel()]==1]
    take,index=np.unique(f,return_inverse=True)
    v,f=v[take],index.reshape(-1,3)
    e=f.ravel()
    d=f[:,[1,2,0]].ravel()
    a,b,c=v[f].transpose(1,0,2)
    assert np.array_equal(np.sort(e*len(v)+d),np.sort(d*len(v)+e))
    assert len(np.unique(e*len(v)+d))==len(e),key
    assert (len(f)//2-len(v))%2==0,key
    assert np.sum(np.cross(b-a,c-a)*a)>0
    genus=1-(len(v)-len(f)/2)/2
    print(key,len(f),genus,flush=True)
    np.savez('baked/'+key+'.npz',v=v,f=f)
if __name__=='__main__':
    for i,k in names.items():
        if len(sys.argv)==1 or k in sys.argv[1:]:
            produce(i,k)
