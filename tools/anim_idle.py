# Idle animations for sit (8 frames) and sleep (6 frames). Run: python tools/anim_idle.py
# Method: smooth inverse warps (nearest-neighbour) for ear/chest/back, and layered per-column lifts for the tails.
# No limb is cut and rotated: tail pixels are lifted column-wise (outline moves with the fur), ears/chest are warped.
import json, math, os
import numpy as np
from PIL import Image

import os; D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SP = D + '\\assets\\sprites\\'
AN = SP + 'anim\\'
TL = D + '\\tools\\'
os.makedirs(AN, exist_ok=True)
BG = (110, 20, 90, 255)

def load(n): return np.asarray(Image.open(SP + n + '.png').convert('RGBA')).copy()
def lum(a): return (a[..., 0].astype(int) * 3 + a[..., 1].astype(int) * 6 + a[..., 2]) // 10
def sstep(e0, e1, x):
    t = np.clip((np.asarray(x, float) - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)

def inv_warp(a, ddx, ddy):
    """out(p) = src(p - d(p)); nearest neighbour, hard alpha kept"""
    H, W = a.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W]
    sx = np.rint(xx - ddx).astype(int); sy = np.rint(yy - ddy).astype(int)
    ok = (sx >= 0) & (sx < W) & (sy >= 0) & (sy < H)
    out = np.zeros_like(a)
    out[ok] = a[sy[ok], sx[ok]]
    return out

def lift_layer(a, mask, dcol):
    """remove masked pixels, repaste them shifted up by dcol[x] (<=0 means up) on top; nothing is cut-and-rotated"""
    H, W = a.shape[:2]
    out = a.copy(); out[mask] = 0
    for x in range(W):
        ys = np.where(mask[:, x])[0]
        if not len(ys): continue
        d = int(dcol[x])
        ny = ys + d
        k = (ny >= 0) & (ny < H)
        out[ny[k], x] = a[ys[k], x]
    return out

def dcol_from(prof, W):
    d = np.zeros(W, int)
    for x, v in prof.items(): d[x] = v
    return d

def stretch_bottom(a, xs, ground):
    """add 1 row of dark outline under columns whose lowest row is ground-1 (keeps the halo row last): a planted contact patch"""
    a = a.copy()
    for x in xs:
        op = np.where(a[:, x, 3] > 0)[0]
        if not len(op): continue
        b = op.max()
        if b == ground - 1:
            a[b + 1, x] = a[b, x]; a[b, x] = a[b - 1, x]
    return a

def despike(a, box, iters=3):
    """drop 1-px-wide spikes / 1-px-tall threads that a steep column shift leaves on the silhouette"""
    a = a.copy(); x0, y0, x1, y1 = box
    for _ in range(iters):
        op = a[..., 3] > 0
        fill = ~op & np.roll(op, 1, 1) & np.roll(op, -1, 1) & np.roll(op, 1, 0)   # 1-px gaps in the edge
        fill[:y0] = False; fill[y1:] = False; fill[:, :x0] = False; fill[:, x1:] = False
        a[fill] = np.roll(a, 1, 0)[fill]
        op = a[..., 3] > 0
        L = np.roll(op, 1, 1); R = np.roll(op, -1, 1); U = np.roll(op, 1, 0); Dn = np.roll(op, -1, 0)
        bad = op & ((~L & ~R) | (~U & ~Dn))
        sel = np.zeros_like(bad); sel[y0:y1, x0:x1] = True
        a[bad & sel] = 0
    return a

def lowest(a): return int(np.where(a[..., 3] > 0)[0].max())

# =================================================================== SIT (8 frames)
NS = 8
sit0 = load('sit'); HS, WS = sit0.shape[:2]; GS = 219
sit_base = stretch_bottom(sit0, range(100, 134), GS)

def sit_tail_mask(a):
    op = a[..., 3] > 0; L = lum(a)
    m = np.zeros(op.shape, bool)
    for x in range(84, 134):
        y = 201 if x >= 88 else 200
        while y > 186 and not (L[y, x] < 105): y -= 1       # lower edge of the dark outline band
        top = y - 1 if x >= 88 else 198
        m[top:, x] = op[top:, x]
    m[:, :84] = False
    return m
SIT_MASK = sit_tail_mask(sit_base)

def sit_tail_d(k):
    d = np.zeros(WS, int); A = 6.0
    for x in range(84, 134):
        s = float(sstep(128, 86, x))
        ph = 2 * math.pi * k / NS - 1.25 * s            # tip lags the base
        d[x] = -int(round(A * (s ** 1.5) * float(sstep(83, 93, x)) * (0.5 - 0.5 * math.cos(ph))))
    return d

EAR_TH = [0, 0, 0, 0, -3, 9, 4, 0]                      # degrees, +ve = right ear flicks outward/down
def sit_frame(k):
    a = sit_base.copy()
    H, W = a.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    # breathing: chest rises ~1 px and flanks widen ~0.7 px (below the chin, above the paws/tail)
    b = 0.5 - 0.5 * math.cos(2 * math.pi * k / NS)
    wy = sstep(90, 110, yy) * (1 - sstep(140, 180, yy))
    ddy = -0.95 * b * wy
    ddx = 0.75 * b * wy * np.clip((xx - 68) / 58.0, -1, 1)
    # ear twitch: smooth rotation about the ear base, weighted so the head/eyes stay untouched
    th = math.radians(EAR_TH[k])
    if th:
        cx, cy = 100.0, 34.0
        w = sstep(40, 10, yy) * sstep(76, 90, xx)
        rx = (xx - cx) * math.cos(th) - (yy - cy) * math.sin(th) - (xx - cx)
        ry = (xx - cx) * math.sin(th) + (yy - cy) * math.cos(th) - (yy - cy)
        ddx = ddx + w * rx; ddy = ddy + w * (ry + 0.1 * abs(EAR_TH[k]) * sstep(20, 4, yy))
    a = inv_warp(a, ddx, ddy)
    # tail sway (layered column lift, follow-through)
    return despike(lift_layer(a, SIT_MASK, sit_tail_d(k)), (80, 186, 140, 219))

