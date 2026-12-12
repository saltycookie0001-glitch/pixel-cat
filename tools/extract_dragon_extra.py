# Cuts art/dragon/sheet-{walk-depth,turn-jump,eat}.png + the back view of art/dragon/design.jpeg (copy of the owner's "Dragon's design.jpeg") into assets/sprites/dragon/anim/ (+ views.json, eat.json) and MERGES
# entries into dragon/manifest.json. Same recipe and the SAME global scale F as extract_dragon.py (sit = 0.9 x the cat's sit height), palette = k-means 32 of the base sprites.
# No flips (turn right->left, jump/eat face right, like the cat's). Notes:
#  - turn frame 3 of the sheet is a SITTING front view: it is replaced by a standing front frame (walk-depth front row, cell 6): gait.js uses turn frame 2 as the standing front view.
#  - backsit: the BACK view (top right, 2nd figure) of the owner's design jpeg: dark-purple background removed by flood fill up to the closed peach outline, scaled to the base sit height.
# Run extract_dragon.py first. Deterministic. Optional arg: contact sheet PNG path.
import json,os,sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from extract_dragon import *
AN=os.path.join(SP,'anim');man=json.load(open(os.path.join(SP,'manifest.json')))
F=CAT_SIT_H*BABY/cut_sheet(os.path.join(ART,'sheet-base.png'))[0].shape[0] # the same global scale extract_dragon.py uses (computed, so it cannot drift)
PAL=base_palette()
def foot_x(a):
    cols=np.where((a[-6:,:,3]>0).any(0))[0];return (cols.min()+cols.max())/2
def tidy(fr,feet=True,pad=True): # pad: all frames on one canvas, bottoms aligned, feet (or box centres) on one column
    fr=[outline(crop(snap(rescale(a,F),PAL))) for a in fr]
    if not pad: return fr
    ax=[foot_x(a) if feet else a.shape[1]/2 for a in fr];half=int(np.ceil(max(max(ax),max(a.shape[1]-x for a,x in zip(fr,ax)))));W=2*half;H=max(a.shape[0] for a in fr);out=[]
    for a,x in zip(fr,ax):
        c=np.zeros((H,W,4),np.uint8);ox=int(round(half-x));c[H-a.shape[0]:,ox:ox+a.shape[1]]=a[:,:min(a.shape[1],W-ox)];out.append(c)
    return out
def back_view():
    im=np.asarray(Image.open(os.path.join(ART,'design.jpeg')).convert('RGB').crop((1060,40,1254,300))).astype(float)
    bg=np.array([56.,38.,62.]);dist=np.sqrt(((im-bg)**2).sum(-1))
    wall0=(im[...,0]>150)&(im[...,1]>105)&(im[...,2]>90) # the peach outline (JPEG leaves gaps): thicken until it is closed (background cannot leak into the dragon)
    for it in range(1,8):
        wall=ndi.binary_dilation(wall0,iterations=it);l,_=ndi.label(~wall);outer=np.isin(l,np.unique(np.r_[l[0],l[-1],l[:,0],l[:,-1]])[1:]) # background = free area that touches the crop border
        if max(np.bincount(l.ravel())[1:][[i-1 for i in range(1,l.max()+1) if not outer[l==i].any()]],default=0)>5000: break # closed: a big free area is enclosed
    rim=ndi.binary_dilation(outer,iterations=it+1)&~outer;m=~outer&~(rim&(dist<45)&(im.sum(-1)<330)) # drop the band the thickening left outside the outline
    m=ndi.binary_fill_holes(m);print('backsit outline closed at dilation',it,'outer',round(float(outer.mean()),2));m=main_blob(ndi.binary_opening(m,structure=np.ones((2,2))))
    ys,xs=np.where(m);y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
    a=np.dstack([im.clip(0,255).astype(np.uint8),(m*255).astype(np.uint8)])[y0:y1,x0:x1];a[a[...,3]==0,:3]=0
    return a
def back_sit(): # scaled to the base sit height
    a=back_view();h=man['sit']['h'];return outline(crop(snap(rescale(a,h/a.shape[0]),PAL)),depth=8) # the jpeg's peach outline is thicker than the sheets' (up to ~6 px)

A=os.path.join(ART,'sheet-%s.png');os.makedirs(AN,exist_ok=True)
wd=cut_sheet(A%'walk-depth');tj=cut_sheet(A%'turn-jump');eat=cut_sheet(A%'eat')
tj[2]=wd[5] # the sheet's turn frame 3 sits: use a standing front frame instead
# pose -> (frames, fps, loop, feet-anchored pad). Depth walks advance by distance (fps unused).
P={'backwalk':(wd[0:4],1,True,True),'frontwalk':(wd[4:8],1,True,True),'turn':(tj[0:4],100/6,False,True),'jump':(tj[4:8],12,False,'pad'),'eat':(eat,10,False,True)}
done={'backsit':[back_sit()]};P['backsit']=(None,1,False,True)
meta={'views':{},'eat':{}};frag={'views':['backwalk','frontwalk','backsit','turn','jump'],'eat':['eat']}
for f,names in frag.items():
    for nm in names:
        fr,fps,loop,mode=P[nm];extra={}
        if nm!='backsit': fr=tidy(fr,feet=mode!='pad');done[nm]=fr
        fr=done[nm]
        if nm=='eat': # nose tip of frame 1: where the mouth meets the bowl
            m=ndi.binary_opening(fr[1][...,3]>0,structure=np.ones((3,3)));ys,xs=np.where(m);extra={'contactPoint':[int(xs.max()),int(ys[xs==xs.max()].mean())]}
        for i,a in enumerate(fr): Image.fromarray(a,'RGBA').save(os.path.join(AN,f'{nm}_{i}.png'))
        h,w=fr[0].shape[:2];cols=np.where(fr[0][max(0,h-3):,:,3].any(0))[0]
        man[nm]={'w':int(w),'h':int(h),'anchorX':int((cols.min()+cols.max())//2),'anchorY':int(h-1),'frames':len(fr)}
        meta[f][nm]={'frames':len(fr),'fps':fps,'loop':loop,'headMoves':False,'events':{},**extra}
        print(nm,len(fr),[a.shape[1::-1] for a in fr])
    json.dump(meta[f],open(os.path.join(AN,f+'.json'),'w'),indent=1)
json.dump(man,open(os.path.join(SP,'manifest.json'),'w'),indent=1)
if len(sys.argv)>1: # contact sheet: one row per pose, frames on one baseline (green) with the foot anchor column (red tick)
    rows=[(n,done[n]) for n in ['backwalk','frontwalk','turn','jump','backsit','eat']]
    if os.environ.get('EAT'): rows=[('eat',done['eat'][:4]),('eat',done['eat'][4:])]
    cw=max(a.shape[1] for _,fr in rows for a in fr)+6;rh=max(a.shape[0] for _,fr in rows for a in fr)+14
    sh=Image.new('RGBA',(cw*8,rh*len(rows)),(110,20,90,255))
    for r,(n,fr) in enumerate(rows):
        for k,a in enumerate(fr):
            x=k*cw+(cw-a.shape[1])//2;y=r*rh+rh-8-a.shape[0];sh.alpha_composite(Image.fromarray(a,'RGBA'),(x,y))
            for xx in range(k*cw,(k+1)*cw): sh.putpixel((xx,r*rh+rh-8),(0,255,0,255))
            for yy in range(r*rh+rh-14,r*rh+rh-8): sh.putpixel((k*cw+cw//2,yy),(255,0,0,255))
    sh.save(os.path.abspath(sys.argv[1]))
