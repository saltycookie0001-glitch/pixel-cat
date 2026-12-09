import json,math
import numpy as np
from scipy import ndimage as ndi
from PIL import Image,ImageDraw
import os; D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SP=D+r'\assets\sprites'+'\\'
a=np.asarray(Image.open(SP+'walk.png').convert('RGBA')).copy()
H,W=a.shape[:2]
# remove interior outline ticks (leftovers where legs overlapped the body in the source art)
def despeckle(box):
    x0,y0,x1,y1=box
    lum=(a[...,0].astype(int)*3+a[...,1].astype(int)*6+a[...,2])//10
    op=a[...,3]>0
    inner=ndi.binary_erosion(op,structure=np.ones((3,3)))
    m=np.zeros((H,W),bool);m[y0:y1,x0:x1]=True
    bad=m&inner&(lum<125)
    good=op&~(lum<125)
    for y,x in zip(*np.where(bad)):
        ys=slice(max(0,y-3),y+4);xs=slice(max(0,x-3),x+4)
        g=good[ys,xs]
        if g.any(): a[y,x,:3]=np.median(a[ys,xs,:3][g],axis=0).astype(np.uint8)
for bx in [(34,172,43,192),(122,168,134,178),(157,168,166,188)]: despeckle(bx)
# leg polygons: (poly, overlap rows above cut, pivot, near?, pair)
LEGS={
 'BN':dict(p=[(4,178),(34,178),(34,191),(36,191),(36,235),(4,235)],ov=6,piv=(24,177),near=True,pair='B',ground=H-1),
 'BF':dict(p=[(63,182),(96,182),(113,205),(113,235),(70,235),(63,190)],ov=6,piv=(80,181),near=False,pair='A',ground=None),
 'FN':dict(p=[(120,178),(162,178),(167,235),(120,235)],ov=6,piv=(142,177),near=True,pair='A',ground=H-1),
 'FF':dict(p=[(163,182),(230,182),(230,235),(168,235),(168,205),(164,190)],ov=6,piv=(172,181),near=False,pair='B',ground=None),
}
def rast(p,dy=0):
    im=Image.new('L',(W,H),0);ImageDraw.Draw(im).polygon([(x,y+dy) for x,y in p],fill=1,outline=1);return np.asarray(im)>0
opaque=a[...,3]>0
allcut=np.zeros((H,W),bool)
for k,L in LEGS.items():
    cut=rast(L['p'])&opaque
    ext=np.zeros((H,W),bool)
    for o in range(L['ov']+1): ext|=rast(L['p'],-o)
    s_=ext&opaque
    l_,n_=ndi.label(s_,structure=np.ones((3,3)));sz_=ndi.sum(s_,l_,range(1,n_+1))
    L['src']=l_==(1+int(np.argmax(sz_)))
    L['bottom']=int(np.where(cut)[0].max())
    if L['ground'] is None: L['ground']=L['bottom']
    allcut|=cut
body=a.copy();body[allcut]=0
# remove floaters left beside the cut legs: keep only the largest connected component
_l,_n=ndi.label(body[...,3]>0,structure=np.ones((3,3)))
_s=ndi.sum(body[...,3]>0,_l,range(1,_n+1));body[_l!=(1+int(np.argmax(_s)))]=0
tail=np.zeros((H,W),bool);tail[:100,:48]=True;tail&=body[...,3]>0
def rotate(L,th,ty,tx=0):
    px,py=L['piv'];c,s=math.cos(th),math.sin(th)
    out=np.zeros_like(a)
    ys,xs=np.mgrid[0:H,0:W]
    dx=xs-px-tx;dy=ys-py-ty
    sx=np.rint(px+dx*c-dy*s).astype(int);sy=np.rint(py+dx*s+dy*c).astype(int)
    ok=(sx>=0)&(sx<W)&(sy>=0)&(sy<H)
    sm=np.zeros((H,W),bool);sm[ok]=L['src'][sy[ok],sx[ok]]
    out[sm]=a[sy[sm],sx[sm]]
    return out
def lowest(img):
    r=np.where(img[...,3]>0)[0];return r.max()
def paste(dst,src):
    m=src[...,3]>0;dst[m]=src[m]
