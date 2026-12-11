# Cut art/panda/sheet-base.png (4x2, flat blue-grey bg) into the 8 panda base poses + manifest.json in assets/sprites/panda/.
# Never touches house*.png / house.json. Deterministic (fixed k-means seed). No flips: the panda sheet already faces like the cat's natives
# (sit/groom/play front, walk/pounce right, sleep/stretch/scared left). Run: python tools/extract_panda.py [contact.png]
import json,os,sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.cluster.vq import kmeans2
D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));OUT=os.path.join(D,'assets','sprites','panda')
NAMES=['sit','walk','sleep','stretch','groom','pounce','scared','play']
T,E,MIN_BLOB=38.0,40.0,2500 # E low: the panda's white fur is shaded blue-grey, close to the background
CAT_SIT_H=220;CUB=0.9;K=24
im=np.asarray(Image.open(os.path.join(D,'art','panda','sheet-base.png')).convert('RGB')).astype(float);H,W,_=im.shape
ys,xs=np.mgrid[0:H,0:W];edge=np.zeros((H,W),bool);edge[:8]=edge[-8:]=True;edge[:,:8]=edge[:,-8:]=True
A=np.c_[xs[edge],ys[edge],np.ones(edge.sum())];G=np.c_[xs.ravel(),ys.ravel(),np.ones(H*W)]
bg=np.stack([(G@np.linalg.lstsq(A,im[edge][:,c],rcond=None)[0]).reshape(H,W) for c in range(3)],-1)
dist=np.sqrt(((im-bg)**2).sum(-1));fg=ndi.binary_opening(dist>T,iterations=1)|(dist>90)
lab,n=ndi.label(fg,structure=np.ones((3,3)));sizes=ndi.sum(fg,lab,range(1,n+1));objs=ndi.find_objects(lab)
comps=[(i+1,objs[i]) for i,s in enumerate(sizes) if s>MIN_BLOB]
rows=[sorted([c for c in comps if int((c[1][0].start+c[1][0].stop)/2*2/H)==j],key=lambda c:c[1][1].start) for j in range(2)]
# the zzz letters can sit in the upper row but are small: keep the 4 biggest per row
rows=[sorted(sorted(r,key=lambda c:-ndi.sum(fg,lab,c[0]))[:4],key=lambda c:c[1][1].start) for r in rows]
assert all(len(r)==4 for r in rows),[len(r) for r in rows]
cut=[]
for nm,(i,o) in zip(NAMES,rows[0]+rows[1]):
    m=ndi.binary_fill_holes(lab==i) # shaded white fur can fall under the bg threshold: keep it solid
    for _ in range(2):
        ep=m&~ndi.binary_erosion(m,structure=np.ones((3,3)));m=m&~(ep&(dist<E))
    m=ndi.binary_fill_holes(m);l2,kk=ndi.label(m,structure=np.ones((3,3)))
    if kk>1: m=l2==(1+int(np.argmax(ndi.sum(m,l2,range(1,kk+1)))))
    if nm=='scared': # long black-tipped tail -> short stub: erase everything above a line near the rump, then redraw a dark outline on the new top
        ys_,xs_=np.where(m)
        # body top at the tail columns: first row where the row is wide (>=40% of widest) is body; tail rows are narrow
        w=m.sum(1);cut_y=int(np.where(w>=0.4*w.max())[0][0])
        STUB=int(os.environ.get('STUB',cut_y))
        m[:STUB,:]=False;l2,kk=ndi.label(m,structure=np.ones((3,3)))
        if kk>1: m=l2==(1+int(np.argmax(ndi.sum(m,l2,range(1,kk+1)))))
    ys_,xs_=np.where(m);y0,y1,x0,x1=ys_.min(),ys_.max()+1,xs_.min(),xs_.max()+1
    rgba=np.dstack([im.clip(0,255).astype(np.uint8),(m*255).astype(np.uint8)])[y0:y1,x0:x1];rgba[rgba[...,3]==0,:3]=0
    cut.append(rgba)
def rescale(a,f): # fill outside with nearest colour (no dark fringe), bicubic, binary alpha
    m=a[...,3]>0;_,(iy,ix)=ndi.distance_transform_edt(~m,return_indices=True);rgb=a[...,:3][iy,ix];h,w=a.shape[:2];nw,nh=round(w*f),round(h*f)
    rgb=np.asarray(Image.fromarray(rgb).resize((nw,nh),Image.BICUBIC));al=np.asarray(Image.fromarray(a[...,3]).resize((nw,nh),Image.BICUBIC))>127
    return np.dstack([rgb,(al*255).astype(np.uint8)])
F=CAT_SIT_H*CUB/cut[0].shape[0]
sc=[rescale(a,F) for a in cut]
px=np.concatenate([a[...,:3][a[...,3]>0] for a in sc]).astype(float);rng=np.random.default_rng(1);px=px[rng.choice(len(px),min(len(px),60000),replace=False)]
PAL=kmeans2(px,K,minit='++',seed=1,iter=25)[0]
def snap(a):
    o=a[...,3]>0;rgb=a[...,:3][o].astype(float);idx=((rgb[:,None,:]-PAL[None])**2).sum(-1).argmin(1);a=a.copy();a[...,:3][o]=PAL[idx].round().astype(np.uint8);return a
sc=[snap(a) for a in sc]
os.makedirs(OUT,exist_ok=True);man={}
for nm,a in zip(NAMES,sc):
    a=a[np.ix_(np.where((a[...,3]>0).any(1))[0],np.where((a[...,3]>0).any(0))[0])] # tight crop
    Image.fromarray(a,'RGBA').save(os.path.join(OUT,nm+'.png'));h,w=a.shape[:2]
    cols=np.where((a[max(0,h-3):,:,3]>0).any(0))[0];man[nm]={'w':int(w),'h':int(h),'anchorX':int((cols.min()+cols.max())//2),'anchorY':int(h-1)}
json.dump(man,open(os.path.join(OUT,'manifest.json'),'w'),indent=1)
print('scale',round(F,4),man)
cp=sys.argv[1] if len(sys.argv)>1 else None
if cp:
    sheet=Image.new('RGBA',(300*2,8*300),(110,20,90,255))
    from PIL import ImageDraw
    d=ImageDraw.Draw(sheet)
    for k,nm in enumerate(NAMES):
        sp=Image.open(os.path.join(OUT,nm+'.png'));ox=(300-sp.width)//2;oy=k*300+(290-sp.height)
        sheet.alpha_composite(sp,(ox,oy));by=oy+sp.height-1
        d.line([(0,by),(599,by)],fill=(0,255,0,255));ax=ox+man[nm]['anchorX'];d.line([(ax,by-12),(ax,by+4)],fill=(255,0,0,255),width=2)
    sheet.save(cp)
