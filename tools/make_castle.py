"""Dragon castle sprite: cuts the owner's pixel castle (art/dragon/castle.jpeg, white background) into the house format of the cat house.
usage: python tools/make_castle.py   (env S = source px per sprite px, default 11 -> about 93x96; T = white tolerance, default 22)
Writes assets/sprites/dragon/house.png (back layer), house_front.png (everything but the doorway opening) and house.json (w,h,k,door,floor,window).
Deterministic: fixed k-means seed, no randomness elsewhere. Needs numpy, PIL, scipy."""
import json
import os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(D, 'art', 'dragon', 'castle.jpeg') # copy of the owner's "Dragon's house.jpeg"
OUT = os.path.join(D, 'assets', 'sprites', 'dragon')
S = float(os.environ.get('S', 11)); T = float(os.environ.get('T', 22)); NCOL = 32; PEEL = int(os.environ.get('PEEL', 228))
im = np.asarray(Image.open(SRC).convert('RGB')).astype(float)
H, W, _ = im.shape
# background = white; flood fill from the border (JPEG noise stays under T, the light-grey stone is far from white)
dist = np.sqrt(((im - 255.0) ** 2).sum(-1))
lab, _ = ndi.label(dist < T)
border = np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]); border = border[border > 0]
fg = ~np.isin(lab, border)
# shave the JPEG fringe: boundary pixels that are still near-white blends
for _ in range(2):
    edgepx = fg & ~ndi.binary_erosion(fg, structure=np.ones((3, 3)))
    fg &= ~(edgepx & (dist < T * 2.2))
l2, k = ndi.label(fg, structure=np.ones((3, 3)))
fg = l2 == (1 + int(np.argmax(ndi.sum(fg, l2, range(1, k + 1)))))
fg = ndi.binary_fill_holes(fg)
ys_, xs_ = np.where(fg)
y0, y1, x0, x1 = ys_.min(), ys_.max() + 1, xs_.min(), xs_.max() + 1
h, w = int(np.ceil((y1 - y0) / S)), int(np.ceil((x1 - x0) / S))
den = np.stack([ndi.median_filter(im[..., c], size=3) for c in range(3)], -1)
out = np.zeros((h, w, 4), np.uint8)
for by in range(h):
    for bx in range(w):
        ya, xa = int(round(y0 + by * S)), int(round(x0 + bx * S))
        ya2, xa2 = max(ya + 1, int(round(y0 + (by + 1) * S))), max(xa + 1, int(round(x0 + (bx + 1) * S)))
        m = fg[ya:ya2, xa:xa2]
        if m.size == 0 or m.mean() < 0.5: continue
        yc, xc = (ya + ya2) // 2, (xa + xa2) // 2
        out[by, bx, :3] = np.median(den[yc - 1:yc + 2, xc - 1:xc + 2].reshape(-1, 3), 0).astype(np.uint8); out[by, bx, 3] = 255
a = out[..., 3] > 0
# white halo: boundary blocks that are still near-white (JPEG blend of the old background) are peeled off, two rounds
for _ in range(2):
    bd = a & ~ndi.binary_erosion(a, structure=np.ones((3, 3)), border_value=0)
    pe = bd & (out[..., :3].min(-1) > PEEL)
    out[pe] = 0; a = out[..., 3] > 0
# palette: k-means (fixed seed, fixed iterations) on the opaque pixels, snapped to the cluster centres
pts = out[a][:, :3].astype(float)
rng = np.random.RandomState(7)
cen = pts[rng.choice(len(pts), NCOL, replace=False)]
for _ in range(25):
    lb = np.argmin(((pts[:, None] - cen[None]) ** 2).sum(-1), 1)
    for i in range(NCOL):
        if (lb == i).any(): cen[i] = pts[lb == i].mean(0)
lb = np.argmin(((pts[:, None] - cen[None]) ** 2).sum(-1), 1)
out[a, :3] = np.round(cen[lb]).astype(np.uint8)
print('castle', w, 'x', h, 'src crop', (x0, y0, x1, y1), 'colours', len(np.unique(out[a][:, :3], axis=0)))

def box(mask):
    yy, xx = np.where(mask)
    return (int(xx.min()), int(yy.min()), int(xx.max()) + 1, int(yy.max()) + 1) if len(yy) else None
rgb = out[..., :3].astype(int)
sx = lambda v: (v - x0) / S; sy = lambda v: (v - y0) / S        # source px -> sprite px
# doorway opening: the dark interior of the arched door (source box x 462-598, y 900-1105), seed = its centre; wood and the light arch ring stay in the front layer
yy, xx = np.mgrid[0:h, 0:w]
lim = (xx >= sx(462)) & (xx < sx(598)) & (yy >= sy(900)) & (yy < sy(1105))
dark = a & lim & (rgb.sum(-1) < 190) & (rgb[..., 0] < 75)
dl, _ = ndi.label(dark)
door = dl == dl[int(sy(1010)), int(sx(525))]
door = ndi.binary_fill_holes(door)
db = box(door)
# floor strip: the lit step under the dark opening, if any, belongs to the opening so a dragon can stand on it (none here: the sill is wood)
# window: the big tower window on the right (source x 750-790, y 605-740): a square 6 x 6 box on its glass (round glow, diameter = box width)
wcx = int(round(sx(770))); wtop = int(round(sy(625)))
wb = (wcx - 3, wtop, wcx + 3, wtop + 6)
print('door box', db, 'window box', wb)
back = out.copy(); back[door, :3] = (back[door, :3] * 0.78).astype(np.uint8)
front = out.copy(); front[door, 3] = 0
os.makedirs(OUT, exist_ok=True)
Image.fromarray(back).save(os.path.join(OUT, 'house.png')); Image.fromarray(front).save(os.path.join(OUT, 'house_front.png'))
K = round(w / 87, 4)                                          # housegeo.js scales its cat-house estimates (roof, wall, eave, bowl, post) by k = w / 87
json.dump({'w': w, 'h': h, 'k': K, 'door': list(db), 'floor': db[3] - 2, 'window': list(wb)}, open(os.path.join(OUT, 'house.json'), 'w'))
print('wrote dragon/house.png, house_front.png, house.json', w, 'x', h, 'k', K)