# =================================================================== SLEEP (6 frames)
NZ = 6
sl0 = load('sleep'); HZ, WZ = sl0.shape[:2]; GZ = 124
def sleep_tail_mask(a):
    op = a[..., 3] > 0; m = np.zeros(op.shape, bool)
    for x in range(108, 142):
        top = 97 if x <= 134 else 101
        m[top:, x] = op[top:, x]
    return m
SL_MASK = sleep_tail_mask(sl0)
SL_FLICK = [0, 0, 1, 5, 2, 1]
BR = [0.0, 0.5, 1.0, 0.85, 0.45, 0.0]                     # breathing weight per frame (exhale/inhale)

def sleep_frame(k):
    a = sl0.copy()
    H, W = a.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    wx = sstep(112, 140, xx) * (1 - 0.35 * sstep(185, 212, xx))
    wy = (1 - sstep(10, 104, yy)) * (yy >= 4)
    wy = np.where(yy < 40, 1.0, wy)
    wt = wx * wy * (1 - sstep(96, 100, yy) * (1 - sstep(138, 150, xx)))   # tail tip region stays put
    ddy = -1.8 * BR[k] * wt
    a = inv_warp(a, np.zeros_like(ddy), ddy)
    d = np.zeros(WZ, int)
    for x in range(108, 142):
        s = float(sstep(141, 112, x)) ** 1.3
        d[x] = -int(round(SL_FLICK[k] * s))
    return despike(lift_layer(a, SL_MASK, d), (100, 92, 145, 124))

# =================================================================== output
def sheet(frames, name, fps):
    n = len(frames); H, W = frames[0].shape[:2]
    sh = Image.new('RGBA', (n * W * 2, H * 2), BG)
    gif = []
    for k, f in enumerate(frames):
        bg = Image.new('RGBA', (W, H), BG); bg.alpha_composite(Image.fromarray(f))
        sh.paste(bg.resize((W * 2, H * 2), Image.NEAREST), (k * W * 2, 0))
        g = bg.resize((W * 2, H * 2), Image.NEAREST).convert('P', palette=Image.ADAPTIVE, colors=128)
        gif.append(g)
    sh.save(TL + 'anim_idle_%s_contact.png' % name)
    gif[0].save(TL + 'anim_idle_%s.gif' % name, save_all=True, append_images=gif[1:], duration=int(1000 / fps), loop=0, disposal=2)

if __name__ == '__main__':
    out = {}
    sf = [sit_frame(k) for k in range(NS)]
    zf = [sleep_frame(k) for k in range(NZ)]
    for nm, fr, base, G in (('sit', sf, sit0, GS), ('sleep', zf, sl0, GZ)):
        for k, f in enumerate(fr):
            f[f[..., 3] > 0, 3] = 255
            Image.fromarray(f).save(AN + '%s_%d.png' % (nm, k))
        print(nm, 'size', fr[0].shape[:2], 'lowest', [lowest(f) for f in fr], 'want', G,
              'alpha', sorted(set(np.unique(np.stack(fr)[..., 3]))))
    # eye box identity check
    ER = [29, 46, 72, 26]
    ref = sf[0][ER[1]:ER[1] + ER[3], ER[0]:ER[0] + ER[2]]
    print('sit eyeRect identical', all(np.array_equal(f[ER[1]:ER[1] + ER[3], ER[0]:ER[0] + ER[2]], sit0[ER[1]:ER[1] + ER[3], ER[0]:ER[0] + ER[2]]) for f in sf))
    ZR = [34, 55, 62, 26]
    print('sleep eyeRect identical', all(np.array_equal(f[ZR[1]:ZR[1] + ZR[3], ZR[0]:ZR[0] + ZR[2]], sl0[ZR[1]:ZR[1] + ZR[3], ZR[0]:ZR[0] + ZR[2]]) for f in zf),
          'head (x<100) identical', all(np.array_equal(f[:, :100], sl0[:, :100]) for f in zf))
    from scipy import ndimage as ndi
    for nm, fr, base in (('sit', sf, sit0), ('sleep', zf, sl0)):
        print(nm, 'components base/frames', ndi.label(base[..., 3] > 0, np.ones((3, 3)))[1], [ndi.label(f[..., 3] > 0, np.ones((3, 3)))[1] for f in fr],
              'holes base/frames', int((ndi.binary_fill_holes(base[..., 3] > 0) & (base[..., 3] == 0)).sum()), [int((ndi.binary_fill_holes(f[..., 3] > 0) & (f[..., 3] == 0)).sum()) for f in fr])
    sheet(sf, 'sit', 5); sheet(zf, 'sleep', 5)
    out['sit'] = dict(frames=NS, fps=5, loop=True, eyeRect=ER, headMoves=False,
                      events=dict(earTwitch=5, tailPeak=6, inhale=4))
    out['sleep'] = dict(frames=NZ, fps=5, loop=True, eyeRect=ZR, headMoves=False,
                        events=dict(tailFlick=3, inhalePeak=2))
    json.dump(out, open(AN + 'idle.json', 'w'), indent=1)
