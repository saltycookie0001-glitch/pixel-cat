# Cuts art/panda/sheet-{views,climb,walk-depth,turn-jump,eat}.png into assets/sprites/panda/anim/ (+ anim/*.json) and MERGES entries into panda/manifest.json.
# Same recipe as extract_panda.py (plane-fit bg, E=40 shave, holes filled, blobs<2500 dropped) and the same ONE scale factor F (sit = 0.9 x the cat's sit height),
# palette = k-means 24 of the panda's own base sprites. No flips: every panda sheet already faces like the cat's (turn right->left, jump/eat/climb right).
# Run extract_panda.py first. Deterministic. Optional arg: contact sheet PNG path.
import json,os,sys
import numpy as np
from scipy.cluster.vq import kmeans2
from PIL import Image
from scipy import ndimage as ndi
D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));SP=os.path.join(D,'assets','sprites','panda');AN=os.path.join(SP,'anim')
T,E,MIN_BLOB,K=38.0,40.0,2500,24
man=json.load(open(os.path.join(SP,'manifest.json')))
F=0.9429 # ponytail: the factor extract_panda.py prints (220*0.9 / raw sit height); keep in step if the base sheet changes

def cut(path,ledge=None):
    im=np.asarray(Image.open(path).convert('RGB')).astype(float);H,W,_=im.shape
    ys,xs=np.mgrid[0:H,0:W];edge=np.zeros((H,W),bool);edge[:8]=edge[-8:]=True;edge[:,:8]=edge[:,-8:]=True
    A=np.c_[xs[edge],ys[edge],np.ones(edge.sum())];G=np.c_[xs.ravel(),ys.ravel(),np.ones(H*W)]
    bg=np.stack([(G@np.linalg.lstsq(A,im[edge][:,c],rcond=None)[0]).reshape(H,W) for c in range(3)],-1)
    dist=np.sqrt(((im-bg)**2).sum(-1));fg=ndi.binary_opening(dist>T,iterations=1)|(dist>90)
    lab,n=ndi.label(fg,structure=np.ones((3,3)));sizes=ndi.sum(fg,lab,range(1,n+1));objs=ndi.find_objects(lab)
    comps=[(i+1,objs[i]) for i,s in enumerate(sizes) if s>MIN_BLOB]
    rows=[sorted([c for c in comps if int((c[1][0].start+c[1][0].stop)/2*2/H)==j],key=lambda c:c[1][1].start) for j in range(2)]
    assert all(len(r)==4 for r in rows),(path,[len(r) for r in rows])
    out=[]
    for k,(i,o) in enumerate(rows[0]+rows[1]):
        m=ndi.binary_fill_holes(lab==i)
        for _ in range(2):
            ep=m&~ndi.binary_erosion(m,structure=np.ones((3,3)));m=m&~(ep&(dist<E))
        if ledge==k: # thin drawn ledge line: open away strokes thinner than 7 px, keep what the opened body still touches
            body=ndi.binary_opening(m,structure=np.ones((7,7)));body=ndi.binary_dilation(body,iterations=3)&m;m=body
        m=ndi.binary_fill_holes(m);l2,kk=ndi.label(m,structure=np.ones((3,3)))
        if kk>1: m=l2==(1+int(np.argmax(ndi.sum(m,l2,range(1,kk+1)))))
        ys_,xs_=np.where(m);y0,y1,x0,x1=ys_.min(),ys_.max()+1,xs_.min(),xs_.max()+1
        rgba=np.dstack([im.clip(0,255).astype(np.uint8),(m*255).astype(np.uint8)])[y0:y1,x0:x1];rgba[rgba[...,3]==0,:3]=0
        out.append(rgba)
    return out
def palette():
    px=[]
    for n in ['sit','walk','sleep','stretch','groom','pounce','scared','play']:
        a=np.asarray(Image.open(os.path.join(SP,n+'.png')).convert('RGBA')).reshape(-1,4);px.append(a[a[:,3]>200,:3])
    px=np.concatenate(px).astype(float);rng=np.random.default_rng(1);px=px[rng.choice(len(px),min(len(px),60000),replace=False)]
    return kmeans2(px,K,minit='++',seed=1,iter=25)[0]
PAL=palette()
def snap(a):
    o=a[...,3]>0;rgb=a[...,:3][o].astype(float);idx=((rgb[:,None,:]-PAL[None])**2).sum(-1).argmin(1);a=a.copy();a[...,:3][o]=PAL[idx].round().astype(np.uint8);return a
def rescale(a):
    m=a[...,3]>0;_,(iy,ix)=ndi.distance_transform_edt(~m,return_indices=True);rgb=a[...,:3][iy,ix];h,w=a.shape[:2];nw,nh=round(w*F),round(h*F)
    rgb=np.asarray(Image.fromarray(rgb).resize((nw,nh),Image.BICUBIC));al=np.asarray(Image.fromarray(a[...,3]).resize((nw,nh),Image.BICUBIC))>127
    return np.dstack([rgb,(al*255).astype(np.uint8)])
def foot_x(a):
    cols=np.where((a[-6:,:,3]>0).any(0))[0];return (cols.min()+cols.max())/2
