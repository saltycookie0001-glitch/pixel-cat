# Cuts art/sheet-parts.png (4x2 cells) into the cut-out rig parts: assets/sprites/rig/{head,body,tail,flegN,flegF,hlegN,hlegF}.png + rig.json.
# Cells: 1 head, 2 body, 3 tail, 4 near front leg, 5 far front leg, 6 near hind leg, 7 far hind leg, 8 the assembled cat (reference for scale + joints).
# Same cut recipe as extract_extra.py (plane-fit background, fringe shave, palette snap); deterministic, so a re-run is byte-identical.
import json,os
import numpy as np
from scipy.cluster.vq import kmeans2
from PIL import Image
from scipy import ndimage as ndi
D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));SP=os.path.join(D,'assets','sprites');OUT=os.path.join(SP,'rig')
T,E=38.0,62.0
NAMES=['head','body','tail','flegN','flegF','hlegN','hlegF']
XS=[(6,346),(360,698),(712,1050),(1064,1402)];YS=[(6,346),(360,698)] # inside the thin grid lines (x 350-353, 702-705, 1054-1057; y 350-353)

def cut(im,shave=True):
    H,W,_=im.shape;ys,xs=np.mgrid[0:H,0:W];edge=np.zeros((H,W),bool);edge[:5]=edge[-5:]=True;edge[:,:5]=edge[:,-5:]=True
    A=np.c_[xs[edge],ys[edge],np.ones(edge.sum())];G=np.c_[xs.ravel(),ys.ravel(),np.ones(H*W)]
    bg=np.stack([(G@np.linalg.lstsq(A,im[edge][:,c],rcond=None)[0]).reshape(H,W) for c in range(3)],-1)
    dist=np.sqrt(((im-bg)**2).sum(-1));m=ndi.binary_opening(dist>T,iterations=1)|(dist>90)
    lab,n=ndi.label(m,structure=np.ones((3,3)));sz=ndi.sum(m,lab,range(1,n+1));m=lab==(1+int(np.argmax(sz)))
    m=ndi.binary_fill_holes(m)
    if shave:
        for _ in range(2):
            ep=m&~ndi.binary_erosion(m,structure=np.ones((3,3)));m=m&~(ep&(dist<E))
        lab,n=ndi.label(m,structure=np.ones((3,3)));sz=ndi.sum(m,lab,range(1,n+1));m=lab==(1+int(np.argmax(sz)))
    ys_,xs_=np.where(m);y0,y1,x0,x1=ys_.min(),ys_.max()+1,xs_.min(),xs_.max()+1
    a=np.dstack([im.clip(0,255).astype(np.uint8),(m*255).astype(np.uint8)])[y0:y1,x0:x1];a[a[...,3]==0,:3]=0
    return a,(x0,y0)

def palette(k=40): # the walk/sit sprites' palette (copied from extract_extra.py: that file runs at import)
    px=[]
    for n in ['sit.png']+[f'walk_{i}.png' for i in range(8)]:
        a=np.asarray(Image.open(os.path.join(SP,n)).convert('RGBA')).reshape(-1,4);px.append(a[a[:,3]>200,:3])
    px=np.concatenate(px).astype(float);rng=np.random.default_rng(1);px=px[rng.choice(len(px),min(len(px),60000),replace=False)]
    return kmeans2(px,k,minit='++',seed=1,iter=25)[0]
def snap(a,PAL):
    o=a[...,3]>0;rgb=a[...,:3][o].astype(float);idx=((rgb[:,None,:]-PAL[None])**2).sum(-1).argmin(1)
    a=a.copy();a[...,:3][o]=PAL[idx].round().astype(np.uint8);return a

def cells():
    im=np.asarray(Image.open(os.path.join(D,'art','sheet-parts.png')).convert('RGB')).astype(float)
    return [im[YS[r][0]:YS[r][1],XS[c][0]:XS[c][1]] for r in range(2) for c in range(4)]


def rs(a,s): # RGBA resize; colours bled outward first so no dark fringe, alpha re-binarised
    m=a[...,3]>0;_,(iy,ix)=ndi.distance_transform_edt(~m,return_indices=True);rgb=a[...,:3][iy,ix];h,w=a.shape[:2];nw,nh=max(1,round(w*s)),max(1,round(h*s))
    rgb=np.asarray(Image.fromarray(rgb).resize((nw,nh),Image.BICUBIC));al=np.asarray(Image.fromarray(a[...,3]).resize((nw,nh),Image.BICUBIC))>127
    return np.dstack([rgb,(al*255).astype(np.uint8)])
def feat(a): al=a[...,3:4]/255.;return np.concatenate([a[...,:3]/255.*al,al],-1)
def ssd_min(Fc,q): # best offset of part q inside the assembled cat: mean squared colour+alpha error over the part's own pixels
    from scipy.signal import fftconvolve
    Fq=feat(q);mk=(q[...,3]>127)*1.;s=0
    if Fq.shape[0]>Fc.shape[0] or Fq.shape[1]>Fc.shape[1]: return 1e9,0,0
    for k in range(4): s=s+fftconvolve(Fc[...,k]**2,mk[::-1,::-1],mode='valid')-2*fftconvolve(Fc[...,k],(mk*Fq[...,k])[::-1,::-1],mode='valid')+(mk*Fq[...,k]**2).sum()
    s=s/mk.sum();y,x=np.unravel_index(s.argmin(),s.shape);return float(s[y,x]),int(x),int(y)
