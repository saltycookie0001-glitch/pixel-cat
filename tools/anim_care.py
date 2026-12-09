# Care animations for the desktop pet cat: groom (8), stretch (6), scared (4).
# Run: python tools/anim_care.py   -> assets/sprites/anim/{groom,stretch,scared}_N.png, care.json, tools/anim_care_*.png/gif
# Method: no limb rotation. Smooth moving-least-squares (MLS) warps of the base art with pinned feet,
# rigid head pieces (eye box pasted pixel-exact), redrawn arm/mouth parts, hard-alpha clean-up, nearest-neighbour only.
import json, math, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

import os; D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SP = D + '/assets/sprites/'
OUTD = SP + 'anim/'
TL = D + '/tools/'
T = TL

# ---------------- engine

from PIL import Image
from scipy import ndimage as ndi

def load(p):
    return np.asarray(Image.open(p).convert('RGBA')).copy()

def mls_warp(src, handles, alpha=2.0, mode='sim'):
    """handles: list of ((sx,sy),(dx,dy)) source point -> destination point. Backward similarity MLS. returns RGBA nearest."""
    H, W = src.shape[:2]
    P = np.array([h[1] for h in handles], float)   # dest positions (p)
    Q = np.array([h[0] for h in handles], float)   # source positions (q)
    yy, xx = np.mgrid[0:H, 0:W]
    V = np.stack([xx.ravel(), yy.ravel()], 1).astype(float)   # dest pixel coords
    N = V.shape[0]
    d2 = ((V[:, None, :] - P[None, :, :]) ** 2).sum(-1)
    d2 = np.maximum(d2, 1e-8)
    w = 1.0 / d2 ** alpha
    ws = w.sum(1, keepdims=True)
    pstar = (w[:, :, None] * P[None]).sum(1) / ws
    qstar = (w[:, :, None] * Q[None]).sum(1) / ws
    ph = P[None] - pstar[:, None, :]
    qh = Q[None] - qstar[:, None, :]
    mu = (w * (ph ** 2).sum(-1)).sum(1)
    vv = V - pstar
    # similarity: f = sum_i w_i * qh_i . M_i / mu + q*
    # M_i = [[ph.vv, ph.vv_perp],[...]] with perp(x,y)=(-y,x)
    phx, phy = ph[..., 0], ph[..., 1]
    vx, vy = vv[:, 0:1], vv[:, 1:2]
    a = phx * vx + phy * vy           # ph . v
    b = phx * vy - phy * vx
    # complex mult form: rotate qh by (a,b)
    qx, qy = qh[..., 0], qh[..., 1]
    # f = sum w * ( qx*a - qy*b , qx*b + qy*a ) / mu
    fx = (w * (qx * a - qy * b)).sum(1) / mu + qstar[:, 0]
    fy = (w * (qx * b + qy * a)).sum(1) / mu + qstar[:, 1]
    fx = fx.reshape(H, W); fy = fy.reshape(H, W)
    xi = np.rint(fx).astype(int); yi = np.rint(fy).astype(int)
    ok = (xi >= 0) & (xi < W) & (yi >= 0) & (yi < H)
    out = np.zeros_like(src)
    out[ok] = src[yi[ok], xi[ok]]
    return out, (fx, fy)

def bg(a, col=(110, 20, 90, 255)):
    b = Image.new('RGBA', (a.shape[1], a.shape[0]), col)
    b.alpha_composite(Image.fromarray(a))
    return b

def sheet(frames, path, sc=2, pad=4, col=(110, 20, 90, 255)):
    H, W = frames[0].shape[:2]
    s = Image.new('RGBA', (len(frames) * (W * sc + pad), H * sc), col)
    for i, f in enumerate(frames):
        s.paste(bg(f, col).resize((W * sc, H * sc), Image.NEAREST), (i * (W * sc + pad), 0))
    s.save(path)

# ---------------- helpers

OUT_CORE=(88,42,40); OUT_HALO=(112,86,90)
def pm(poly,H,W):
    im=Image.new('L',(W,H),0); ImageDraw.Draw(im).polygon([tuple(p) for p in poly],fill=255); return np.asarray(im)>0
def tr(pts,dx,dy): return [(p,(p[0]+dx,p[1]+dy)) for p in pts]
def mp(a,b): return [(p,q) for p,q in zip(a,b)]
def shift(a,dx,dy):
    o=np.zeros_like(a); H,W=a.shape[:2]
    ys0,ys1=max(0,dy),min(H,H+dy); xs0,xs1=max(0,dx),min(W,W+dx)
    if ys1>ys0 and xs1>xs0: o[ys0:ys1,xs0:xs1]=a[ys0-dy:ys1-dy,xs0-dx:xs1-dx]
    return o
