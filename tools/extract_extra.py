# Cuts art/sheet-{views,climb,walk-depth,turn-jump}.png (4x2 grids, same scale as source-sheet.jpeg) into assets/sprites/anim/
# and MERGES their entries into manifest.json + writes anim/views.json, anim/climb.json (loaded by src/anim.js).
# ponytail: extract.py runs at import (no functions), so its cut recipe is copied here (T=38 plane-fit bg, fringe shave E=62, blobs<10000 dropped).
import json,os
import numpy as np
from scipy.cluster.vq import kmeans2
from PIL import Image
from scipy import ndimage as ndi
D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));SP=os.path.join(D,'assets','sprites');AN=os.path.join(SP,'anim')
T,E=38.0,62.0

def cut(path,ledge=None):
    im=np.asarray(Image.open(path).convert('RGB')).astype(float);H,W,_=im.shape
    ys,xs=np.mgrid[0:H,0:W];edge=np.zeros((H,W),bool);edge[:8]=edge[-8:]=True;edge[:,:8]=edge[:,-8:]=True
    A=np.c_[xs[edge],ys[edge],np.ones(edge.sum())];G=np.c_[xs.ravel(),ys.ravel(),np.ones(H*W)]
    bg=np.stack([(G@np.linalg.lstsq(A,im[edge][:,c],rcond=None)[0]).reshape(H,W) for c in range(3)],-1)
    dist=np.sqrt(((im-bg)**2).sum(-1));fg=ndi.binary_opening(dist>T,iterations=1)|(dist>90)
    lab,n=ndi.label(fg,structure=np.ones((3,3)));sizes=ndi.sum(fg,lab,range(1,n+1));objs=ndi.find_objects(lab)
    comps=[(i+1,objs[i]) for i,s in enumerate(sizes) if s>10000]
    r1=sorted([c for c in comps if c[1][0].start<450],key=lambda c:c[1][1].start);r2=sorted([c for c in comps if c[1][0].start>=450],key=lambda c:c[1][1].start)
    assert len(r1)==4 and len(r2)==4,(path,len(r1),len(r2))
    out=[]
    for k,(i,o) in enumerate(r1+r2):
        m=lab==i
        for _ in range(2):
            ep=m&~ndi.binary_erosion(m,structure=np.ones((3,3)));m=m&~(ep&(dist<E))
        if ledge==k: # thin drawn ledge line: open away strokes thinner than 7 px, keep what the opened body still touches
            body=ndi.binary_opening(m,structure=np.ones((7,7)));body=ndi.binary_dilation(body,iterations=3)&m;m=body
        l2,kk=ndi.label(m,structure=np.ones((3,3)))
        if kk>1: m=l2==(1+int(np.argmax(ndi.sum(m,l2,range(1,kk+1)))))
        ys_,xs_=np.where(m);y0,y1,x0,x1=ys_.min(),ys_.max()+1,xs_.min(),xs_.max()+1
        rgba=np.dstack([im.clip(0,255).astype(np.uint8),(m*255).astype(np.uint8)])[y0:y1,x0:x1];rgba[rgba[...,3]==0,:3]=0
        out.append(rgba)
    return out


# ---- consistency pass: palette of the original sprites, one body height per pose, one foot anchor per pose ----
def palette(k=40):
    px=[]
    for n in ['sit.png']+[f'walk_{i}.png' for i in range(8)]:
        a=np.asarray(Image.open(os.path.join(SP,n)).convert('RGBA')).reshape(-1,4);px.append(a[a[:,3]>200,:3])
    px=np.concatenate(px).astype(float);rng=np.random.default_rng(1);px=px[rng.choice(len(px),min(len(px),60000),replace=False)]
    return kmeans2(px,k,minit='++',seed=1,iter=25)[0]
PAL=palette()
def snap(a): # nearest palette colour for every opaque pixel (alpha binary)
    o=a[...,3]>0;rgb=a[...,:3][o].astype(float);idx=((rgb[:,None,:]-PAL[None])**2).sum(-1).argmin(1)
    a=a.copy();a[...,:3][o]=PAL[idx].round().astype(np.uint8);return a
def body_h(a): # feet to the first row that is >= 55% of the widest row (ignores a tall tail)
    m=a[...,3]>0;w=m.sum(1);r=np.where(w>=0.55*w.max())[0][0];return a.shape[0]-r
