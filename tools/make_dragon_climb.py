# Builds the dragon's wall-climb frames from the cut-out rig parts (assets/sprites/dragon/rig, made by extract_dragon_parts.py): the dragon hangs upright, belly to the wall (wall = right edge),
# wings folded (they are part of the body), tail hanging, legs alternating reach / pull (diagonal pairs). Writes anim/{climb_0..3,climbreach_0,climbledge_0,jumpdown_0,land_0}.png + anim/climb.json
# and merges the entries into manifest.json. jumpdown and land are the jump frames 3 and 0 of anim/jump_*.png (extract_dragon_extra.py). Parts are rotated with nearest-neighbour (palette stays crisp).
# Run order: extract_dragon.py, extract_dragon_parts.py, extract_dragon_extra.py, make_dragon_climb.py. Deterministic. Optional arg: contact sheet PNG path.
import json,os,sys
import numpy as np
from PIL import Image
from extract_dragon import SP,crop
from dragon_outline import outline
RIG=os.path.join(SP,'rig');AN=os.path.join(SP,'anim');M=json.load(open(os.path.join(RIG,'rig.json')))
P=dict((n,Image.open(os.path.join(RIG,n+'.png')).convert('RGBA')) for n in ['head','body','tail','flegN','flegF','hlegN','hlegF'])
CV=900;C=(CV//2,CV//2) # canvas and the body pivot on it
def rotv(v,deg): t=np.radians(deg);return (v[0]*np.cos(t)+v[1]*np.sin(t),-v[0]*np.sin(t)+v[1]*np.cos(t)) # CCW on screen
def put(cv,n,deg,at): # part n rotated deg (CCW) about its pivot, pivot on canvas point at
    im=P[n];pv=M[n]['pivot'] if n!='body' else M['body']['pivot'];K=140
    big=Image.new('RGBA',(im.width+2*K,im.height+2*K));big.paste(im,(K,K));big=big.rotate(deg,center=(pv[0]+K,pv[1]+K),resample=Image.NEAREST)
    cv.alpha_composite(big,(int(round(at[0]-pv[0]-K)),int(round(at[1]-pv[1]-K))))
def chord_angle(): # screen angle (math, CCW, up positive) of the tail's root->tip line in the part file
    a=np.asarray(P['tail'])[...,3]>0;ys,xs=np.where(a);r=np.array(M['tail']['pivot']);d=np.hypot(xs-r[0],ys-r[1]);i=d.argmax();return np.degrees(np.arctan2(-(ys[i]-r[1]),xs[i]-r[0]))
def pose(tb,legs,head=-8,tail=(-0.25,1.0),bob=(0,0)):
    """tb = body rotation (CCW deg; ~80 = head up, belly to the wall on the right), legs = world rotation of each leg from hanging down (90 = pointing at the wall),
    head = extra rotation of the head, tail = world direction the tail hangs in (screen x,y), bob = body offset."""
    cv=Image.new('RGBA',(CV,CV));c=(C[0]+bob[0],C[1]+bob[1]);bp=M['body']['pivot']
    J=lambda n:np.array(c)+np.array(rotv((M[n]['attach'][0]-bp[0],M[n]['attach'][1]-bp[1]),tb))
    for n in ['hlegF','flegF']: put(cv,n,legs[n],J(n))
    put(cv,'tail',np.degrees(np.arctan2(-tail[1],tail[0]))-chord_angle(),J('tail'))
    put(cv,'body',tb,c)
    for n in ['hlegN','flegN']: put(cv,n,legs[n],J(n))
    put(cv,'head',tb+head,J('head'));return np.asarray(cv)
TB=80;REACH,PULL,MID=130,55,92 # leg world angles: up-right reach, down-right pull, flat on the wall
def cyc(k): # diagonal pairs: near fore + far hind, far fore + near hind; k = frame 0..3 of the loop
    a=[MID+46*np.cos(2*np.pi*k/4),MID-46*np.cos(2*np.pi*k/4)];hind=lambda s:MID+36*s
    return {'flegN':a[0],'hlegF':hind(np.cos(2*np.pi*k/4+0.6)),'flegF':a[1],'hlegN':hind(-np.cos(2*np.pi*k/4+0.6))}
def hand(fr): # all frames on one canvas, bottoms and right edges (the wall) aligned
    fr=[crop(a) for a in fr];W=max(a.shape[1] for a in fr);H=max(a.shape[0] for a in fr);out=[]
    for a in fr: c=np.zeros((H,W,4),np.uint8);c[H-a.shape[0]:,W-a.shape[1]:]=a;out.append(c)
    return out
def feet_pad(a): # one frame, tight crop (the jump frames come padded)
    return crop(a)

frames=[pose(TB+1.5*np.sin(2*np.pi*k/4),cyc(k),bob=(0,-3*np.sin(2*np.pi*k/4)**2),tail=(-0.3+0.1*np.sin(2*np.pi*k/4),1.0)) for k in range(4)]
reach=pose(TB+4,{'flegN':REACH+10,'flegF':REACH-5,'hlegN':MID+12,'hlegF':MID-12},head=-14)
ledge=pose(38,{'flegN':112,'flegF':100,'hlegN':60,'hlegF':48},head=-4,tail=(-0.55,0.85))
fr=hand(frames+[reach]);climb,reach=[outline(a) for a in fr[:4]],outline(fr[4])
ledge=outline(crop(ledge))
jmp=lambda i:np.asarray(Image.open(os.path.join(AN,f'jump_{i}.png')).convert('RGBA'))
out={'climb':climb,'climbreach':[reach],'climbledge':[ledge],'jumpdown':[feet_pad(jmp(3))],'land':[feet_pad(jmp(0))]}
man=json.load(open(os.path.join(SP,'manifest.json')));meta={}
for nm,fr in out.items():
    for i,a in enumerate(fr): Image.fromarray(a,'RGBA').save(os.path.join(AN,f'{nm}_{i}.png'))
    h,w=fr[0].shape[:2];cols=np.where(fr[0][max(0,h-3):,:,3]>0)[1]
    man[nm]={'w':int(w),'h':int(h),'anchorX':int((cols.min()+cols.max())//2),'anchorY':int(h-1),'frames':len(fr)}
    meta[nm]={'frames':len(fr),'fps':8 if nm=='climb' else 1,'loop':nm=='climb','headMoves':False,'events':{}};print(nm,len(fr),[a.shape[1::-1] for a in fr])
json.dump(meta,open(os.path.join(AN,'climb.json'),'w'),indent=1);json.dump(man,open(os.path.join(SP,'manifest.json'),'w'),indent=1)
if len(sys.argv)>1:
    allf=out['climb']+out['climbreach']+out['climbledge']+out['jumpdown']+out['land'];cw=max(a.shape[1] for a in allf)+10;rh=max(a.shape[0] for a in allf)+10
    sh=Image.new('RGBA',(cw*len(allf),rh),(110,20,90,255))
    for k,a in enumerate(allf): sh.alpha_composite(Image.fromarray(a,'RGBA'),(k*cw+cw-5-a.shape[1] if k<5 else k*cw+(cw-a.shape[1])//2,rh-5-a.shape[0]))
    for k in range(5): 
        for y in range(rh): sh.putpixel((k*cw+cw-5,y),(0,255,0,255))
    sh.save(os.path.abspath(sys.argv[1]))