def interp(hlist,t):
    return [(p,(p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t)) for p,q in hlist]
def clean(a,minisland=25,ring=True):
    a=a.copy(); a[...,3]=np.where(a[...,3]>=128,255,0)
    op=a[...,3]>0
    # narrow crevices (<=3 px wide, horizontal or vertical) become dark seam lines
    cv=np.zeros(op.shape,bool)
    for k in (2,3):
        for (ax) in (0,1):
            l1=np.roll(op,k,ax); r1=np.roll(op,-k,ax)
            l2=np.roll(op,1,ax)|np.roll(op,2,ax); r2=np.roll(op,-1,ax)|np.roll(op,-2,ax)
            cv|=(~op)&l2&r2
    a[cv,:3]=OUT_CORE; a[cv,3]=255
    op=a[...,3]>0
    # fill small holes
    filled=ndi.binary_fill_holes(op)
    hl,hn=ndi.label(filled&~op)
    good=op.copy()
    idx=ndi.distance_transform_edt(~good,return_indices=True)[1]
    for j in range(1,hn+1):
        m=hl==j
        ys,xs=np.where(m)
        a[ys,xs,:3]=a[idx[0][ys,xs],idx[1][ys,xs],:3]; a[ys,xs,3]=255
    op=a[...,3]>0
    # notches: transparent pixel with >=3 opaque 4-neighbours
    for _ in range(2):
        nb=np.zeros(op.shape,int)
        nb[1:]+=op[:-1]; nb[:-1]+=op[1:]; nb[:,1:]+=op[:,:-1]; nb[:,:-1]+=op[:,1:]
        fillm=(~op)&(nb>=3)
        idx=ndi.distance_transform_edt(~op,return_indices=True)[1]
        ys,xs=np.where(fillm)
        a[ys,xs,:3]=a[idx[0][ys,xs],idx[1][ys,xs],:3]; a[ys,xs,3]=255
        op=a[...,3]>0
    # spurs: opaque with <=1 opaque 4-neighbours
    for _ in range(2):
        nb=np.zeros(op.shape,int)
        nb[1:]+=op[:-1]; nb[:-1]+=op[1:]; nb[:,1:]+=op[:,:-1]; nb[:,:-1]+=op[:,1:]
        sp=op&(nb<=1)
        a[sp]=0; op=a[...,3]>0
    l,n=ndi.label(op,structure=np.ones((3,3)))
    if n:
        sz=ndi.sum(op,l,range(1,n+1))
        for j,s in enumerate(sz,1):
            if s<minisland: a[l==j]=0
    op=a[...,3]>0
    if ring:
        d=ndi.distance_transform_edt(np.pad(op,1))[1:-1,1:-1]
        a[op&(d<=1),:3]=OUT_HALO
        a[op&(d>1)&(d<=2),:3]=OUT_CORE
    return a
def lowest(a): return int(np.where(a[...,3]>0)[0].max())
def save_png(a,p): Image.fromarray(a).save(p)