def eye_h(a): # eye height above the lowest pixel (green eye blob), as extract_extra.py measures the walk sprites
    m=(a[...,3]>0)&(a[...,1].astype(int)>a[...,0].astype(int)+8)&(a[...,1].astype(int)>a[...,2].astype(int)+25);l,n=ndi.label(m)
    s=np.array(ndi.sum(m,l,range(1,n+1)));keep=[i+1 for i,v in enumerate(s) if v>=0.4*s.max()]
    return float(np.where((a[...,3]>0).any(1))[0].max()+1-np.mean([ndi.center_of_mass(m,l,i)[0] for i in keep]))
def rot(a,deg): return np.asarray(Image.fromarray(a,'RGBA').rotate(deg,expand=True,resample=Image.BICUBIC)) # deg counter-clockwise on screen
def rotpt(p,a,b,deg): # where point p of image a lands in rot(a,deg) (b = the rotated image)
    t=np.radians(deg);x,y=p[0]-a.shape[1]/2,p[1]-a.shape[0]/2
    return (b.shape[1]/2+np.cos(t)*x+np.sin(t)*y,b.shape[0]/2-np.sin(t)*x+np.cos(t)*y)

def build():
    PAL=palette();cs=cells();cat,_=cut(cs[7]);raw=dict(zip(NAMES,[cut(c)[0] for c in cs[:7]]));Fc=feat(cat)
    fc=float(np.mean([eye_h(np.asarray(Image.open(os.path.join(SP,f'walk_{i}.png')).convert('RGBA'))) for i in range(8)])/eye_h(cat)) # assembled cat -> walk sprite size (same head size)
    fit={}
    for n in NAMES: # scale + position of each part inside the assembled cat (part scales differ a little on the sheet; the assembled cat is the reference)
        if n=='tail': continue
        if n=='hlegF': continue # mostly hidden behind the near hind leg and the body: placed from the near hind leg below
        b=min((ssd_min(Fc,rs(raw[n],s))+(s,) for s in np.arange(0.55,0.96,0.01)),key=lambda r:r[0]);fit[n]=dict(s=b[3],x=b[1],y=b[2])
    N=fit['hlegN'];q=rs(raw['hlegN'],N['s']);r=rs(raw['hlegF'],N['s']) # far hind leg: same scale and hip as the near one (nudged back like the front pair), paws level
    top=lambda a:float(np.where(a[:int(a.shape[0]*0.3),:,3].any(0))[0].mean()) # column centre of the thigh top
    fit['hlegF']=dict(s=N['s'],x=int(round(N['x']+top(q)-top(r)+5)),y=N['y']+q.shape[0]-r.shape[0])
    # the tail is too thin to match: hard-coded from the assembled cat. Its root (the dark round end, left in the cut) sits on the rump at ROOT; flipped, then
    # rotated TAILREST degrees clockwise it stands up like the reference. ponytail: measured by eye on sheet-parts cell 8, re-measure if the sheet is redrawn.
    ROOT,TAILREST=(40,122),40
    fit['tail']=dict(s=float(np.median([fit[n]['s'] for n in NAMES if 'leg' in n])),x=0,y=0)
    placed={}
    for n in NAMES:
        a=raw[n][:,::-1].copy() if n=='tail' else raw[n]
        placed[n]=snap(rs(a,fit[n]['s']*fc),PAL)
    # joints (all in output px). Leg: the round top blob is the shoulder/hip. Head: the cut neck. Tail: the root blob. Body: its middle.
    H8,W8=cat.shape[0]*fc,cat.shape[1]*fc;pos={n:np.array([fit[n]['x']*fc,fit[n]['y']*fc]) for n in NAMES if n!='tail'}
    def blob(a):
        m=a[...,3]>0;h=a.shape[0];w=m[:int(h*0.35)].sum(1);r=int(np.argmax(w));cols=np.where(m[r])[0]
        return ((cols.min()+cols.max())/2.0,float(np.where(m.any(1))[0].min()+0.55*w.max())) # centre of the top blob
    piv={n:blob(placed[n]) for n in NAMES if 'leg' in n}
    m=placed['head'][...,3]>0;hh=m.shape[0];cols=np.where(m[hh-8:].any(0))[0];piv['head']=((cols.min()+cols.max())/2.0,hh*0.88)
    m=placed['body'][...,3]>0;ys,xs=np.where(m);piv['body']=(float(xs.mean()),float(ys.mean()))
    t=placed['tail'];ys,xs=np.where(t[...,3]>0);k=xs>=0.84*t.shape[1];piv['tail']=(float(xs[k].mean()),float(ys[k].mean())) # (flipped: the root end is on the right)
    world={n:pos[n]+np.array(piv[n]) for n in pos};world['tail']=np.array(ROOT,float)*fc;bpos=pos['body']
    def foot(a): m=a[...,3]>0;c=np.where(m[-5:].any(0))[0];return ((c.min()+c.max())/2.0,a.shape[0]-1.0)
    r2=lambda v:[round(float(x),2) for x in v]
    rig={'fc':round(fc,4),'ground':round(H8,2),'width':round(W8,2),'bl':round(float(pos['head'][0]+placed['head'].shape[1]-pos['body'][0]),2),'tailRest':TAILREST,
         'body':{'w':placed['body'].shape[1],'h':placed['body'].shape[0],'pivot':r2(piv['body']),'pos':r2(bpos-np.array([W8/2,H8]))}}
    for n in NAMES:
        if n=='body': continue
        o={'w':placed[n].shape[1],'h':placed[n].shape[0],'pivot':r2(piv[n]),'attach':r2(world[n]-bpos)}
        if 'leg' in n: o['foot']=r2(foot(placed[n]))
        rig[n]=o
    for n in NAMES: Image.fromarray(placed[n],'RGBA').save(os.path.join(OUT,n+'.png'))
    json.dump(rig,open(os.path.join(OUT,'rig.json'),'w'),indent=1,sort_keys=True)
    return rig,placed,cat
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True);rig,_,_=build();print(json.dumps(rig))
