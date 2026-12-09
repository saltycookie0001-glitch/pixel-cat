import json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
import os; D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SP=D+r'\assets\sprites'+'\\'
NAMES=['sit','walk','pounce','scared','play']
def eyes(a):
    r,g,b,al=[a[...,i].astype(int) for i in range(4)]
    lum=(r*3+g*6+b)//10
    gm=(al>0)&(g>r+5)&(g>b+30)
    dk=(al>0)&((lum<125)|((b>g)&(r>g)&(lum<190)))
    l,n=ndi.label((al>0)&(gm|(lum<118)),structure=np.ones((3,3)))
    ids=sorted(set(np.unique(l[gm]))-{0})
    assert len(ids)==2
    gl=(al>0)&(g>r-15)&(g>b+12)
    out=[]
    for i in ids:
        m=ndi.binary_fill_holes(l==i)
        ys,xs=np.where(m)
        box=np.zeros_like(m);box[max(0,ys.min()-3):ys.max()+4,max(0,xs.min()-3):xs.max()+4]=True
        m|=ndi.binary_dilation(m,iterations=3)&box&dk   # stray dark/purple pixels near the eye
        m=ndi.binary_dilation(m,iterations=2)&(al>0)
        m|=ndi.binary_dilation(m,iterations=2)&gl
        out.append(ndi.binary_fill_holes(m))
    return out
def furlike(a):
    r,g,b=[a[...,i].astype(int) for i in range(3)]
    return (a[...,3]>0)&(r>150)&(g>100)&(g<205)&(b<140)&(r>g+25)&(g-b>40)
def fillfur(a,m,fl):
    out=a.copy();H,W=m.shape;R=7
    FC=np.median(a[fl][:,:3],axis=0)
    for y,x in zip(*np.where(m)):
        ws=0;acc=np.zeros(3)
        for yy in range(max(0,y-R),min(H,y+R+1)):
            for xx in range(max(0,x-R),min(W,x+R+1)):
                if fl[yy,xx]:
                    w=1.0/((yy-y)**2+(xx-x)**2+1)**1.5;ws+=w;acc+=w*a[yy,xx,:3]
        out[y,x,:3]=(acc/ws if ws>0 else FC).round().astype(np.uint8)
    return out
def make(nm):
    a=np.asarray(Image.open(SP+nm+'.png').convert('RGBA')).copy()
    hole=ndi.binary_fill_holes(a[...,3]>0)&(a[...,3]==0)
    if hole.any():  # extraction left transparent holes (eye highlight); fill from neighbours
        a=fillfur(a,hole,a[...,3]>0);a[hole,3]=255
        Image.fromarray(a).save(SP+nm+'.png')
        print(nm,'holes fixed',int(hole.sum()))
    ms=eyes(a);fl=furlike(a)&~np.any(ms,axis=0)
    base=fillfur(a,np.any(ms,axis=0),fl)
    h=a.copy();c=a.copy()
    lum=a[...,:3].astype(int)@[3,6,1]//10
    for m in ms:
        ys,xs=np.where(m);y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
        dk=a[...,:3][m&(lum<90)]
        dark=np.median(dk[np.argsort(dk@[3,6,1])[:max(1,len(dk)//3)]],axis=0).astype(np.uint8)
        ym=(y0+y1)//2
        yy,xx=np.indices(m.shape)
        top=m&(yy<ym)
        h[top,:3]=base[top,:3]; c[m,:3]=base[m,:3]
        for y in (ym,ym+1):
            for x in range(x0,x1):
                if m[y,x]: h[y,x,:3]=dark
        w=x1-x0-2; hw=(w-1)/2; xc=(x0+x1-1)/2; d=3 if w>=14 else 2
        for x in range(int(np.ceil(xc-hw)),int(np.floor(xc+hw))+1):
            t=(x-xc)/hw
            y=ym-1+int(round(d*(1-t*t)))
            c[y,x,:3]=dark
            if abs(t)<0.5: c[y+1,x,:3]=dark
    Image.fromarray(h).save(SP+nm+'_half.png');Image.fromarray(c).save(SP+nm+'_closed.png')
    return a,h,c
tiles=[]
for nm in NAMES:
    a,h,c=make(nm)
    assert (a[...,3]==h[...,3]).all()
    ys,xs=np.where(np.any([m for m in eyes(a)],axis=0))
    y0,y1,x0,x1=max(0,ys.min()-6),ys.max()+7,max(0,xs.min()-6),xs.max()+7
    row=Image.new('RGBA',(3*(x1-x0)*3+20,(y1-y0)*3),(110,20,90,255))
    for k,im in enumerate((a,h,c)):
        t=Image.fromarray(im[y0:y1,x0:x1]).resize(((x1-x0)*3,(y1-y0)*3),Image.NEAREST)
        row.alpha_composite(t,(k*((x1-x0)*3+10),0))
    tiles.append(row)
W=max(t.width for t in tiles);Hh=sum(t.height+6 for t in tiles)
S=Image.new('RGBA',(W,Hh),(110,20,90,255));y=0
for t in tiles: S.alpha_composite(t,(0,y));y+=t.height+6
S.save(D+r'\tools\blink_contact.png')
mp=SP+'manifest.json';m=json.load(open(mp));m['blink']=NAMES;json.dump(m,open(mp,'w'),indent=1)