# ---------------- poses
def pose_stretch():

    src=load(SP+'stretch.png'); H,W=src.shape[:2]
    HEAD_POLY=[(41,110),(45,108),(58,118),(68,128),(75,129),(100,129),(105,121),(112,115),(118,113),(125,114),(129,118),(130,135),(131,150),(132,170),(125,185),(118,193),(110,198),(100,203),(92,212),(88,218),(70,218),(60,212),(52,205),(44,200),(36,190),(34,180),(32,170),(32,158),(36,148),(40,140),(39,125)]
    HM=pm(HEAD_POLY,H,W)
    # whiskers and other stray head pixels left of the head (x<36): attach to head layer
    HM_L=HM.copy(); HM_L[145:195,:36]=True
    HD=(22,-42)
    def lumv(a): return (a[...,0].astype(int)*3+a[...,1].astype(int)*6+a[...,2])//10
    def body_src():
        op=src[...,3]>0
        keep=op&~HM_L&(lumv(src)>120)   # fill from light fur only (no outline pixels)
        idx=ndi.distance_transform_edt(~keep,return_indices=True)[1]
        b=src.copy()
        fill=pm([(88,170),(132,140),(140,215),(70,220),(60,205)],H,W)&HM
        b[HM_L]=0
        ref=src[185:212,112:150]; rm=(ref[...,3]>0)&(lumv(ref)>140)
        fur=np.median(ref[rm][:,:3],axis=0).astype(np.uint8)
        b[fill,:3]=fur; b[fill,3]=255
        return b
    BODY=body_src()
    STAND=[]
    STAND+=tr([(203,232),(212,224),(218,230),(210,236),(215,216),(205,222),(205,205),(212,210),(218,212),(222,222),(206,215)],0,8)
    STAND+=tr([(158,224),(168,222),(174,226),(166,228),(155,210),(165,210),(175,212),(158,218),(170,218),(176,222)],0,8)
    STAND+=mp([(110,207),(100,214),(90,222),(80,230),(72,237)],[(128,170),(127,187),(125,204),(123,220),(120,235)])
    STAND+=tr([(47,243),(56,241),(65,243),(56,236),(60,247),(50,238)],60,0)
    STAND+=mp([(50,209),(42,216),(34,223),(26,229)],[(96,175),(93,190),(90,208),(87,225)])
    STAND+=tr([(8,232),(16,229),(24,232),(16,237),(28,228)],66,2)
    STAND+=mp([(140,215),(165,205),(120,200),(130,185)],[(148,209),(165,204),(138,190),(142,172)])
    STAND+=mp([(135,125),(150,105),(170,97),(190,97),(205,98)],[(136,112),(150,112),(170,116),(190,120),(205,122)])
    STAND+=tr([(200,60),(205,30),(203,10),(208,80)],0,22)
    STAND+=mp([(225,130),(230,160),(215,185),(222,190),(210,205)],[(225,148),(230,172),(215,194),(222,198),(210,212)])
    # mouth variants
    def mouth(a,kind):
        a=a.copy()
        if kind=='open': return a
        cream=(252,238,214); shade=(238,220,194); dark=(96,50,52)
        poly=pm([(56,172),(66,171),(84,176),(86,192),(80,201),(66,201),(57,194)],H,W)
        a[poly,:3]=cream; a[poly,3]=255
        yy=np.arange(H)[:,None]*np.ones((1,W),int)
        a[poly&(yy>=196),:3]=shade
        def px(pts,c):
            for x,y in pts: a[y,x,:3]=c; a[y,x,3]=255
        if kind=='closed':
            px([(65,171),(65,172),(65,173),(65,174),(64,175),(63,176),(62,177),(61,177),(60,176),(66,175),(67,176),(68,177),(69,177),(70,176),(64,176),(66,176)],dark)
        else:  # half: small open mouth
            px([(65,171),(65,172),(65,173)],dark)
            for (x,y) in [(63,175),(64,175),(65,175),(66,175),(67,175),(62,176),(68,176),(62,177),(68,177),(62,178),(68,178),(63,179),(67,179),(64,180),(65,180),(66,180)]:
                a[y,x,:3]=dark
            for (x,y) in [(63,176),(64,176),(65,176),(66,176),(67,176),(63,177),(64,177),(65,177),(66,177),(67,177),(63,178),(67,178),(64,179),(65,179),(66,179)]:
                a[y,x,:3]=(70,34,38)
            for (x,y) in [(64,178),(65,178),(66,178),(65,179)]:
                a[y,x,:3]=(226,120,128)
        return a
    def frame(s,kind='open',tailx=0.0):
        t=1-s
        hl=interp(STAND,t)
        # tail follow-through: tip handles sway
        hl+=[((203,10),(203+tailx,10+22*t)),((205,30),(205+tailx*0.6,30+22*t))]
        hl=[h for h in hl if not (h[0] in [(203,10),(205,30)] and h in interp(STAND,t))]
        b,_=mls_warp(BODY,hl)
        b=clean(b)
        h=mouth(src,kind); h[~HM_L]=0
        h=shift(h,int(round(HD[0]*t)),int(round(HD[1]*t)))
        m=h[...,3]>0
        b[m]=h[m]
        # outline under the head edge where it meets the body
        hm=shift(HM.astype(np.uint8),int(round(HD[0]*t)),int(round(HD[1]*t)))>0
        ed=hm&~ndi.binary_erosion(hm,structure=np.ones((3,3)),iterations=2)
        light=ed&(lumv(b)>110)
        b[light,:3]=OUT_CORE
        return clean(b,ring=False)
    FR=[(0.0,'closed',0),(0.3,'closed',-3),(0.7,'half',2),(1.0,'open',0),(0.5,'open',3),(0.0,'closed',-2)]

    return ([src.copy() if s==1.0 else frame(s,k,tx) for s,k,tx in FR], [(int(round(HD[0]*(1-s))),int(round(HD[1]*(1-s)))) for s,k,tx in FR])