def eye_area(a): # eye height above the feet (green eye blobs): a head-position/size measure that holds in side, 3/4 and front views
    m=(a[...,3]>0)&(a[...,1].astype(int)>a[...,0].astype(int)+8)&(a[...,1].astype(int)>a[...,2].astype(int)+25);l,n=ndi.label(m)
    s=np.array(ndi.sum(m,l,range(1,n+1)));keep=[i+1 for i,v in enumerate(s) if v>=0.4*s.max()]
    return float(np.where((a[...,3]>0).any(1))[0].max()+1-np.mean([ndi.center_of_mass(m,l,i)[0] for i in keep]))
def rescale(a,f):
    if abs(f-1)<0.01: return a
    m=a[...,3]>0;_,(iy,ix)=ndi.distance_transform_edt(~m,return_indices=True);rgb=a[...,:3][iy,ix] # fill outside with nearest colour: no dark fringe
    h,w=a.shape[:2];nw,nh=round(w*f),round(h*f)
    rgb=np.asarray(Image.fromarray(rgb).resize((nw,nh),Image.BICUBIC));al=np.asarray(Image.fromarray(a[...,3]).resize((nw,nh),Image.BICUBIC))>127
    return np.dstack([rgb,(al*255).astype(np.uint8)])
def foot_x(a):
    cols=np.where((a[-6:,:,3]>0).any(0))[0];return (cols.min()+cols.max())/2
def tidy(fr,scale=True,pad=True,feet=True,eye=None,eyeidx=None):
    ea=[eye_area(fr[i]) for i in (eyeidx or range(len(fr)))] if eye else None;fr=[snap(a) for a in fr]
    if scale and eye:
        fs=[float(eye/e) for e in ea]
        if eyeidx: fs=[float(np.median(fs))]*len(fr) # head-down / eyes-closed frames have no measurable eyes: one factor from the upright ones
        print('  eye heights',[round(e,1) for e in ea],'ref',round(eye,1),'scale',[round(f,3) for f in fs]) # match the walk sprite's head size, no clamp
    elif scale:
        hs=[body_h(a) for a in fr];med=float(np.median(hs));fs=[float(np.clip(med/h,0.9,1.1)) for h in hs];print('  scale',[round(f,3) for f in fs])
    if scale:
        fr=[rescale(a,f) for a,f in zip(fr,fs)]
    if pad=='hand': # climb: hands (rightmost column) touch the wall, so right edges and lowest pixels align on one canvas
        W=max(a.shape[1] for a in fr);H=max(a.shape[0] for a in fr);out=[]
        for a in fr:
            c=np.zeros((H,W,4),np.uint8);c[H-a.shape[0]:,W-a.shape[1]:]=a;out.append(c)
        fr=out
    elif pad: # common canvas: foot anchor on the centre column, lowest pixel on the bottom row
        ax=[foot_x(a) if feet else a.shape[1]/2 for a in fr];half=int(np.ceil(max(max(x for x in ax),max(a.shape[1]-x for a,x in zip(fr,ax)))));W=2*half;H=max(a.shape[0] for a in fr);out=[]
        for a,x in zip(fr,ax):
            c=np.zeros((H,W,4),np.uint8);ox=int(round(half-x));c[H-a.shape[0]:,ox:ox+a.shape[1]]=a[:,:min(a.shape[1],W-ox)];out.append(c)
        fr=out
    return fr