AMP=math.radians(18)
frames=[]
for i in range(6):
    ph=2*math.pi*i/6
    bob=1 if i in (0,3) else 0
    cv=np.zeros_like(a)
    legimgs={}
    for k,L in LEGS.items():
        sgn=1 if L['pair']=='A' else -1
        th=sgn*AMP*math.cos(ph)
        fwd=-sgn*math.sin(ph)*-1  # >0 when swinging forward (theta increasing)
        # theta'=-sgn*AMP*sin(ph)
        fwd=-sgn*math.sin(ph)
        lift=int(round(3*max(0,fwd)))
        im=rotate(L,th,0)
        d=(L['ground']-lift)-lowest(im)
        legimgs[k]=rotate(L,th,d)
    # far legs behind
    for k in ('BF','FF'): paste(cv,legimgs[k])
    # body with bob and tail sway
    b=body.copy();b[tail]=0
    sway=2*math.sin(ph)
    tl=np.zeros_like(a)
    for y in range(100):
        dx=int(round(sway*(100-y)/100))
        row=np.where(tail[y])[0]
        for x in row:
            if 0<=x+dx<W: tl[y,x+dx]=a[y,x]
    paste(b,tl)
    bb=np.zeros_like(a);bb[bob:]=b[:H-bob] if bob else b
    paste(cv,bb)
    for k in ('BN','FN'): paste(cv,legimgs[k])
    for _ in range(2):  # close 1px cracks at hip joints
        op=cv[...,3]>0;n=np.zeros_like(op)
        lr=np.zeros_like(op);lr[:,1:-1]=op[:,:-2]&op[:,2:]
        ud=np.zeros_like(op);ud[1:-1]=op[:-2]&op[2:]
        crack=~op&(lr|ud);crack[:165]=False;crack[205:]=False
        for y,x in zip(*np.where(crack)):
            nb=[cv[y,x-1],cv[y,x+1]] if lr[y,x] else [cv[y-1,x],cv[y+1,x]]
            cv[y,x,:3]=np.mean([p[:3] for p in nb],axis=0).astype(np.uint8);cv[y,x,3]=255
    for _ in range(3):  # fill 1-2px pockets/notches (transparent with >=3 opaque 4-neighbours)
        op=cv[...,3]>0;p=np.pad(op,1)
        cnt=p[:-2,1:-1].astype(int)+p[2:,1:-1]+p[1:-1,:-2]+p[1:-1,2:]
        pk=~op&(cnt>=3);pk[:165]=False;pk[200:]=False
        for y,x in zip(*np.where(pk)):
            ys=slice(y-1,y+2);xs=slice(x-1,x+2);g=op[ys,xs]
            cv[y,x,:3]=np.median(cv[ys,xs,:3][g],axis=0).astype(np.uint8);cv[y,x,3]=255
    for bx,it in [((28,174,44,194),2),((156,180,174,194),4)]:  # close 2px slits at hips
        x0,y0,x1,y1=bx;op=cv[...,3]>0
        cl=ndi.binary_closing(np.pad(op,it+4),structure=np.ones((3,3)),iterations=it)[it+4:-it-4,it+4:-it-4]
        fm=np.zeros((H,W),bool);fm[y0:y1,x0:x1]=True;fm&=cl&~op
        for y,x in zip(*np.where(fm)):
            ys=slice(max(0,y-3),y+4);xs=slice(max(0,x-3),x+4);g=op[ys,xs]
            cv[y,x,:3]=np.median(cv[ys,xs,:3][g],axis=0).astype(np.uint8);cv[y,x,3]=255
    # final hip cleanup: dark specks (not on the silhouette) -> neighbouring fur
    for box in [(26,172,46,194),(116,170,138,188),(154,174,176,194)]:
        x0,y0,x1,y1=box
        lum=(cv[...,0].astype(int)*3+cv[...,1].astype(int)*6+cv[...,2])//10
        op=cv[...,3]>0
        inner=ndi.binary_erosion(op,structure=np.ones((3,3)))
        bad=np.zeros((H,W),bool);bad[y0:y1,x0:x1]=True;bad&=inner&(lum<135)&(cv[...,0]<205)
        # keep long outline runs: only specks (<=6 px components)
        l_,n_=ndi.label(bad,structure=np.ones((3,3)))
        good=op&(lum>=135)
        for j in range(1,n_+1):
            comp=l_==j
            if comp.sum()>6: continue
            for y,x in zip(*np.where(comp)):
                ys=slice(max(0,y-3),y+4);xs=slice(max(0,x-3),x+4);g=good[ys,xs]
                if g.any(): cv[y,x,:3]=np.median(cv[ys,xs,:3][g],axis=0).astype(np.uint8)
    frames.append(cv)
    Image.fromarray(cv).save(SP+'walk_%d.png'%i)
m=json.load(open(SP+'manifest.json'));m['walkFrames']=6;json.dump(m,open(SP+'manifest.json','w'),indent=1)
bgc=(110,20,90,255)
sheet=Image.new('RGBA',(6*W*2//1,H*2),bgc)
gif=[]
for i,f in enumerate(frames):
    im=Image.fromarray(f);bg=Image.new('RGBA',(W,H),bgc);bg.alpha_composite(im)
    bg=bg.resize((W*2,H*2),Image.NEAREST);sheet.paste(bg,(i*W*2,0));gif.append(bg.convert('P'))
sheet.save(D+r'\tools\walk_contact.png')
gif[0].save(D+r'\tools\walk_preview.gif',save_all=True,append_images=gif[1:],duration=100,loop=0)
print([lowest(f) for f in frames],H-1)