def pose_scared():

    src=load(SP+'scared.png'); H,W=src.shape[:2]
    EYE=(21,127,68,28)
    HD=(0,-8)
    FIX=[]
    for pts in [[(45,240),(55,240),(65,242),(55,246),(60,236)],[(85,245),(95,246),(103,243),(94,240),(90,250)],[(135,232),(145,235),(155,237),(165,232),(150,228)],[(178,240),(188,238),(200,244),(190,248),(196,232)],
                [(60,205),(65,220),(100,210),(100,225),(145,205),(150,215),(190,205),(195,220),(120,172),(150,172),(180,178),(205,150),(205,180)]]:
        FIX+=tr(pts,0,0)
    # stand (s=0) targets
    BACK=mp([(90,100),(100,92),(110,82),(130,70),(150,72),(170,80),(190,100),(205,125),(125,112),(150,110),(180,125),(140,92),(200,145)],
            [(90,100),(100,99),(110,98),(130,98),(150,100),(170,103),(190,110),(205,130),(125,124),(150,128),(180,134),(140,112),(200,148)])
    TAIL=mp([(195,100),(200,60),(215,30),(222,5),(195,70)],[(196,112),(198,80),(206,55),(210,34),(196,86)])
    def hand(s,puff=0,tail=0):
        t=1-s
        hl=interp(FIX,0)
        for p,qq in interp(BACK,t): hl.append((p,(qq[0],qq[1]-(puff if p[1]<130 else 0))))
        for p,qq in interp(TAIL,t): hl.append((p,(qq[0]+tail*max(0,(110-p[1]))/110.0,qq[1])))
        return hl
    HEADPTS=[(12,112),(30,104),(60,102),(100,106),(116,113),(112,130),(108,150),(100,168),(88,178),(70,196),(50,188),(30,178),(15,160),(16,135),(22,122),(45,140),(75,140),(60,160),(40,128),(85,125),(60,120),(40,165),(80,165)]
    def frame(s,hx=0,hy=0,puff=0,tail=0):
        t=1-s
        hl=hand(s,puff,tail)
        dx=hx; dy=hy
        hl+=tr(HEADPTS,dx,dy)
        b,_=mls_warp(src,hl)
        b=clean(b)
        ix,iy=int(round(dx)),int(round(dy))
        x,y,w,h=EYE
        b[y+iy:y+iy+h,x+ix:x+ix+w]=src[y:y+h,x:x+w]
        return clean(b,ring=False),(ix,iy)
    FR=[dict(s=0.0),dict(s=0.55),dict(s=1.0),dict(s=1.0,hx=1,puff=3,tail=5)]
    def build():
        out=[]
        for i,p in enumerate(FR):
            f,off=frame(**p)
            if p['s']==1.0 and not any(k in p for k in ('hx','puff','tail')): f=src.copy(); off=(0,0)
            out.append((f,off))
        return out

    r=build(); return ([f for f,_ in r],[o for _,o in r])

