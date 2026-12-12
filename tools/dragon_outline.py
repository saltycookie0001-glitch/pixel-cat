# Shared last step of every dragon extractor: a clean dark outline instead of the light-background fringe (the sheets' cut-outs keep a 2 px pale/peach rim).
# outline(a) works IN PLACE on the sprite's own pixels (same alpha, same size, so manifest / rig anchors never move):
#  1. rim = the outermost opaque layer (touches transparency, 8-neighbour) -> DARK (the dragon's own darkest purple-black);
#  2. pale pixels (light, low saturation: the peach/white fringe) in the next 2 layers that connect to the rim -> the nearest body colour behind them;
#  3. alpha stays 0 / 255. Pale details deeper than 3 px (eye whites, teeth, belly, wing stars) are never touched.
# Deterministic (no randomness). Used by extract_dragon*.py, extract_dragon_wings.py and make_dragon_climb.py.
import numpy as np
from scipy import ndimage as ndi
DARK=(30,16,33)
def pale(rgb):
    r=rgb.astype(int);mx=r.max(-1);mn=r.min(-1);warm=(r[...,0]>=130)&(r[...,0]>r[...,2]+12)&(r[...,0]>=r[...,1]) # peach / pink blends of the fringe (the dragon's own purples have blue >= red)
    return ((r.mean(-1)>=110)&((mx-mn)<=36))|((r.mean(-1)>=85)&((mx-mn)<=22))|warm
def outline(a,depth=3):
    a=np.array(a,np.uint8,copy=True);m=a[...,3]>0;m=np.where(a[...,3]>0,True,False);a[...,3]=np.where(m,255,0)
    d=ndi.distance_transform_cdt(np.pad(m,1),metric='chessboard')[1:-1,1:-1];pl=pale(a[...,:3])
    band=(d==1);st=np.ones((3,3),bool);fringe=np.zeros_like(m)
    for k in range(2,depth+1):
        nxt=(d==k)&pl&ndi.binary_dilation(band|fringe,structure=st);fringe|=nxt
    keep=m&~band&~fringe
    if keep.any():
        _,(iy,ix)=ndi.distance_transform_edt(~keep,return_indices=True);a[...,:3][fringe]=a[...,:3][iy[fringe],ix[fringe]]
    a[...,:3][band]=DARK;a[...,:3][~m]=0;return a
