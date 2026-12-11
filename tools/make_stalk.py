"""Panda bamboo stalk (tall, at the left screen edge): repeating segment + crown + base + one leaf sprig, same style/palette as tools/make_bamboo.py.
usage: python tools/make_stalk.py   (deterministic: fixed seed; writes assets/sprites/panda/stalk_{tile,top,base,sprig0}.png and stalk.json)
All images are W px wide with the trunk at the same columns, so the app stacks them at one x. 1 art px = 1 world unit, like the grove (house.json k).
ponytail: leaves are 1x polygons (no per-leaf shading), the trunk is perfectly straight; upgrade path: hand-drawn stamps and a slight lean per segment."""
import json
import math
import os
import random
import numpy as np
from PIL import Image, ImageDraw

D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = (53, 35, 27)
HL, LT, MD, DK, DD = (200, 232, 128), (150, 204, 88), (98, 164, 70), (60, 118, 62), (38, 78, 52)
GRASS, GRASS2, SOIL, SOIL2 = (110, 176, 70), (70, 132, 60), (160, 112, 70), (124, 84, 54)
W, TX, T = 14, 2, 14                           # image width (14 px = 28 screen px at 1920x1080: the whole stalk stays this close to the left edge), trunk first column (body = 3 cols), segment height
WALL = TX + 5                                  # first column right of the trunk's outline + node ring (where the panda's paws touch)
rng = random.Random(11)

def canvas(h): return np.zeros((h, W, 4), np.uint8)
def rect(h, x0, y0, x1, y1):
    m = np.zeros((h, W), bool); m[max(y0, 0):y1, max(x0, 0):x1] = True; return m
def paint(img, mask, colour):
    ring = np.zeros_like(mask)
    ring[1:] |= mask[:-1]; ring[:-1] |= mask[1:]; ring[:, 1:] |= mask[:, :-1]; ring[:, :-1] |= mask[:, 1:]
    img[ring & ~mask] = (*OUT, 255)
    if callable(colour):
        for y, x in zip(*np.where(mask)): img[y, x] = (*colour(x, y), 255)
    else: img[mask] = (*colour, 255)

def body(px, py):
    c = [LT, MD, DK][px - TX]
    return HL if px == TX and ((py % T) * 7 + px) % 11 < 3 else c
def trunk(img, y0, y1, nodes):
    h = img.shape[0]
    paint(img, rect(h, TX, y0, TX + 3, y1), body)
    for ny in nodes:
        paint(img, rect(h, TX - 1, ny, TX + 4, ny + 1), DK)
        img[ny, TX:TX + 3, :3] = DD

def leaf(img, bx, by, ang, ln, wd, colour):
    h = img.shape[0]
    a = math.radians(ang); dx, dy = math.cos(a), math.sin(a)
    mx, my = bx + dx * ln * 0.45, by + dy * ln * 0.45
    pts = [(bx, by), (mx - dy * wd, my + dx * wd), (bx + dx * ln, by + dy * ln), (mx + dy * wd, my - dx * wd)]
    im = Image.new('L', (W, h), 0); ImageDraw.Draw(im).polygon(pts, fill=255)
    m = np.asarray(im) > 0
    paint(img, m, colour)
    for t in range(1, int(ln * 0.7)):
        px, py = int(round(bx + dx * t)), int(round(by + dy * t))
        if 0 <= px < W and 0 <= py < h and m[py, px]: img[py, px, :3] = HL if colour == LT else LT
def cluster(img, cx, cy, angs, ln, wd=1.2):
    for ang in angs: leaf(img, cx, cy, ang, ln + rng.randint(-1, 2), wd, rng.choice([LT, MD, MD, DK]))
def save(img, name): Image.fromarray(img).save(os.path.join(D, 'assets', 'sprites', 'panda', name))

# --- tile: one segment, node ring on row 1 (row 0 = the ring's top outline), cut from the middle of a long strip so the edges join seamlessly ---
strip = canvas(T * 4)
trunk(strip, 0, T * 4, [T * k + 1 for k in range(4)])
tile = strip[T:2 * T].copy()
assert (strip[T:2 * T] == strip[2 * T:3 * T]).all(), 'tile must repeat exactly'
save(tile, 'stalk_tile.png')

# --- sprig: a small leaf fan on the right of the trunk (the left side has no room); attach point = row SA, aligned with a node row ---
SA = 10
im = canvas(20)
for ang, ln in [(-45, 5), (-15, 6), (15, 5), (-75, 4)]: leaf(im, TX + 4, SA, ang, ln, 1.1, rng.choice([LT, MD, MD, DK]))
save(im, 'stalk_sprig0.png')

# --- crown: leaf clusters at the top of the screen, drawn over the trunk ---
top = canvas(22)
trunk(top, 0, 22, [])
cluster(top, TX + 1, 11, [200, 235, 270, 305, 340, 20, 160, 130], 6)
cluster(top, TX + 4, 6, [-20, 15, 50, -60], 5)
save(top, 'stalk_top.png')

# --- base: a grass tuft and a root swell; the bottom row sits on the taskbar line (feet line) ---
base = canvas(9)
paint(base, rect(9, TX - 1, 3, TX + 4, 9), lambda px, py: (HL if px == TX - 1 else LT if px < TX + 1 else MD if px < TX + 3 else DK) if py < 8 else SOIL2)
for bx in range(0, 13, 2):
    hh = rng.choice([2, 3, 3, 4]); paint(base, rect(9, bx, 9 - hh, bx + 1, 8), GRASS if rng.random() < .6 else GRASS2)
for bx in (TX, TX + 2): paint(base, rect(9, bx, 8, bx + 1, 9), SOIL)
cluster(base, TX + 5, 6, [-30, -60, 10], 4)
save(base, 'stalk_base.png')

json.dump({'w': W, 'k': 0.8, 'trunk': TX, 'wall': WALL, 'tile': T, 'node': 1, 'sprigAt': SA, 'sprigEvery': 3, 'topH': 22, 'baseH': 9}, open(os.path.join(D, 'assets', 'sprites', 'panda', 'stalk.json'), 'w'))
print('wrote stalk_*.png + stalk.json')
