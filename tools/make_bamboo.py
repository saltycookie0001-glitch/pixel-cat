"""Panda home: a small pixel-art bamboo grove, same format as the cat house (assets/sprites/house*.png/json, see tools/make_house.py).
usage: python tools/make_bamboo.py   (deterministic: fixed seed)
Writes assets/sprites/panda/house.png (back layer: dark hollow between the stalks), house_front.png (everything but the hollow, drawn over a panda in the doorway)
and house.json (same keys as the cat's). Outline colour and the 1-px painter-order outline follow the cat art.
ponytail: leaves are 1x polygons (no anti-alias, no per-leaf shading); upgrade path: hand-drawn leaf stamps."""
import json
import math
import os
import random
import numpy as np
from PIL import Image, ImageDraw

D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = 70, 76
DOOR = (21, 43, 49, 68)                      # hollow between the stalks (x0, y0, x1, y1), same box semantics as the cat house door
OUT = (53, 35, 27)                           # outline: sampled from assets/sprites/house.png
HL, LT, MD, DK, DD = (200, 232, 128), (150, 204, 88), (98, 164, 70), (60, 118, 62), (38, 78, 52)
SOIL, SOIL2, GRASS, GRASS2 = (160, 112, 70), (124, 84, 54), (110, 176, 70), (70, 132, 60)
HOLLOW = (44, 62, 46)
rng = random.Random(7)
img = np.zeros((H, W, 4), np.uint8)

def paint(mask, colour):
    """Outline (4-neighbour ring, dark brown) then fill: later elements overlap earlier ones with a clean 1-px edge."""
    ring = np.zeros_like(mask)
    ring[1:] |= mask[:-1]; ring[:-1] |= mask[1:]; ring[:, 1:] |= mask[:, :-1]; ring[:, :-1] |= mask[:, 1:]
    img[ring & ~mask] = (*OUT, 255)
    if callable(colour):
        for y, x in zip(*np.where(mask)): img[y, x] = (*colour(x, y), 255)
    else: img[mask] = (*colour, 255)

def rect(x0, y0, x1, y1):
    m = np.zeros((H, W), bool); m[max(y0, 0):y1, max(x0, 0):x1] = True; return m

def stalk(x, top, bot, nodes):
    """3-px body (highlight | mid | dark column), node rings 1 px wider on each side."""
    def col(px, py):
        c = [LT, MD, DK][px - x]
        return HL if px == x and (py * 7 + x) % 11 < 3 else c
    paint(rect(x, top, x + 3, bot), col)
    for ny in nodes:
        paint(rect(x - 1, ny, x + 4, ny + 1), DK)
        img[ny, x:x + 3, :3] = DD

def leaf(bx, by, ang, ln, wd, colour):
    a = math.radians(ang); dx, dy = math.cos(a), math.sin(a)
    mx, my = bx + dx * ln * 0.45, by + dy * ln * 0.45
    pts = [(bx, by), (mx - dy * wd, my + dx * wd), (bx + dx * ln, by + dy * ln), (mx + dy * wd, my - dx * wd)]
    im = Image.new('L', (W, H), 0); ImageDraw.Draw(im).polygon(pts, fill=255)
    m = np.asarray(im) > 0
    paint(m, colour)
    # centre rib: a lighter pixel line along the leaf
    for t in range(1, int(ln * 0.7)):
        px, py = int(round(bx + dx * t)), int(round(by + dy * t))
        if 0 <= px < W and 0 <= py < H and m[py, px]: img[py, px, :3] = HL if colour == LT else LT

def cluster(cx, cy, spec):
    for ang, ln, wd, c in spec: leaf(cx, cy, ang, ln, wd, c)

# --- hollow (back layer only: the front layer cuts DOOR out): dark interior with a lit floor strip ---
x0, y0, x1, y1 = DOOR
hm = rect(x0, y0, x1, y1)
for r_, row in enumerate([6, 4, 3, 2, 1, 1]): hm[y0 + r_, x0:x0 + row] = hm[y0 + r_, x1 - row:x1] = False  # arched top corners
img[hm] = (*HOLLOW, 255)
img[y1 - 6:y1, x0:x1] = (*SOIL2, 255)
dm = hm.copy()
# --- back stalks (inside the hollow, dimmed) ---
stalk(24, 20, 66, [30, 41, 52, 61]); stalk(43, 6, 66, [16, 27, 38, 49, 60])
for yy, xx in zip(*np.where(dm)):
    if tuple(img[yy, xx, :3]) in (LT, MD, DK, HL, DD): img[yy, xx, :3] = (img[yy, xx, :3] * 0.62).astype(np.uint8)