def pose_groom():

    src=load(SP+'groom.png'); H,W=src.shape[:2]
    HEAD=[(14,3),(27,3),(35,12),(43,19),(47,17),(75,17),(80,13),(86,6),(95,2),(106,0),(110,3),(110,28),(112,45),(114,62),(113,77),(107,84),(100,90),(95,96),(92,106),(84,108),(74,104),(66,99),(36,99),(30,96),(22,90),(14,80),(11,68),(12,50),(13,30),(14,15)]
    ARM=[(29,99),(62,99),(63,119),(68,125),(82,141),(94,142),(94,158),(70,158),(64,150),(52,138),(46,128),(44,124),(36,121),(28,110)]
    PAWP=[(28,99),(62,99),(63,106),(62,119),(54,122),(40,122),(33,118),(27,110)]
    HM=pm(HEAD,H,W); AM=pm(ARM,H,W); PM=pm(PAWP,H,W)
    HM_L=ndi.binary_dilation(HM,iterations=2); HM_L[58:90,:14]=True       # head + halo + whiskers
    yy_=np.arange(H)[:,None]*np.ones((1,W),int)
    HM_L&=~(AM&(yy_>=100))
    AMD=ndi.binary_dilation(AM,iterations=3)
    AMD[136:149,78:108]=True
    def lumv(a): return (a[...,0].astype(int)*3+a[...,1].astype(int)*6+a[...,2])//10
    def med(a,x0,y0,x1,y1):
        r=a[y0:y1,x0:x1]; m=r[...,3]>0
        return tuple(int(v) for v in np.median(r[m][:,:3],axis=0))
    FUR=(238,171,92)
    CREAM=(252,238,212); TAN=med(src,80,170,95,190)
    STRIPE=(219,134,66)
    # ------------------------------------------------------------------ plate
    def make_plate():
        op=src[...,3]>0
        r,gg,bb=[src[...,i].astype(int) for i in range(3)]
        orange=op&(r>205)&(gg>140)&(gg<195)&(bb<130)&~HM_L&~AMD
        tanb=op&(lumv(src)>140)&(yy_>=156)&(np.arange(W)[None,:]>=73)&(np.arange(W)[None,:]<=100)&~AMD
        ia=ndi.distance_transform_edt(~orange,return_indices=True)[1]
        it=ndi.distance_transform_edt(~tanb,return_indices=True)[1]
        b=src.copy()
        b[HM_L]=0
        HR=pm([(96,100),(113,82),(122,86),(122,110),(94,110)],H,W)&HM_L
        keepdark=(lumv(src)<110)&(np.arange(W)[None,:]<46)&(yy_>=121)
        NB=pm([(37,97),(140,97),(140,165),(44,165),(41,122)],H,W)
        armh=AMD&~keepdark&NB
        b[AMD&~keepdark&~NB]=0
        b[armh]=0
        up=(armh|HR)&(yy_<148); lo=armh&(yy_>=148)
        ys,xs=np.where(up); b[ys,xs]=src[ia[0][ys,xs],ia[1][ys,xs]]; b[up,3]=255
        ys,xs=np.where(lo); b[ys,xs]=src[it[0][ys,xs],it[1][ys,xs]]; b[lo,3]=255
        N=pm([(38,97),(66,97),(92,107),(94,116),(66,124),(41,122),(38,112)],H,W)
        b[N,:3]=FUR; b[N,3]=255
        bib=pm([(38,97),(66,97),(76,101),(70,104),(44,106),(39,103)],H,W)
        b[bib,:3]=CREAM
        return b
    PLATE=make_plate()

    # arm hole: copy real fur texture (column fur from below, chest fur from the right)
    def _texfill():
        nonlocal PLATE
        xx=np.arange(W)[None,:]*np.ones((H,1),int)
        dark=(lumv(src)<110)&(xx<46)&(yy_>=121)
        hole=AMD&NBX&(yy_<148)&~dark
        hole|=NBX&pm([(38,97),(66,97),(92,107),(94,116),(66,124),(41,122),(38,112)],H,W)
        L=hole&(xx<=62); R=hole&(xx>62)
        PLATE[L,:3]=FUR; PLATE[L,3]=255
        im=Image.new('L',(W,H),0); dd=ImageDraw.Draw(im)
        for a_,b_ in (((40,129),(52,125)),((40,139),(54,134)),((41,113),(52,109)),((44,120),(56,117))): dd.line([a_,b_],fill=255,width=2)
        sm=(np.asarray(im)>0)&L; PLATE[sm,:3]=STRIPE
        for m,(ox,oy) in ((R,(34,0)),):
            ys,xs=np.where(m)
            sx=np.clip(xs+ox,0,W-1); sy=np.clip(ys+oy,0,H-1)
            v=src[sy,sx]
            lv=lumv(v[None])[0]; bad=(v[:,3]==0)|(lv<120)|(lv>215)
            v[bad,:3]=FUR; v[:,3]=255
            PLATE[ys,xs]=v
    NBX=pm([(37,97),(140,97),(140,165),(44,165),(41,122)],H,W)
    _texfill()
    _op=PLATE[...,3]>0
    _d=ndi.distance_transform_edt(np.pad(_op,1))[1:-1,1:-1]
    _box=np.zeros((H,W),bool); _box[94:131,30:70]=True
    PLATE[_op&_box&(_d<=1),:3]=OUT_HALO
    PLATE[_op&_box&(_d>1)&(_d<=2),:3]=OUT_CORE
    # rebuild the chest: no tan block between the legs (fur copied from the haunch), continuous cream bib
    xx_=np.arange(W)[None,:]*np.ones((H,1),int)
    rb_=PLATE[...,0].astype(int)-PLATE[...,2].astype(int)
    TB=(xx_>=52)&(xx_<=99)&(yy_>=140)&(yy_<=191)&(PLATE[...,3]>0)&(lumv(PLATE)>=110)&(lumv(PLATE)<225)&(rb_<95)
    ys,xs=np.where(TB); sx=np.clip(xs+42,0,W-1); v=src[ys,sx]
    lv=lumv(v[None])[0]; bad=(v[:,3]==0)|(lv<120)|(lv>215)|(v[:,0].astype(int)-v[:,2]<125); v[bad,:3]=FUR; v[:,3]=255
    PLATE[ys,xs]=v
    SM=(xx_>=54)&(xx_<=80)&(yy_>=126)&(yy_<=152)&(PLATE[...,3]>0)&(lumv(PLATE)>=110)
    ys,xs=np.where(SM); v=src[ys,np.clip(xs+36,0,W-1)]
    lv=lumv(v[None])[0]; bad=(v[:,3]==0)|(lv<120)|(lv>215)|(v[:,0].astype(int)-v[:,2]<125); v[bad,:3]=FUR; v[:,3]=255
    PLATE[ys,xs]=v
    seam=(xx_>=48)&(xx_<=72)&(yy_>=138)&(yy_<=160)&(PLATE[...,3]>0)&(lumv(PLATE)>=110)
    for c in range(3):
        mc=ndi.median_filter(PLATE[...,c],size=5); PLATE[...,c]=np.where(seam,mc,PLATE[...,c])
    BIB=[(37,97),(72,97),(71,103),(65,111),(58,120),(51,111),(42,104)]
    bm=pm(BIB,H,W)&(PLATE[...,3]>0)
    PLATE[bm,:3]=CREAM
    bd=ndi.distance_transform_edt(np.pad(bm,1))[1:-1,1:-1]
    PLATE[bm&(bd<=2)&(yy_>=104),:3]=(238,220,194)
    fillm=(AMD&NBX&(yy_<148))|TB|pm([(38,97),(66,97),(92,107),(94,116),(66,124),(41,122),(38,112)],H,W)
    fillm&=(lumv(PLATE)>=110)&~bm
    for c in range(3):
        mc=ndi.median_filter(PLATE[...,c],size=3)
        PLATE[...,c]=np.where(fillm,mc,PLATE[...,c])
    # stray ear-halo specks
    PLATE=clean(PLATE,minisland=40,ring=False)

    # ------------------------------------------------------------------ head variants
    CR=(252,238,214); CR2=(238,220,194); DK=(96,50,52)
    def head_variant(kind):
        h=src.copy(); h[~HM_L]=0
        if kind=='lick': return h
        reg=pm([(37,79),(67,79),(70,90),(67,95),(38,95),(35,88)],H,W)&(src[...,3]>0)
        if kind=='half':
            rows=src[83:96].copy()
            h[reg,:3]=CR
            for i in range(7):
                sr=83+int(round(i*12/6.0))
                line=src[sr,37:68]
                tgt=h[83+i,37:68]
                m=(lumv(line[None])[0]<200)|(line[:,0]<250)&(line[:,1]<200)
                tgt[m,:3]=line[m,:3]
            h[90:96][reg[90:96]]=np.array(list(CR)+[255],np.uint8)
            return h
        h[reg,:3]=CR
        yy=np.arange(H)[:,None]*np.ones((1,W),int)
        h[reg&(yy>=93),:3]=CR2
        for x,y in [(50,78),(50,79),(50,80),(50,81),(49,82),(48,83),(47,83),(46,82),(45,81),(51,82),(52,83),(53,83),(54,82),(55,81),(48,82),(52,82)]:
            h[y,x,:3]=DK; h[y,x,3]=255
        return h
    HV={k:head_variant(k) for k in ('lick','half','closed')}

    # ------------------------------------------------------------------ arm
    SS=4
    def ss_mask(fn):
        im=Image.new('L',(W*SS,H*SS),0); fn(ImageDraw.Draw(im))
        return np.asarray(im.resize((W,H),Image.BOX)).astype(float)/255.0>=0.5
    def PP(p): return (p[0]*SS,p[1]*SS)
    def capsule(d,p0,r0,p1,r1):
        (x0,y0),(x1,y1)=p0,p1
        dx,dy=x1-x0,y1-y0; L=math.hypot(dx,dy) or 1e-6; nx,ny=-dy/L,dx/L
        d.polygon([PP((x0+nx*r0,y0+ny*r0)),PP((x1+nx*r1,y1+ny*r1)),PP((x1-nx*r1,y1-ny*r1)),PP((x0-nx*r0,y0-ny*r0))],fill=255)
        for (x,y),r in ((p0,r0),(p1,r1)): d.ellipse([(x-r)*SS,(y-r)*SS,(x+r)*SS,(y+r)*SS],fill=255)
    def ik(h,a,l1,l2,pref):
        dx,dy=a[0]-h[0],a[1]-h[1]; d=min(math.hypot(dx,dy),l1+l2-0.01); d=max(d,abs(l1-l2)+0.01)
        ang=math.atan2(dy,dx); cb=(l1*l1+d*d-l2*l2)/(2*l1*d); b=math.acos(max(-1,min(1,cb)))
        c=[(h[0]+l1*math.cos(ang+s*b),h[1]+l1*math.sin(ang+s*b)) for s in (1,-1)]
        return max(c,key=lambda p:pref(p))
    S0=(92,129); L1,L2=23.0,41.0; C0=(45,110)
    PAWSPR=src.copy(); PAWSPR[~PM]=0
    def paste(dst,spr,dx,dy):
        s=shift(spr,dx,dy); m=s[...,3]>0; dst[m]=s[m]; return m
    S0=(100,118)
    def draw_leg(cv,E,Wr,S=S0):
        # the licking arm is the front leg: orange fur, darker stripes on the upper part, outline like the body
        yy,xx=np.mgrid[0:H,0:W]
        up=ss_mask(lambda d:capsule(d,S,12.5,E,12.0))
        fo=ss_mask(lambda d:capsule(d,E,12.0,Wr,9.5))
        leg=up|fo
        dist=ndi.distance_transform_edt(np.pad(leg,1))[1:-1,1:-1]
        dS=np.hypot(xx-S[0],yy-S[1])
        fill=leg&(dist>2)&(dS>17)
        col=np.zeros((H,W,3),np.uint8); col[:]=(244,181,102)
        def band(p0,p1,t,w=1.6):
            vx,vy=p1[0]-p0[0],p1[1]-p0[1]; n=math.hypot(vx,vy); vx,vy=vx/n,vy/n
            return np.abs((xx-p0[0])*vx+(yy-p0[1])*vy-t*n)<w
        col[(band(S,E,0.62)&up&~fo)|(band(E,Wr,0.16,1.8)&fo)|(band(E,Wr,0.5,1.4)&fo&(dist>4.5))]=(205,120,55)
        vx,vy=Wr[0]-E[0],Wr[1]-E[1]; n=math.hypot(vx,vy) or 1; nx,ny=-vy/n,vx/n
        if nx>0: nx,ny=-nx,-ny          # shade side = the side facing away from the face (left)
        side=(xx-E[0])*nx+(yy-E[1])*ny
        col[(dist<=4.5)&(side<-3)]=(218,142,72)
        cv[fill,:3]=col[fill]; cv[fill,3]=255
        ol=leg&~(dist>2)&(dS>17)
        cv[ol,:3]=OUT_CORE; cv[ol,3]=255
    def sway(cv,dx):
        if dx==0: return cv
        x0,y0,x1,y1=136,166,182,208
        crop=cv[y0:y1,x0:x1].copy()
        fx=[((136-x0,170-y0),)*2,((160-x0,166-y0),)*2,((181-x0,168-y0),)*2,((136-x0,190-y0),)*2,((136-x0,207-y0),)*2,((160-x0,207-y0),)*2,((181-x0,207-y0),)*2,((150-x0,186-y0),)*2,((165-x0,176-y0),)*2]
        tip=[((176-x0,188-y0),(176+dx-x0,188-y0)),((172-x0,196-y0),(172+dx*0.6-x0,196-y0))]
        o,_=mls_warp(crop,fx+tip)
        cv=cv.copy(); cv[y0:y1,x0:x1]=o
        return cv
    def frame(E,Wr,P,head=(0,0),kind='closed',tail=0):
        cv=PLATE.copy()
        hdx,hdy=head
        hv=shift(HV[kind],hdx,hdy); m=hv[...,3]>0; cv[m]=hv[m]
        hm=shift(HM.astype(np.uint8),hdx,hdy)>0
        ed=hm&~ndi.binary_erosion(hm,structure=np.ones((3,3)),iterations=2)
        cv[ed&(lumv(cv)>110)&(yy_>=88)&(np.arange(W)[None,:]>=60),:3]=OUT_CORE
        draw_leg(cv,E,Wr)
        # paw sprite with outline repair
        dx,dy=int(round(P[0]-C0[0])),int(round(P[1]-C0[1]))
        tmp=np.zeros_like(cv); pm_=paste(tmp,PAWSPR,dx,dy)
        pmask=shift(PM.astype(np.uint8),dx,dy)>0
        edp=pmask&~ndi.binary_erosion(pmask,structure=np.ones((3,3)),iterations=2)
        tmp[edp&(lumv(tmp)>110),:3]=OUT_CORE
        mm=tmp[...,3]>0; cv[mm]=tmp[mm]
        return clean(sway(clean(cv,ring=False),tail),ring=False)
    FR=[dict(E=(86,150),Wr=(85,182),P=(85,195),head=(0,-1),kind='closed',tail=0),
        dict(E=(84,148),Wr=(62,166),P=(50,171),head=(0,-1),kind='closed',tail=-1),
        dict(E=(80,142),Wr=(57,126),P=(47,115),head=(0,0),kind='half',tail=-2),
        dict(E=(76,138),Wr=(55,118),P=(45,108),head=(0,0),kind='lick',tail=-3),
        dict(E=(74,130),Wr=(54,105),P=(41,91),head=(-1,1),kind='closed',tail=-2),
        dict(E=(68,118),Wr=(48,91),P=(37,70),head=(-2,2),kind='closed',tail=-1),
        dict(E=(76,136),Wr=(55,116),P=(46,103),head=(-1,1),kind='closed',tail=0),
        dict(E=(84,146),Wr=(66,162),P=(55,168),head=(0,0),kind='closed',tail=0)]
    def build(): return [frame(**p) for p in FR]


    return build(), [p['head'] for p in FR]