EYE=float(np.mean([eye_area(np.asarray(Image.open(os.path.join(SP,f'walk_{i}.png')).convert('RGBA'))) for i in range(8)])) # walk sprite head-size reference
os.makedirs(AN,exist_ok=True)
man=json.load(open(os.path.join(SP,'manifest.json')))
views=cut(os.path.join(D,'art','sheet-views.png'));climb=cut(os.path.join(D,'art','sheet-climb.png'),ledge=5)
wd=cut(os.path.join(D,'art','sheet-walk-depth.png'));tj=cut(os.path.join(D,'art','sheet-turn-jump.png'));eat=cut(os.path.join(D,'art','sheet-eat.png'))
# anim pose names are [a-z]+ (src/anim.js): pose -> (frames, fps, loop, extra meta, scale+pad). Depth walks advance by distance (fps unused).
P={'backwalk':(wd[0:4],1,True,{},True),'frontwalk':(wd[4:8],1,True,{},True),'backsit':([views[4]],1,False,{},False),
 'turn':(tj[0:4],100/6,False,{},True), # 4 frames over 0.24 s: right-facing -> left-facing
 'jump':(tj[4:8],12,False,{},'pad'), # crouch, takeoff, mid-air, landing (body length varies: no rescale)
 'eat':(eat,10,False,{},True), # sniff, eat, chew, eathappy, lifted, lick, lap, content; contactPoint = nose tip of frame 1 (set below)
 'climb':(climb[0:4],8,True,{},'hand'),'climbreach':([climb[4]],1,False,{},'hand'),'climbledge':([climb[5]],1,False,{},False),'jumpdown':([climb[6]],1,False,{},False),'land':([climb[7]],1,False,{},False)}
frag={'views':['backwalk','frontwalk','backsit','turn','jump'],'climb':['climb','climbreach','climbledge','jumpdown','land'],'eat':['eat']}
done={}
for f,names in frag.items():
    meta={}
    for nm in names:
        fr,fps,loop,extra,mode=P[nm]
        if nm=='climbreach': fr=done[nm] # cut with the climb cycle below
        else:
            if nm=='climb': fr=fr+[climb[4]] # climbreach shares the climb scale and canvas (eye height measured on the 4 cycle frames only)
            fr=tidy(fr,scale=mode is True or mode=='hand',pad=mode if mode=='hand' else bool(mode),feet=mode != 'pad',eye=EYE if nm in ('turn','eat') else None,eyeidx=[5] if nm=='eat' else None) # climb: eyes are edge-on/tiny and the cat is upright, so eye height means nothing: body-height scale (clip 0.9-1.1) like the other views
            if nm=='climb': done['climbreach']=fr[4:];fr=fr[:4]
        done[nm]=fr
        if nm=='eat': # nose tip (whiskers opened away) of frame 1: where the mouth meets the bowl
            m=ndi.binary_opening(fr[1][...,3]>0,structure=np.ones((3,3)));ys,xs=np.where(m);extra={'contactPoint':[int(xs.max()),int(ys[xs==xs.max()].mean())]}
        for i,a in enumerate(fr): Image.fromarray(a,'RGBA').save(os.path.join(AN,f'{nm}_{i}.png'))
        h,w=fr[0].shape[:2];cols=np.where(fr[0][max(0,h-3):,:,3].any(0))[0]
        man[nm]={'w':int(w),'h':int(h),'anchorX':int((cols.min()+cols.max())//2),'anchorY':int(h-1),'frames':len(fr)}
        meta[nm]={'frames':len(fr),'fps':fps,'loop':loop,'headMoves':False,'events':{},**extra}
        print(nm,len(fr),[a.shape[1::-1] for a in fr])
    json.dump(meta,open(os.path.join(AN,f+'.json'),'w'),indent=1)
json.dump(man,open(os.path.join(SP,'manifest.json'),'w'),indent=1)
if len(os.sys.argv)>1: # contact sheet: one row per pose, frames on one baseline (green line) with the foot anchor column (red tick)
    rows=[(n,done[n]) for n in ['backwalk','frontwalk','turn','jump','backsit','climb']]
    if os.environ.get('EAT'): rows=[('eat',done['eat'][:4]),('eat',done['eat'][4:])]
    cw=max(a.shape[1] for _,fr in rows for a in fr)+6;rh=max(a.shape[0] for _,fr in rows for a in fr)+14
    sh=Image.new('RGBA',(cw*4,rh*len(rows)),(110,20,90,255))
    for r,(n,fr) in enumerate(rows):
        for k,a in enumerate(fr):
            x=k*cw+(cw-a.shape[1])//2;y=r*rh+rh-8-a.shape[0];sh.alpha_composite(Image.fromarray(a,'RGBA'),(x,y))
            for xx in range(k*cw,(k+1)*cw): sh.putpixel((xx,r*rh+rh-8),(0,255,0,255))
            for yy in range(r*rh+rh-14,r*rh+rh-8): sh.putpixel((k*cw+cw//2,yy),(255,0,0,255))
    sh.save(os.path.abspath(os.sys.argv[1]))