# --- ground slab: grass top, soil below, rounded bottom corners ---
slab = rect(1, 66, 69, 75)
for cx_, cy_ in [(1, 74), (68, 74)]: slab[cy_, cx_] = False
def ground(px, py):
    if py == 66: return GRASS
    if py == 67: return GRASS2
    return SOIL if (px * 3 + py * 5) % 7 else SOIL2
paint(slab, ground)
for bx in range(3, 67, 3):                      # grass blades along the top edge
    h = rng.choice([1, 2, 2, 3]); paint(rect(bx, 66 - h, bx + 1, 66), GRASS if rng.random() < .6 else GRASS2)
for px, py in [(10, 71), (26, 72), (41, 70), (55, 73), (62, 70)]: img[py, px:px + 2, :3] = SOIL2  # pebbles / clods
# --- front stalks (cover everything beside the hollow) ---
stalk(3, 33, 67, [42, 52, 62]); stalk(16, 22, 67, [31, 42, 53, 63]); stalk(10, 9, 67, [19, 30, 41, 52, 62])
stalk(50, 15, 67, [25, 36, 47, 58]); stalk(63, 26, 67, [36, 47, 58]); stalk(57, 4, 67, [14, 25, 36, 47, 58])
# --- leaves: tips of each stalk, plus an arch over the hollow ---
def spec(n, spread, ln):
    return [(a, ln + rng.randint(-1, 2), 1.2, rng.choice([LT, MD, MD, DK])) for a in n]
cluster(44, 8, spec([200, 235, 270, 305, 340, 20, 160], 0, 9))
cluster(11, 11, spec([195, 230, 265, 300, 335, 20, 160], 0, 9))
cluster(58, 6, spec([200, 235, 270, 305, 345, 25, 155], 0, 9))
cluster(17, 24, spec([200, 245, 295, 340, 25], 0, 7))
cluster(51, 17, spec([200, 245, 295, 340, 25, 160], 0, 7))
cluster(4, 35, spec([200, 250, 300, 345, 15], 0, 6))
cluster(64, 28, spec([200, 250, 300, 340, 20], 0, 6))
cluster(25, 22, spec([190, 250, 300, 355], 0, 6))
# canopy over the doorway: leaves hang from the stalks on both sides, tips stop above the hollow (y < 43)
cluster(18, 36, spec([5, 25, 45, 340], 0, 8)); cluster(51, 36, spec([175, 155, 135, 200], 0, 8))
cluster(28, 34, spec([20, 55, 85], 0, 6)); cluster(41, 34, spec([160, 125, 95], 0, 6))
cluster(32, 28, spec([60, 90, 120, 30, 150], 0, 8)); cluster(38, 30, spec([70, 100, 130, 40, 150], 0, 7))
cluster(22, 36, spec([10, 40, 70], 0, 7)); cluster(47, 36, spec([170, 140, 110], 0, 7))
# --- bottom tuft in front ---
for bx, h in [(2, 3), (7, 2), (14, 3), (19, 2), (49, 3), (54, 2), (60, 3), (66, 2)]: paint(rect(bx, 66 - h, bx + 1, 67), GRASS)

# keep the hollow's top edge clear of leaf tips: nothing of the front layer may be opaque inside DOOR (cut below) -- the hollow itself is the back layer
back = img.copy(); back[hm & (back[..., 3] > 0), :3] = (back[hm & (back[..., 3] > 0), :3] * 0.78).astype(np.uint8)
front = img.copy(); front[hm, 3] = 0
sp = os.path.join(D, 'assets', 'sprites', 'panda'); os.makedirs(sp, exist_ok=True)
Image.fromarray(back).save(os.path.join(sp, 'house.png')); Image.fromarray(front).save(os.path.join(sp, 'house_front.png'))
json.dump({'w': W, 'h': H, 'k': 0.8, 'door': list(DOOR), 'floor': DOOR[3] - 3, 'window': [32, 22, 40, 30]}, open(os.path.join(sp, 'house.json'), 'w'))
print('wrote panda/house.png, house_front.png, house.json', W, 'x', H)
