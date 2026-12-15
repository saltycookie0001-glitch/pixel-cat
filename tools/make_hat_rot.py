# Pre-rendered tilted Santa hats (src/hat.js): the hat leans with a head that looks up a wall. Usage: python tools/make_hat_rot.py
# RotSprite style, so the pixels stay on the art grid: take the finished hat, strip its outline, Scale2x three times (8x), rotate with nearest neighbour,
# shrink back with a majority vote (a colour of the palette, never a blend; alpha 0 / 255 only), tidy stray pixels, add the 1 px outline again.
# The anchor (the middle of the trim, a pixel) moves to the exact middle of the square output, so the runtime needs no anchor table.
# Writes hat-santa-r<deg>.png and hat-santa-small-r<deg>.png (deg = counter-clockwise turn of a hat on a right-facing head).
import os
from collections import Counter
import numpy as np
from PIL import Image
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'sprites')
OUTLINE = (110, 20, 28)
HATS = {'hat-santa': (21, 14), 'hat-santa-small': (17, 11)}  # file -> anchor (x, y) in image px, as in hat.json / hat.js
ANGLES = [30, 45, 60, 90]
def scale2x(a):  # EPX: a pixel takes the colour of two equal neighbours (corner rule), so diagonal edges stay clean
    h, w = a.shape[:2]; p = np.pad(a, ((1, 1), (1, 1), (0, 0)), mode='edge')
    A, B, C, Dd, E = p[:-2, 1:-1], p[1:-1, 2:], p[1:-1, :-2], p[2:, 1:-1], a
    eq = lambda x, y: (x == y).all(2)
    out = np.repeat(np.repeat(a, 2, 0), 2, 1)
    for oy, ox, p1, p2, x, y in ((0, 0, A, C, B, Dd), (0, 1, A, B, C, Dd), (1, 0, Dd, C, B, A), (1, 1, Dd, B, C, A)):
        m = eq(p1, p2) & ~eq(p1, x) & ~eq(p2, y)
        out[oy::2, ox::2][m] = p1[m]
    return out
def tilt(path, anchor, ang):
    im = np.array(Image.open(path).convert('RGBA')); h, w = im.shape[:2]; ax, ay = anchor
    keep = (im[:, :, 3] > 0) & ~(im[:, :, :3] == OUTLINE).all(2)  # the body of the hat without its outline
    R = int(np.ceil(np.hypot(max(ax, w - ax), max(ay, h - ay)))) + 3; n = 2 * R + 1
    cv = np.zeros((n, n, 4), np.uint8); cv[R - ay:R - ay + h, R - ax:R - ax + w][keep] = im[keep]
    big = cv
    for _ in range(3): big = scale2x(big)
    c = 8 * R + 4
    big = np.array(Image.fromarray(big, 'RGBA').rotate(ang, resample=Image.NEAREST, center=(c, c)))
    out = np.zeros_like(cv); on = np.zeros((n, n), bool)
    for y in range(n):
        for x in range(n):
            blk = big[y * 8:y * 8 + 8, x * 8:x * 8 + 8].reshape(-1, 4); op = blk[blk[:, 3] > 0]
            if len(op) * 2 > 64: on[y, x] = True; out[y, x] = Counter(map(tuple, op)).most_common(1)[0][0]
    for _ in range(2):  # tidy: drop a pixel with no side neighbour, fill a gap with three
        pad = np.pad(on, 1); nb = pad[:-2, 1:-1].astype(int) + pad[2:, 1:-1] + pad[1:-1, :-2] + pad[1:-1, 2:]
        on &= nb >= 1
        fill = ~on & (nb >= 3)
        for y, x in zip(*np.where(fill)):
            near = [tuple(out[y + dy, x + dx]) for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)) if 0 <= y + dy < n and 0 <= x + dx < n and on[y + dy, x + dx]]
            out[y, x] = Counter(near).most_common(1)[0][0]; on[y, x] = True
    pad = np.pad(on, 1); col = np.pad(out, ((1, 1), (1, 1), (0, 0)))
    ring = (np.roll(pad, 1, 0) | np.roll(pad, -1, 0) | np.roll(pad, 1, 1) | np.roll(pad, -1, 1)) & ~pad
    fin = np.zeros(pad.shape + (4,), np.uint8); fin[pad] = col[pad]; fin[pad, 3] = 255; fin[ring, :3] = OUTLINE; fin[ring, 3] = 255
    ys, xs = np.where(fin[:, :, 3] > 0); m = R + 1  # the anchor pixel is (m, m) now
    half = max(m - ys.min(), ys.max() - m, m - xs.min(), xs.max() - m)
    return Image.fromarray(fin[m - half:m + half + 1, m - half:m + half + 1], 'RGBA')
if __name__ == '__main__':
    for name, anc in HATS.items():
        for a in ANGLES:
            o = os.path.join(D, '%s-r%d.png' % (name, a)); tilt(os.path.join(D, name + '.png'), anc, a).save(o); print(o, Image.open(o).size)
