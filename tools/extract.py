import json,os,sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
import os; SP = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'assets','sprites') + os.sep
import os; D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
im=np.asarray(Image.open(os.path.join(D,'art','source-sheet.jpeg')).convert('RGB')).astype(float)
H,W,_=im.shape
# local background estimate: median of border-connected bg, via large median of heavily smoothed image is overkill; use plane fit on corners/edges
ys,xs=np.mgrid[0:H,0:W]
edge=np.zeros((H,W),bool);edge[:8]=edge[-8:]=True;edge[:,:8]=edge[:,-8:]=True
A=np.c_[xs[edge],ys[edge],np.ones(edge.sum())]
bg=np.stack([(np.c_[xs.ravel(),ys.ravel(),np.ones(H*W)]@np.linalg.lstsq(A,im[edge][:,c],rcond=None)[0]).reshape(H,W) for c in range(3)],-1)
dist=np.sqrt(((im-bg)**2).sum(-1))
fg=dist>float(os.environ.get('T',38))
fg=ndi.binary_opening(fg,iterations=1)|(dist>90)
lab,n=ndi.label(fg,structure=np.ones((3,3)))
sizes=ndi.sum(fg,lab,range(1,n+1))
objs=ndi.find_objects(lab)
comps=[(i+1,objs[i]) for i,s in enumerate(sizes) if s>10000]
comps.sort(key=lambda c:(c[1][0].start>450,c[1][1].start))
names=['sit','walk','sleep','stretch','groom','pounce','scared','play']
# rows: sort row1 then row2 by x
r1=sorted([c for c in comps if c[1][0].start<450],key=lambda c:c[1][1].start)
r2=sorted([c for c in comps if c[1][0].start>=450],key=lambda c:c[1][1].start)
assert len(r1)==4 and len(r2)==4,(len(r1),len(r2))
os.makedirs(D+r'\assets\sprites',exist_ok=True)
man={}
for nm,(i,o) in zip(names,r1+r2):
    m=(lab==i)
    for _ in range(2):
        edgepx=m&~ndi.binary_erosion(m,structure=np.ones((3,3)))
        m=m&~(edgepx&(dist<float(os.environ.get('E',62))))
    # drop stray bits after shaving
    l2,k=ndi.label(m,structure=np.ones((3,3)))
    if k>1:
        sz=ndi.sum(m,l2,range(1,k+1));m=l2==(1+int(np.argmax(sz)))
    ys_,xs_=np.where(m)
    y0,y1,x0,x1=ys_.min(),ys_.max()+1,xs_.min(),xs_.max()+1
    rgba=np.dstack([im.clip(0,255).astype(np.uint8),(m*255).astype(np.uint8)])[y0:y1,x0:x1]
    rgba[rgba[...,3]==0,:3]=0
    Image.fromarray(rgba,'RGBA').save(SP+nm+'.png')
    mm=m[y0:y1,x0:x1]
    # feet: lowest rows' opaque columns -> bottom-center of lowest ~3 rows
    h,w=mm.shape
    cols=np.where(mm[max(0,h-3):].any(0))[0]
    man[nm]={'w':int(w),'h':int(h),'anchorX':int((cols.min()+cols.max())//2),'anchorY':int(h-1)}
json.dump(man,open(D+r'\assets\sprites\manifest.json','w'),indent=1)
# contact sheet
sheet=Image.new('RGBA',(4*300,2*280),(110,20,90,255))
for k,nm in enumerate(names):
    sp=Image.open(SP+nm+'.png')
    sheet.alpha_composite(sp,((k%4)*300+(300-sp.width)//2,(k//4)*280+(270-sp.height)))
sheet.save(D+r'\tools\contact.png')
os.remove(D+r'\tools\_lab.npy')
print(man)
