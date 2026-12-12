# Cuts art/dragon/sheet-parts.png (4x2 cells) into the dragon's cut-out rig parts: assets/sprites/dragon/rig/{head,body,tail,flegN,flegF,hlegN,hlegF}.png + rig.json.
# Cells: 1 head, 2 body (+ folded wings), 3 tail (long, drawn root-left: flipped here so the root is on the right like the cat's), 4 near front leg, 5 far front leg,
# 6 near hind leg, 7 far hind leg, 8 the assembled dragon (reference for the joints). The sheet draws the parts ~1.5x bigger than cell 8: each part is fitted into cell 8 by colour match
# (tail: also over rotations -> tailRest), then the whole rig is scaled so its silhouette area equals the base walk sprite's (same global scale F as the other cuts). Palette = the dragon's own (k-means 32). Deterministic.
# Arg: optional PNG path for a check image (cell 8 beside the re-assembled rest pose).
import json,os,sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from extract_dragon import *
OUT=os.path.join(SP,'rig');NAMES=['head','body','tail','flegN','flegF','hlegN','hlegF']
XS=[(6,346),(360,698),(712,1050),(1064,1402)];YS=[(6,346),(360,698)] # inside the thin grid lines (x 350-353, 702-705, 1054-1057; y 350-353)

def cut(im):
    H,W,_=im.shape;dist=bgfit(im,5);m=ndi.binary_opening(dist>T,iterations=1)|(dist>90);m=main_blob(m);m=fill_small(m)
    for _ in range(2):
        ep=m&~ndi.binary_erosion(m,structure=np.ones((3,3)));m=m&~(ep&(dist<E))
    m=main_blob(m);ys,xs=np.where(m);y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
    a=np.dstack([im.clip(0,255).astype(np.uint8),(m*255).astype(np.uint8)])[y0:y1,x0:x1];a[a[...,3]==0,:3]=0;return a
def cells():
    im=np.asarray(Image.open(os.path.join(ART,'sheet-parts.png')).convert('RGB')).astype(float)
    return [im[YS[r][0]:YS[r][1],XS[c][0]:XS[c][1]] for r in range(2) for c in range(4)]
def feat(a): al=a[...,3:4]/255.;return np.concatenate([a[...,:3]/255.*al,al],-1)
def ssd_min(Fc,q,win=None): # win = (x0,x1,y0,y1) range of the part's top-left corner; best offset of part q inside the assembled dragon: mean squared colour+alpha error over the part's own pixels
    from scipy.signal import fftconvolve
    Fq=feat(q);mk=(q[...,3]>127)*1.;s=0
    if Fq.shape[0]>Fc.shape[0] or Fq.shape[1]>Fc.shape[1]: return 1e9,0,0
    for k in range(4): s=s+fftconvolve(Fc[...,k]**2,mk[::-1,::-1],mode='valid')-2*fftconvolve(Fc[...,k],(mk*Fq[...,k])[::-1,::-1],mode='valid')+(mk*Fq[...,k]**2).sum()
    s=s/mk.sum()
    if win:
        x0,x1,y0,y1=win;k=np.full(s.shape,np.inf);k[max(0,y0):max(0,y1),max(0,x0):max(0,x1)]=0;s=s+k
        if not np.isfinite(s).any(): return 1e9,0,0
    y,x=np.unravel_index(s.argmin(),s.shape);return float(s[y,x]),int(x),int(y)
def rot(a,deg): return np.asarray(Image.fromarray(a,'RGBA').rotate(deg,expand=True,resample=Image.NEAREST)) # deg counter-clockwise on screen
def rotpt(p,a,b,deg): # where point p of image a lands in rot(a,deg) (b = the rotated image)
    t=np.radians(deg);x,y=p[0]-a.shape[1]/2,p[1]-a.shape[0]/2
    return (b.shape[1]/2+np.cos(t)*x+np.sin(t)*y,b.shape[0]/2-np.sin(t)*x+np.cos(t)*y)
def top(a): return float(np.where(a[:int(a.shape[0]*0.3),:,3].any(0))[0].mean()) # column centre of the thigh top
def blob(a): # centre of the round top blob of a leg
    m=a[...,3]>0;h=a.shape[0];w=m[:int(h*0.35)].sum(1);r=int(np.argmax(w));cols=np.where(m[r])[0]
    return ((cols.min()+cols.max())/2.0,float(np.where(m.any(1))[0].min()+0.55*w.max()))
def foot(a): m=a[...,3]>0;c=np.where(m[-5:].any(0))[0];return ((c.min()+c.max())/2.0,a.shape[0]-1.0)