def main():
    os.makedirs(OUTD, exist_ok=True)
    mf = json.load(open(SP + 'manifest.json'))
    res = {}
    spec = {
      'groom':   dict(fn=pose_groom,   fps=8,  loop=True,  eye=[25, 52, 62, 14],
                      events={'raise': 1, 'lick': 2, 'lick2': 3, 'wipe': 4, 'wipe_top': 5, 'lower': 7},
                      extra={'noBlinkFrames': [5]}),
      'stretch': dict(fn=pose_stretch, fps=8,  loop=False, eye=[44, 149, 58, 15],
                      events={'yawn': 2, 'peak': 3, 'release': 4}),
      'scared':  dict(fn=pose_scared,  fps=12, loop=False, eye=[21, 127, 68, 28],
                      events={'peak': 2}, extra={'trembleLoop': [2, 3]}),
    }
    bgc = (110, 20, 90, 255)
    for name, s in spec.items():
        frames, offs = s['fn']()
        base = Image.open(SP + name + '.png')
        m = mf[name]
        for i, f in enumerate(frames):
            assert f.shape[1] == m['w'] and f.shape[0] == m['h'], (name, i, f.shape)
            assert set(np.unique(f[..., 3])) <= {0, 255}
            low = lowest(f)
            assert low == m['anchorY'], (name, i, low, m['anchorY'])
            Image.fromarray(f).save(OUTD + '%s_%d.png' % (name, i))
        x, y, w, h = s['eye']
        rects = [[x + dx, y + dy, w, h] for dx, dy in offs]
        moving = [i for i, (dx, dy) in enumerate(offs) if (dx, dy) != (0, 0)]
        ent = {'frames': len(frames), 'fps': s['fps'], 'loop': s['loop'], 'eyeRect': [x, y, w, h],
               'headMoves': bool(moving), 'headMovingFrames': moving, 'eyeRects': rects, 'events': s['events']}
        ent.update(s.get('extra', {}))
        res[name] = ent
        sheet(frames, TL + 'anim_care_%s_contact.png' % name, 2)
        gif = []
        for f in frames:
            b = Image.new('RGBA', (f.shape[1], f.shape[0]), bgc); b.alpha_composite(Image.fromarray(f)); gif.append(b.convert('P'))
        gif[0].save(TL + 'anim_care_%s.gif' % name, save_all=True, append_images=gif[1:], duration=int(1000 / s['fps']), loop=0, disposal=2)
        print(name, len(frames), 'frames, lowest rows', [lowest(f) for f in frames])
    json.dump(res, open(OUTD + 'care.json', 'w'), indent=1)

if __name__ == '__main__':
    main()
