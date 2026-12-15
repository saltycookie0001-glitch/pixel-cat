# Santa hat sprite: crops the hat from a pixel-art picture on a white background, flood-fills the background transparent from the edges,
# samples the blocky grid (BLOCK px per art pixel, found by hand: colour edges fall on multiples of 4) down to 1 image px per art pixel,
# snaps colours to a small palette, drops pink anti-alias fringe and adds a 1 px dark outline. Usage: python tools/make_hat.py <source image> [out png]
import sys
from collections import deque, Counter
import numpy as np
from PIL import Image
SRC = sys.argv[1]; OUT = sys.argv[2] if len(sys.argv) > 2 else 'assets/sprites/hat-santa.png'
BLOCK, CUT_Y, OUTLINE = 4, 200, (110, 20, 28)  # CUT_Y: rows below this hold a watermark in the source
a = np.array(Image.open(SRC).convert('RGB')).astype(int)[:CUT_Y]
H, W, _ = a.shape
bg = a.min(axis=2) >= 246
seen = np.zeros((H, W), bool); q = deque()
for y, x in [(y, x) for x in range(W) for y in (0, H - 1)] + [(y, x) for y in range(H) for x in (0, W - 1)]:
    if bg[y, x] and not seen[y, x]: seen[y, x] = True; q.append((y, x))
while q:
    y, x = q.popleft()
    for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
        if 0 <= ny < H and 0 <= nx < W and bg[ny, nx] and not seen[ny, nx]: seen[ny, nx] = True; q.append((ny, nx))
ys, xs = np.where(~seen); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
c, f = a[y0:y1, x0:x1], ~seen[y0:y1, x0:x1]
nh, nw = -(-(y1 - y0) // BLOCK), -(-(x1 - x0) // BLOCK)
cell = np.zeros((nh, nw, 3), int); on = np.zeros((nh, nw), bool)
for j in range(nh):
    for i in range(nw):
        yy, xx = min(j * BLOCK + 2, c.shape[0] - 1), min(i * BLOCK + 2, c.shape[1] - 1)
        if f[yy, xx]: on[j, i] = True; cell[j, i] = c[yy, xx]
pal = []
for col, _ in Counter(map(tuple, cell[on])).most_common():
    if all(sum(abs(col[k] - p[k]) for k in range(3)) > 40 for p in pal): pal.append(col)
pal = np.array(pal[:5] + [p for p in pal[5:] if p[0] < 200 and p[1] < 40][:1])  # white, red, greys, dark red
for j in range(nh):
    for i in range(nw):
        if on[j, i]:
            r, g, b = cell[j, i]
            if r > 240 and 150 < g < 235 and b > 150: on[j, i] = False; continue  # pink fringe
            cell[j, i] = pal[np.abs(pal - cell[j, i]).sum(1).argmin()]
DARK = pal[-1]  # a white speck in the red dome (rows above the trim) is anti-alias noise: paint it dark red, like the dome edge
for j in range(min(8, nh)):
    for i in range(nw):
        if on[j, i] and (cell[j, i] == pal[0]).all(): cell[j, i] = DARK
# The source leaves a 1 to 3 cell gap between the pompom and the trim; the outline would run through it as a dark stripe. Close gaps that sit between two white / grey cells
# (fill from the cell on the right), so the trim reads as one band and the outline stays on the outer silhouette only.
pale = lambda c: c.min() >= 200 and c.max() - c.min() < 12
for j in range(nh):
    i = 0
    while i < nw:
        if not on[j, i] and i > 0 and on[j, i - 1]:
            k = i
            while k < nw and not on[j, k]: k += 1
            if k < nw and k - i <= 3 and pale(cell[j, k]) and (pale(cell[j, i - 1]) or j > 11):  # trim side pale; the left side too, or below the dome
                on[j, i:k] = True; cell[j, i:k] = cell[j, k]
            i = k
        else: i += 1
def emit(cell, on, path):  # 1 px dark outline around the opaque cells, alpha 0 / 255 only
    pad = np.pad(on, 1); col = np.pad(cell, ((1, 1), (1, 1), (0, 0)))
    ring = (np.roll(pad, 1, 0) | np.roll(pad, -1, 0) | np.roll(pad, 1, 1) | np.roll(pad, -1, 1)) & ~pad
    out = np.zeros(pad.shape + (4,), np.uint8)
    out[pad, :3] = col[pad]; out[pad, 3] = 255; out[ring, :3] = OUTLINE; out[ring, 3] = 255
    r, cc = np.where(out[:, :, 3] > 0)
    out = out[r.min():r.max() + 1, cc.min():cc.max() + 1]
    Image.fromarray(out, 'RGBA').save(path)
    print(path, out.shape[1], 'x', out.shape[0])
emit(cell, on, OUT)
# Small variant (for heads narrower than the full hat, e.g. the cat): drop evenly spaced art columns and rows by hand-style reduction, same palette and outline.
def thin(n, k): return [int((j + .5) * n / k) for j in range(k)]
dc, dr = thin(nw, 7), thin(nh, 4)
keepc = [i for i in range(nw) if i not in dc]; keepr = [j for j in range(nh) if j not in dr]
emit(cell[np.ix_(keepr, keepc)], on[np.ix_(keepr, keepc)], OUT.replace('.png', '-small.png'))
