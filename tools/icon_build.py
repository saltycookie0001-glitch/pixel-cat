import os,math
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
import os; D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SP=D+r'\assets\sprites\sit.png'
OUT=D+r'\build\icon-src'
os.makedirs(OUT,exist_ok=True)
DARK=(78,43,33)
def lum(a): return (a[...,0].astype(int)*3+a[...,1].astype(int)*6+a[...,2])//10
# ---- head crop, whiskers/halo removed
s=np.asarray(Image.open(SP).convert('RGBA')).copy()
op=s[...,3]>0
mx=s[...,:3].max(-1).astype(int);mn=s[...,:3].min(-1).astype(int)
gray=op&((mx-mn)<38)&(lum(s)>80)&(lum(s)<200)&~(lum(s)>215)
for _ in range(3):
    edge=gray&~ndi.binary_erosion(s[...,3]>0,structure=np.ones((3,3)))
    s[edge,3]=0
    gray&=s[...,3]>0
op=s[...,3]>0
for y,x in zip(*np.where(gray)):
    ys=slice(y-3,y+4);xs=slice(x-3,x+4);g=op[ys,xs]&~gray[ys,xs]
    if g.any(): s[y,x,:3]=np.median(s[ys,xs,:3][g],axis=0).astype(np.uint8)
head=s[0:128,8:123].copy()           # 115 x 128: head + chest
hv=head.copy()
# ---- badge on a 128 grid
G=128
def rr_mask(x0,y0,x1,y1,r):
    m=np.zeros((G,G),bool)
    for y in range(y0,y1):
        for x in range(x0,x1):
            dx=max(x0+r-x,0,x-(x1-1-r));dy=max(y0+r-y,0,y-(y1-1-r))
            m[y,x]=dx*dx+dy*dy<=r*r+r*0.6
    return m
bx0,by0,bx1,by1=4,8,124,128
badge=rr_mask(bx0,by0,bx1,by1,22)
inner=ndi.binary_erosion(badge,structure=np.ones((3,3)),border_value=0)
outline=badge&~inner
LT=np.array((0xB4,0xD6,0xEF));BT=np.array((0x9E,0xC3,0xE6));OL=np.array((0x5C,0x86,0xB3));HI=np.array((0xDD,0xEC,0xF8))
base=np.zeros((G,G,4),np.uint8)
for y in range(G):
    t=(y-by0)/(by1-by0)
    # 2-tone with 2-row dither band between
    c=LT if t<0.38 else BT
    if 0.38<=t<0.46 and (y%2==0): c=LT
    base[y,:,:3]=c
