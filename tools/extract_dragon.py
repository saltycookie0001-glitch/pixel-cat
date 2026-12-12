# Cut art/dragon/sheet-base.png (4x2, flat blue-grey bg) into the 8 dragon base poses + manifest.json in assets/sprites/dragon/.
# Also the shared helpers of extract_dragon_extra.py / extract_dragon_parts.py (import from here). Never touches house*.png / house.json.
# Deterministic (fixed k-means seed). No flips: the dragon sheet faces like the cat's natives (sit/groom/play front, walk/pounce right, sleep/stretch/scared left).
# The "z z z" of the sleep cell and any other small blob is dropped (only the biggest blob of a cell is kept). Run: python tools/extract_dragon.py [contact.png]
import json,os,sys
from dragon_outline import outline
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.cluster.vq import kmeans2
D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));SP=os.path.join(D,'assets','sprites','dragon');ART=os.path.join(D,'art','dragon')
NAMES=['sit','walk','sleep','stretch','groom','pounce','scared','play']
T,E,MIN_BLOB,K=38.0,40.0,2500,32
CAT_SIT_H=220;BABY=0.9 # one global scale: the dragon's sit is 0.9 x the cat's sit height (198 px, same as the panda)

def bgfit(im,m=8): # flat background (plane fit through the border): distance of every pixel from it
    H,W,_=im.shape;ys,xs=np.mgrid[0:H,0:W];edge=np.zeros((H,W),bool);edge[:m]=edge[-m:]=True;edge[:,:m]=edge[:,-m:]=True
    A=np.c_[xs[edge],ys[edge],np.ones(edge.sum())];G=np.c_[xs.ravel(),ys.ravel(),np.ones(H*W)]
    bg=np.stack([(G@np.linalg.lstsq(A,im[edge][:,c],rcond=None)[0]).reshape(H,W) for c in range(3)],-1)
    return np.sqrt(((im-bg)**2).sum(-1))
def main_blob(m):
    l,k=ndi.label(m,structure=np.ones((3,3)))
    return m if k<2 else l==(1+int(np.argmax(ndi.sum(m,l,range(1,k+1)))))
def fill_small(m,n=24): # close pin holes (eye highlights, scale gaps) but keep the real gaps between legs / tail and body see-through
    l,k=ndi.label(ndi.binary_fill_holes(m)&~m);s=ndi.sum(np.ones_like(l),l,range(1,k+1));return m|np.isin(l,[i+1 for i,v in enumerate(s) if v<=n])
def cut_sheet(path):
    """The 8 cells of a 4x2 sheet as tight RGBA crops (row-major). Thin parts (tail tip, spikes) join their dragon through a 3 px dilation of the grouping mask."""
    im=np.asarray(Image.open(path).convert('RGB')).astype(float);H,W,_=im.shape;dist=bgfit(im)
    fg=ndi.binary_opening(dist>T,iterations=1)|(dist>90)
    lab,n=ndi.label(ndi.binary_dilation(fg,iterations=3),structure=np.ones((3,3)));sizes=ndi.sum(fg,lab,range(1,n+1));objs=ndi.find_objects(lab)
    comps=[(i+1,objs[i]) for i,s in enumerate(sizes) if s>MIN_BLOB]
    rows=[sorted([c for c in comps if int((c[1][0].start+c[1][0].stop)/2*2/H)==j],key=lambda c:c[1][1].start) for j in range(2)]
    assert all(len(r)==4 for r in rows),(path,[len(r) for r in rows])
    out=[]
    for i,_ in rows[0]+rows[1]:
        m=fill_small(fg&(lab==i))
        for _ in range(2):
            ep=m&~ndi.binary_erosion(m,structure=np.ones((3,3)));m=m&~(ep&(dist<E))
        m=main_blob(fill_small(m))
        ys,xs=np.where(m);y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
        a=np.dstack([im.clip(0,255).astype(np.uint8),(m*255).astype(np.uint8)])[y0:y1,x0:x1];a[a[...,3]==0,:3]=0;out.append(a)
    return out
def rescale(a,f): # fill outside with nearest colour (no dark fringe), bicubic, binary alpha
    m=a[...,3]>0;_,(iy,ix)=ndi.distance_transform_edt(~m,return_indices=True);rgb=a[...,:3][iy,ix];h,w=a.shape[:2];nw,nh=max(1,round(w*f)),max(1,round(h*f))
    rgb=np.asarray(Image.fromarray(rgb).resize((nw,nh),Image.BICUBIC));al=np.asarray(Image.fromarray(a[...,3]).resize((nw,nh),Image.BICUBIC))>127
    return np.dstack([rgb,(al*255).astype(np.uint8)])
def make_palette(rgbs):
    px=np.concatenate([a[...,:3][a[...,3]>200] for a in rgbs]).astype(float);rng=np.random.default_rng(1);px=px[rng.choice(len(px),min(len(px),60000),replace=False)]
    return kmeans2(px,K,minit='++',seed=1,iter=25)[0]
def base_palette(): # the dragon's own base sprites
    return make_palette([np.asarray(Image.open(os.path.join(SP,n+'.png')).convert('RGBA')) for n in NAMES])
def snap(a,PAL):
    o=a[...,3]>0;rgb=a[...,:3][o].astype(float);idx=((rgb[:,None,:]-PAL[None])**2).sum(-1).argmin(1);a=a.copy();a[...,:3][o]=PAL[idx].round().astype(np.uint8);return a
def crop(a): return a[np.ix_(np.where((a[...,3]>0).any(1))[0],np.where((a[...,3]>0).any(0))[0])]

if __name__=='__main__':
    cut=cut_sheet(os.path.join(ART,'sheet-base.png'))
    F=CAT_SIT_H*BABY/cut[0].shape[0];sc=[rescale(a,F) for a in cut];PAL=make_palette(sc);sc=[outline(crop(snap(a,PAL))) for a in sc]
    os.makedirs(SP,exist_ok=True);man={}
    for nm,a in zip(NAMES,sc):
        Image.fromarray(a,'RGBA').save(os.path.join(SP,nm+'.png'));h,w=a.shape[:2]
        cols=np.where((a[max(0,h-3):,:,3]>0).any(0))[0];man[nm]={'w':int(w),'h':int(h),'anchorX':int((cols.min()+cols.max())//2),'anchorY':int(h-1)}
    json.dump(man,open(os.path.join(SP,'manifest.json'),'w'),indent=1)
    print('scale',round(F,4),man)
    if len(sys.argv)>1:
        from PIL import ImageDraw
        sheet=Image.new('RGBA',(300*4,2*300),(110,20,90,255));d=ImageDraw.Draw(sheet)
        for k,nm in enumerate(NAMES):
            sp=Image.open(os.path.join(SP,nm+'.png'));ox=k%4*300+(300-sp.width)//2;oy=k//4*300+(290-sp.height);sheet.alpha_composite(sp,(ox,oy));d.line([(k%4*300,oy+sp.height-1),(k%4*300+299,oy+sp.height-1)],fill=(0,255,0,255))
        sheet.save(sys.argv[1])
