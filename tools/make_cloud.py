# Make assets/sprites/cloud.png from the AI source art: python tools/make_cloud.py <source image> [width in px]
# Grey background -> transparent (flood fill from the border, stopped by the dark outline), crop, shrink to a true pixel size
# (box average, then a 6-colour palette and hard alpha so every pixel is flat colour), preview at 6x on a sky colour.
import sys, os
import numpy as np
from collections import deque
from PIL import Image

src, W = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 76
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
im = Image.open(src).convert('RGB'); a = np.asarray(im).astype(int)
dark = a.sum(2) < 330                                   # navy outline (grey background is much brighter)
h, w = dark.shape
out = np.zeros((h, w), bool); q = deque()
for x in range(w):
    for y in (0, h - 1):
        if not dark[y, x] and not out[y, x]: out[y, x] = True; q.append((y, x))
for y in range(h):
    for x in (0, w - 1):
        if not dark[y, x] and not out[y, x]: out[y, x] = True; q.append((y, x))
while q:
    y, x = q.popleft()
    for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
        if 0 <= ny < h and 0 <= nx < w and not out[ny, nx] and not dark[ny, nx]: out[ny, nx] = True; q.append((ny, nx))
alpha = (~out).astype(np.uint8) * 255
ys, xs = np.where(~out); box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
rgba = Image.fromarray(np.dstack([a.astype(np.uint8), alpha]), 'RGBA').crop(box)
tw = W; th = round(rgba.height * W / rgba.width)
# premultiplied box average so the grey never bleeds into the edge
r = np.asarray(rgba).astype(float); al = r[..., 3:] / 255
pm = Image.fromarray((r[..., :3] * al).astype(np.uint8)).resize((tw, th), Image.BOX)
am = Image.fromarray(r[..., 3].astype(np.uint8)).resize((tw, th), Image.BOX)
A = np.asarray(am).astype(float) / 255; C = np.asarray(pm).astype(float) / np.maximum(A[..., None], 1e-3)
mask = A > 0.5
from scipy import ndimage
lab, nl = ndimage.label(mask)                          # drop stray specks: keep the biggest blob
if nl > 1: mask = lab == (np.argmax(np.bincount(lab.ravel())[1:]) + 1)
D = np.asarray(Image.fromarray((dark & ~out).astype(np.uint8) * 255).crop(box).resize((tw, th), Image.BOX)).astype(float) / 255
line = mask & (D > 0.22)                                # keep the thin outline as one flat navy colour
navy = np.median(a[dark & ~out], axis=0)
pal = np.asarray(Image.fromarray(np.clip(C, 0, 255).astype(np.uint8)).quantize(5, method=Image.MEDIANCUT).convert('RGB')).copy()
pal[line] = navy.astype(np.uint8)
res = np.dstack([pal, mask.astype(np.uint8) * 255]); res[~mask] = 0
Image.fromarray(res, 'RGBA').save(os.path.join(root, 'assets', 'sprites', 'cloud.png'))
prev = Image.new('RGBA', (tw, th), (120, 180, 230, 255)); prev.alpha_composite(Image.fromarray(res, 'RGBA'))
os.makedirs(os.path.join(root, 'tools', 'shots'), exist_ok=True)
prev.resize((tw * 6, th * 6), Image.NEAREST).save(os.path.join(root, 'tools', 'shots', 'cloud_preview.png'))
print('cloud', tw, 'x', th)
