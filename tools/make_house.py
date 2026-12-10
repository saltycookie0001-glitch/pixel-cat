"""Cat house sprite: removes the flat mint background of the Gemini source art, shaves the JPEG fringe,
and downsamples with nearest-neighbour style block sampling to true pixel size (1 sprite px = 1 world unit in the app).
usage: python tools/make_house.py   (env S = source px per sprite px, default 7.5 = 0.8x the original 6 (was 3.75 = 1.6x; the house is half that size); T = background tolerance, default 30)
Writes assets/sprites/house.png (back layer, door interior darkened), house_front.png (everything but the door opening: drawn over a cat in the doorway)
and house.json (scale k = 6/S, door opening box, window box, sprite px) and prints feature boxes."""
import json
import os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(D, "Cat's_house", 'Gemini_Generated_Image_eua7mzeua7mzeua7.jpeg')
S = float(os.environ.get('S', 7.5)); T = float(os.environ.get('T', 30))
im = np.asarray(Image.open(SRC).convert('RGB')).astype(float)
H, W, _ = im.shape
# background colour: plane fit through the border (the mint has a faint gradient)
ys, xs = np.mgrid[0:H, 0:W]
edge = np.zeros((H, W), bool); edge[:10] = edge[-10:] = True; edge[:, :10] = edge[:, -10:] = True
A = np.c_[xs[edge], ys[edge], np.ones(edge.sum())]
bg = np.stack([(np.c_[xs.ravel(), ys.ravel(), np.ones(H * W)] @ np.linalg.lstsq(A, im[edge][:, c], rcond=None)[0]).reshape(H, W) for c in range(3)], -1)
dist = np.sqrt(((im - bg) ** 2).sum(-1))
# flood fill from the edges: background = near-bg pixels connected to the border
near = dist < T
lab, _ = ndi.label(near)
border = np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]); border = border[border > 0]
fg = ~np.isin(lab, border)
# fringe: shave two pixels of boundary that are still close to the background colour (JPEG blend), then keep the biggest blob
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
        c = den[yc - 1:yc + 2, xc - 1:xc + 2].reshape(-1, 3)
        out[by, bx, :3] = np.median(c, 0).astype(np.uint8); out[by, bx, 3] = 255
print('house', w, 'x', h, 'src crop', (x0, y0, x1, y1))

def box(mask):
    yy, xx = np.where(mask)
    return (int(xx.min()), int(yy.min()), int(xx.max()) + 1, int(yy.max()) + 1) if len(yy) else None
rgb = out[..., :3].astype(int); a = out[..., 3] > 0
K = 6 / S                                                     # scale vs the original 87x94 sprite (JS: src/housegeo.js BASE is measured at K = 1)
# door opening: the dark blob at the doorway (seed = original door centre * K); the opening step cuts thin links to other dark pixels, the dilation gives the ear tips back
dark = a & (rgb.sum(-1) < 225) & (rgb[..., 0] < 115)
dl, _ = ndi.label(ndi.binary_opening(dark, structure=np.ones((5, 5))))
door = ndi.binary_fill_holes(ndi.binary_dilation(dl == dl[int(70 * K), int(43 * K)], structure=np.ones((3, 3)), iterations=2) & dark)
floor = a & (rgb.sum(-1) < 300) & (rgb[..., 0] < 135)       # the lit floor strip under the dark interior belongs to the opening too (a cat stands on it)
cols = np.zeros(w, bool); cols[box(door)[0] + 2:box(door)[2] - 2] = True
for _ in range(14):
    below = np.zeros_like(door); below[1:] = door[:-1]
    door |= below & floor & cols[None, :]
db = box(door)
# window: the dark glass panes within the round frame near the original window centre (43, 30) * K
wy, wx, wr = int(30 * K), int(43 * K), int(12 * K)
yy, xx = np.mgrid[0:h, 0:w]
wm = a & (rgb.sum(-1) < 300) & (rgb[..., 0] < 130) & ((yy - wy) ** 2 + (xx - wx) ** 2 < wr * wr) & ~door
wb = box(wm)
print('k', round(K, 3), 'door box', db, 'window box', wb)
# darken the interior a little so the doorway reads as dark; front layer = house without the opening
back = out.copy(); back[door, :3] = (back[door, :3] * 0.78).astype(np.uint8)
front = out.copy(); front[door, 3] = 0
sp = os.path.join(D, 'assets', 'sprites')
Image.fromarray(back).save(os.path.join(sp, 'house.png')); Image.fromarray(front).save(os.path.join(sp, 'house_front.png'))
json.dump({'w': w, 'h': h, 'k': round(K, 4), 'door': list(db), 'floor': db[3] - 3, 'window': list(wb) if wb else None}, open(os.path.join(sp, 'house.json'), 'w'))
print('wrote house.png, house_front.png, house.json', w, 'x', h)
blue = a & (rgb[..., 2] > rgb[..., 0] + 25)                    # bowl
print('opaque rows: top', box(a)[1], 'bottom', box(a)[3], '| bowl box', box(blue))
top = np.where(a.any(1))[0][0]; print('roof apex x at top row', np.where(a[top])[0])
