"""Cat house sprite: removes the flat mint background of the Gemini source art, shaves the JPEG fringe,
and downsamples with nearest-neighbour style block sampling to true pixel size (1 sprite px = 1 world unit in the app).
usage: python tools/make_house.py   (env S = source px per sprite px, default 6; T = background tolerance, default 30)
Writes assets/sprites/house.png and prints feature boxes (door, bowl, post, roof apex) in sprite px."""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(D, "Cat's_house", 'Gemini_Generated_Image_eua7mzeua7mzeua7.jpeg')
S = int(os.environ.get('S', 6)); T = float(os.environ.get('T', 30))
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
h, w = -(-(y1 - y0) // S), -(-(x1 - x0) // S)
den = np.stack([ndi.median_filter(im[..., c], size=3) for c in range(3)], -1)
out = np.zeros((h, w, 4), np.uint8)
for by in range(h):
    for bx in range(w):
        ya, xa = y0 + by * S, x0 + bx * S
        m = fg[ya:ya + S, xa:xa + S]
        if m.size == 0 or m.mean() < 0.5: continue
        c = den[ya + S // 2 - 1:ya + S // 2 + 2, xa + S // 2 - 1:xa + S // 2 + 2].reshape(-1, 3)
        out[by, bx, :3] = np.median(c, 0).astype(np.uint8); out[by, bx, 3] = 255
Image.fromarray(out).save(os.path.join(D, 'assets', 'sprites', 'house.png'))
print('house.png', w, 'x', h, 'src crop', (x0, y0, x1, y1))

def box(mask):
    yy, xx = np.where(mask)
    return (int(xx.min()), int(yy.min()), int(xx.max()) + 1, int(yy.max()) + 1) if len(yy) else None
rgb = out[..., :3].astype(int); a = out[..., 3] > 0
dark = a & (rgb.sum(-1) < 190) & (rgb[..., 0] < 100)             # door interior
blue = a & (rgb[..., 2] > rgb[..., 0] + 25)                      # bowl
print('opaque rows: top', box(a)[1], 'bottom', box(a)[3])
print('door interior box', box(dark)); print('bowl box', box(blue))
top = np.where(a.any(1))[0][0]; print('roof apex x at top row', np.where(a[top])[0])