base[...,3]=badge*255
base[outline,:3]=OL
# subtle highlight: short arc along top-left inside the outline
for x in range(bx0+10,bx0+26): base[by0+2,x,:3]=HI
for k in range(5): base[by0+3+k,bx0+4+(4-k)//2 if False else bx0+3,:3]=HI if False else base[by0+3+k,bx0+3,:3]
for y in range(by0+6,by0+16): base[y,bx0+2,:3]=HI
for x in range(bx0+4,bx0+8): base[by0+3,x,:3]=HI
base[by0+2,bx0+10:bx0+26,:3]=HI
# ---- compose head on badge (head clipped to badge below ear line)
canvas=base.copy()
hx=(G-head.shape[1])//2
for y in range(head.shape[0]):
    for x in range(head.shape[1]):
        if head[y,x,3]==0: continue
        X=hx+x
        # ears (y<by0) may overhang the badge; below that keep inside the badge
        if y>=by0+4 and not inner[y,X]: continue
        canvas[y,X]=head[y,x]
master128=canvas
def nn(img,n): return np.repeat(np.repeat(img,n,0),n,1)
def save(a,p): Image.fromarray(a.astype(np.uint8),'RGBA').save(p)
# ---- weighted-mode downsample
def wmode(img,N,keepalpha=True):
    H,W=img.shape[:2];out=np.zeros((N,N,4),np.uint8)
    for j in range(N):
        for i in range(N):
            y0,y1=int(j*H/N),max(int((j+1)*H/N),int(j*H/N)+1);x0,x1=int(i*W/N),max(int((i+1)*W/N),int(i*W/N)+1)
            blk=img[y0:y1,x0:x1].reshape(-1,4)
            if (blk[:,3]>0).mean()<0.5: continue
            blk=blk[blk[:,3]>0]
            # quantise colours coarsely, weight important ones
            q=(blk[:,:3]//24)
            keys,inv=np.unique(q,axis=0,return_inverse=True)
            wts=np.zeros(len(keys))
            for k,(p,qq) in enumerate(zip(blk,inv)):
                r,g,b=[int(v) for v in p[:3]]
                w=1.0
                if g>r+5 and g>b+30: w=4.0           # green iris
                elif lum(p[None])[0]<90: w=2.2       # outline/pupil
                elif r>180 and g<150 and b>110 and b<190 and r-g>60: w=2.5  # pink nose/ears
                wts[qq]+=w
            k=int(np.argmax(wts));sel=blk[inv==k]
            out[j,i,:3]=np.median(sel[:,:3],axis=0);out[j,i,3]=255
    return out
res={}
res[256]=nn(master128,2);res[128]=master128
res[64]=wmode(master128,64)
for n in (48,32,24,16): res[n]=wmode(master128,n)
# hand-tune 16px: guarantee a readable nose and two clear eyes
r16=res[16]
for (x,y) in ((7,8),(8,8)): r16[y,x]=(214,128,128,255)
for (x,y) in ((5,7),(10,7)): r16[y,x]=(120,190,60,255)
for (x,y) in ((5,6),(10,6)): r16[y,x]=(60,36,30,255)
os.remove(os.path.join(OUT,'_m.npy')) if os.path.exists(os.path.join(OUT,'_m.npy')) else None
for n,a in res.items(): save(a,OUT+'\\icon_%d.png'%n)
# ---- tray (head only, rounded chin with outline)
hd=head[:96].copy()
hh,ww=hd.shape[:2]
ys,xs=np.mgrid[0:hh,0:ww];cx=(ww-1)/2
keep=np.ones((hh,ww),bool)
low=ys>=60
rx=56*np.sqrt(np.clip(1-((ys-60)/(hh-60+0.5))**2,0,1))
keep[low]=(np.abs(xs-cx)<=rx)[low]
cut=(hd[...,3]>0)&~keep
hd[~keep,3]=0
nb=ndi.binary_dilation(~keep&True,structure=np.ones((3,3)))
op=hd[...,3]>0
rim=op&~ndi.binary_erosion(op,structure=np.ones((3,3)),border_value=0)&ndi.binary_dilation(cut,structure=np.ones((3,3)),iterations=1)
hd[rim,:3]=DARK
def fit(img,N):
    t=wmode(np.pad(img,((0,max(0,img.shape[1]-img.shape[0])),(0,0),(0,0))) if False else img,N)
    return t
def tray(N):
    # pad to square (head wider than tall), then weighted-mode downsample
    side=max(hh,ww);pad=np.zeros((side,side,4),np.uint8)
    oy=(side-hh)//2;ox=(side-ww)//2;pad[oy:oy+hh,ox:ox+ww]=hd
    return wmode(pad,N)
save(tray(16),OUT+'\\tray_16.png');save(tray(32),OUT+'\\tray_32.png');save(tray(256) if False else nn(hd,1),OUT+'\\_head.png')
# ---- ico
sizes=[16,24,32,48,64,128,256]
ims=[Image.open(OUT+'\\icon_%d.png'%n).convert('RGBA') for n in sizes]
ims[-1].save(D+r'\build\icon.ico',format='ICO',sizes=[(n,n) for n in sizes],append_images=[i for i in ims[:-1]])
# ---- preview
def bgc(c,w,h): return Image.new('RGBA',(w,h),c)
rows=[]
items=[('icon_%d'%n,n) for n in sizes]+[('tray_16',16),('tray_32',32)]
PW=sum(n*5+12 for _,n in items)+12
prev=Image.new('RGBA',(PW,2*(256*1+12)+2*(256*4//1)*0+0),(0,0,0,0))
def strip(col):
    row=Image.new('RGBA',(PW,300),col);x=6
    for nm,n in items:
        im=Image.open(OUT+'\\%s.png'%nm).convert('RGBA')
        row.alpha_composite(im,(x,6));x+=n+4
    x=6
    return row
def strip4(col):
    row=Image.new('RGBA',(sum(n*4+8 for _,n in items if n<=64)+8,4*64+12),col);x=6
    for nm,n in items:
        if n>64: continue
        im=Image.open(OUT+'\\%s.png'%nm).convert('RGBA').resize((n*4,n*4),Image.NEAREST)
        row.alpha_composite(im,(x,6));x+=n*4+8
    return row
LIGHT=(0xF3,0xF3,0xF3,255);DK=(0x20,0x20,0x20,255)
parts=[]
for col in (LIGHT,DK):
    r1=strip(col).crop((0,0,PW,268));r4=strip4(col)
    parts+= [r1,r4]
W=max(p.width for p in parts);Ht=sum(p.height for p in parts)
P=Image.new('RGBA',(W,Ht),(128,128,128,255));y=0
for i,p in enumerate(parts):
    P.paste(p,(0,y));y+=p.height
P.save(D+r'\tools\icon_preview.png')
print('ok',[i.size for i in ims])