def build():
    PAL=base_palette();cs=cells();cat=cut(cs[7]);raw=dict(zip(NAMES,[cut(c) for c in cs[:7]]));raw['tail']=raw['tail'][:,::-1].copy();Fc=feat(cat)
    wk=np.asarray(Image.open(os.path.join(SP,'walk.png')).convert('RGBA'))[...,3]>0;fc=float(np.sqrt(wk.sum()/(cat[...,3]>0).sum()))
    fit={};CH=cat.shape[0]
    for n in ['head','body']:
        b=min((ssd_min(Fc,rs(raw[n],s))+(s,) for s in np.arange(0.55,0.86,0.01)),key=lambda r:r[0]);fit[n]=dict(s=b[3],x=b[1],y=b[2])
    def leg(n,xr): # legs are dark on dark: scale and place within a window (x range, feet near the ground line of cell 8)
        b=None
        for s in np.arange(0.34,0.70,0.01):
            q=rs(raw[n],s);h=q.shape[0];c=ssd_min(Fc,q,(xr[0],xr[1],CH-8-h,CH+1-h))+(s,)
            if b is None or c[0]<b[0]: b=c
        fit[n]=dict(s=b[3],x=b[1],y=b[2])
    leg('hlegN',(0,110));leg('flegN',(165,265))
    N=fit['hlegN'];q=rs(raw['hlegN'],N['s']);r=rs(raw['hlegF'],N['s']) # far hind leg: same scale and hip as the near one (nudged back), paws level
    fit['hlegF']=dict(s=N['s'],x=int(round(N['x']+top(q)-top(r)+8)),y=N['y']+q.shape[0]-r.shape[0])
    NF=fit['flegN'];qf=rs(raw['flegN'],NF['s']);rf=rs(raw['flegF'],NF['s']) # far front leg: shoulder 8 px forward, paws level
    fit['flegF']=dict(s=NF['s'],x=int(round(NF['x']+top(qf)-top(rf)+8)),y=NF['y']+qf.shape[0]-rf.shape[0])
    # tail: scale of the legs, rotation (clockwise degrees = tailRest) and place by colour match; the root blob (right end of the flipped part) is the pivot
    # the tail is thin and dark: colour match is unreliable, so it is hard-coded from cell 8 (measured by eye; re-measure if the sheet is redrawn): scale 0.65, root blob on the
    # rump at ROOT (cell-8 px), rotated TAILREST degrees clockwise so the flipped part's root-to-tip line stands up like the reference.
    ts,TAILREST,ROOT=0.65,52,(48,160);fit['tail']=dict(s=ts,x=0,y=0)
    print('fit',{k:(round(v['s'],2),v['x'],v['y']) for k,v in fit.items()})
    placed={n:outline(snap(rs(raw[n],fit[n]['s']*fc),PAL)) for n in NAMES}
    H8,W8=cat.shape[0]*fc,cat.shape[1]*fc;pos={n:np.array([fit[n]['x']*fc,fit[n]['y']*fc]) for n in NAMES if n!='tail'}
    piv={n:blob(placed[n]) for n in NAMES if 'leg' in n}
    m=placed['head'][...,3]>0;hh=m.shape[0];cols=np.where(m[hh-8:].any(0))[0];piv['head']=((cols.min()+cols.max())/2.0,hh*0.88)
    ys,xs=np.where(placed['body'][...,3]>0);piv['body']=(float(xs.mean()),float(ys.mean()));piv['tail']=tail_root(placed['tail'])
    world={n:pos[n]+np.array(piv[n]) for n in pos};world['tail']=np.array(ROOT,float)*fc;bpos=pos['body']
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
    if len(sys.argv)>1: # check image: the assembled dragon (cell 8, same scale) beside the parts at their rest positions (tail rotated by tailRest about its root)
        ORD=['hlegF','flegF','tail','body','hlegN','flegN','head'];img=Image.new('RGBA',(int(W8)*2+40,int(H8)+20),(110,20,90,255))
        a8=Image.fromarray(cat,'RGBA');img.alpha_composite(a8.resize((round(a8.width*fc),round(a8.height*fc)),Image.BICUBIC),(0,10))
        for n in ORD:
            p=placed[n]
            ox,oy=pos[n] if n!='tail' else world['tail']-np.array(piv['tail'])
            if n=='tail': P=150;p=np.asarray(Image.fromarray(np.pad(p,((P,P),(P,P),(0,0))),'RGBA').rotate(-TAILREST,center=(piv['tail'][0]+P,piv['tail'][1]+P),resample=Image.NEAREST));ox,oy=ox-P,oy-P
            img.alpha_composite(Image.fromarray(p,'RGBA'),(int(W8)+40+int(round(ox)),10+int(round(oy))),(0,0)) if ox>=0 and oy>=0 else img.alpha_composite(Image.fromarray(p,'RGBA').crop((max(0,-int(round(ox))),max(0,-int(round(oy))),p.shape[1],p.shape[0])),(int(W8)+40+max(0,int(round(ox))),10+max(0,int(round(oy)))))
        img.save(sys.argv[1])
    return rig
def rs(a,s): return rescale(a,s)
def tail_root(a): # the round root blob: right end of the flipped tail
    ys,xs=np.where(a[...,3]>0);k=xs>=xs.max()-0.12*(xs.max()-xs.min());return (float(xs[k].mean()),float(ys[k].mean()))
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True);print(json.dumps(build()))