def tidy(fr,pad=True,feet=True):
    fr=[snap(rescale(a)) for a in fr]
    fr=[a[np.ix_(np.where((a[...,3]>0).any(1))[0],np.where((a[...,3]>0).any(0))[0])] for a in fr]
    if pad=='hand': # climb: hands (rightmost column) touch the wall, so right edges and lowest pixels align on one canvas
        W=max(a.shape[1] for a in fr);H=max(a.shape[0] for a in fr);out=[]
        for a in fr:
            c=np.zeros((H,W,4),np.uint8);c[H-a.shape[0]:,W-a.shape[1]:]=a;out.append(c)
        return out
    if not pad: return fr
    ax=[foot_x(a) if feet else a.shape[1]/2 for a in fr];half=int(np.ceil(max(max(ax),max(a.shape[1]-x for a,x in zip(fr,ax)))));W=2*half;H=max(a.shape[0] for a in fr);out=[]
    for a,x in zip(fr,ax):
        c=np.zeros((H,W,4),np.uint8);ox=int(round(half-x));c[H-a.shape[0]:,ox:ox+a.shape[1]]=a[:,:min(a.shape[1],W-ox)];out.append(c)
    return out

A='art/panda/sheet-%s.png'
os.makedirs(AN,exist_ok=True)
views=cut(os.path.join(D,A%'views'));climb=cut(os.path.join(D,A%'climb'),ledge=5)
wd=cut(os.path.join(D,A%'walk-depth'));tj=cut(os.path.join(D,A%'turn-jump'));eat=cut(os.path.join(D,A%'eat'))
# pose -> (frames, fps, loop, pad mode). Depth walks advance by distance (fps unused).
P={'backwalk':(wd[0:4],1,True,True),'frontwalk':(wd[4:8],1,True,True),'backsit':([views[4]],1,False,False),
 'turn':(tj[0:4],100/6,False,True),'jump':(tj[4:8],12,False,'pad'),'eat':(eat,10,False,True),
 'climb':(climb[0:4]+[climb[4]],8,True,'hand'),'climbledge':([climb[5]],1,False,False),'jumpdown':([climb[6]],1,False,False),'land':([climb[7]],1,False,False)}
frag={'views':['backwalk','frontwalk','backsit','turn','jump'],'climb':['climb','climbreach','climbledge','jumpdown','land'],'eat':['eat']}
done={}
for f,names in frag.items():
    meta={}
    for nm in names:
        if nm=='climbreach': fr=done[nm];fps,loop,extra=1,False,{}
        else:
            fr,fps,loop,mode=P[nm];extra={};fr=tidy(fr,pad=mode if mode=='hand' else bool(mode),feet=mode!='pad')
            if nm=='climb': done['climbreach']=fr[4:];fr=fr[:4]
        done[nm]=fr
        if nm=='eat': # nose tip of frame 1: where the mouth meets the bowl
            m=ndi.binary_opening(fr[1][...,3]>0,structure=np.ones((3,3)));ys,xs=np.where(m);extra={'contactPoint':[int(xs.max()),int(ys[xs==xs.max()].mean())]}
        for i,a in enumerate(fr): Image.fromarray(a,'RGBA').save(os.path.join(AN,f'{nm}_{i}.png'))
        h,w=fr[0].shape[:2];cols=np.where(fr[0][max(0,h-3):,:,3].any(0))[0]
        man[nm]={'w':int(w),'h':int(h),'anchorX':int((cols.min()+cols.max())//2),'anchorY':int(h-1),'frames':len(fr)}
        meta[nm]={'frames':len(fr),'fps':fps,'loop':loop,'headMoves':False,'events':{},**extra}
        print(nm,len(fr),[a.shape[1::-1] for a in fr])
    json.dump(meta,open(os.path.join(AN,f+'.json'),'w'),indent=1)
json.dump(man,open(os.path.join(SP,'manifest.json'),'w'),indent=1)
if len(sys.argv)>1: # contact sheet: one row per pose, frames on one baseline (green) with the foot anchor column (red tick)
    rows=[(n,done[n]) for n in ['backwalk','frontwalk','turn','jump','backsit','climb','eat']]
    if os.environ.get('EAT'): rows=[('eat',done['eat'][:4]),('eat',done['eat'][4:])]
    cw=max(a.shape[1] for _,fr in rows for a in fr)+6;rh=max(a.shape[0] for _,fr in rows for a in fr)+14
    sh=Image.new('RGBA',(cw*8,rh*len(rows)),(110,20,90,255))
    for r,(n,fr) in enumerate(rows):
        for k,a in enumerate(fr):
            x=k*cw+(cw-a.shape[1])//2;y=r*rh+rh-8-a.shape[0];sh.alpha_composite(Image.fromarray(a,'RGBA'),(x,y))
            for xx in range(k*cw,(k+1)*cw): sh.putpixel((xx,r*rh+rh-8),(0,255,0,255))
            for yy in range(r*rh+rh-14,r*rh+rh-8): sh.putpixel((k*cw+cw//2,yy),(255,0,0,255))
    sh.save(os.path.abspath(sys.argv[1]))
