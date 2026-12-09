# Redrawn walk cycle (8 frames): legless body + freshly drawn legs. Run: python tools/walk2.py
import json, math
import numpy as np
from scipy import ndimage as ndi
from PIL import Image, ImageDraw

import os; D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SP = D + r'\assets\sprites' + '\\'
TL = D + r'\tools' + '\\'
src = np.asarray(Image.open(SP + 'walk.png').convert('RGBA')).copy()
H, W = src.shape[:2]            # 228, 251
GROUND = H - 1                  # 227
NF = 8

OUT_CORE = (88, 42, 40)
OUT_HALO = (112, 86, 90)
ORANGE = (241, 173, 98)
ORANGE_LT = (247, 190, 118)
STRIPE = (219, 134, 66)
FAR = (205, 126, 64)
FAR_DK = (186, 108, 54)
CREAM = (252, 238, 212)
CREAM_SH = (232, 206, 178)
FAR_PAW = (224, 190, 156)
TAN = (214, 184, 152)
TOE = (150, 105, 85)

def poly_mask(pts, scale=1):
    im = Image.new('L', (W, H), 0)
    ImageDraw.Draw(im).polygon([(x, y) for x, y in pts], fill=255)
    return np.asarray(im) > 0

def lum(a):
    return (a[..., 0].astype(int) * 3 + a[..., 1].astype(int) * 6 + a[..., 2]) // 10

# ---------------------------------------------------------------- legless body
# C = outer edge of the new belly / haunch / chest underside (everything below is erased)
C_HAUNCH = [(21, 166), (19, 172), (18, 178), (18, 183), (20, 187), (26, 190), (34, 192), (42, 192),
            (49, 190), (57, 186), (63, 182), (72, 181), (123, 181), (158, 182), (168, 182), (172, 179), (180, 174),
            (186, 170), (191, 166), (195, 162), (198, 157), (199, 150)]

def make_body():
    a = src.copy()
    # erase polygon: below the line C, whole width
    below = [(0, 166)] + C_HAUNCH + [(260, 150), (260, 240), (0, 240)]
    er = poly_mask(below)
    # keep the original left silhouette above y=182 (the polygon starts at y=182)
    a[er] = 0
    # drop floaters
    op = a[..., 3] > 0
    l, n = ndi.label(op, structure=np.ones((3, 3)))
    sz = ndi.sum(op, l, range(1, n + 1))
    a[l != 1 + int(np.argmax(sz))] = 0
    op = a[..., 3] > 0
    # polyline raster
    ln = Image.new('L', (W, H), 0)
    ImageDraw.Draw(ln).line(C_HAUNCH, fill=255, width=1)
    near_c = ndi.binary_dilation(np.asarray(ln) > 0, structure=np.ones((3, 3)), iterations=5)
    dist = ndi.distance_transform_edt(np.pad(op, 1))[1:-1, 1:-1]
    band = op & near_c & (dist <= 3)
    # clean the belly: tan under-shade in place of the old far-leg outline/fill
    tan = poly_mask([(76, 171), (122, 171), (122, 178), (76, 178)]) & op
    a[tan, :3] = TAN
    # remove leftover interior leg outlines (dark pixels that are not the new outline)
    zone = np.zeros((H, W), bool); zone[156:200, 30:205] = True
    bad = zone & op & ~band & (lum(a) < 128)
    good = op & ~bad & ~band & ~tan
    idx = ndi.distance_transform_edt(~good, return_indices=True)[1]
    ys, xs = np.where(bad)
    a[ys, xs, :3] = a[idx[0][ys, xs], idx[1][ys, xs], :3]
    # fresh outline stroke along the underside
    a[band & (dist <= 1), :3] = OUT_HALO
    a[band & (dist > 1), :3] = OUT_CORE
    return a, band

BODY, BAND = make_body()

# ---------------------------------------------------------------- leg drawing
SS = 4  # supersampling for the leg masks (result is thresholded: hard alpha)

def ss_mask(draw_fn):
    im = Image.new('L', (W * SS, H * SS), 0)
    d = ImageDraw.Draw(im)
    draw_fn(d)
    m = np.asarray(im.resize((W, H), Image.BOX)).astype(float) / 255.0
    return m >= 0.5

def P(p):
    return (p[0] * SS, p[1] * SS)

def capsule(d, p0, r0, p1, r1):
    (x0, y0), (x1, y1) = p0, p1
    dx, dy = x1 - x0, y1 - y0
    L = math.hypot(dx, dy) or 1e-6
    nx, ny = -dy / L, dx / L
    d.polygon([P((x0 + nx * r0, y0 + ny * r0)), P((x1 + nx * r1, y1 + ny * r1)),
               P((x1 - nx * r1, y1 - ny * r1)), P((x0 - nx * r0, y0 - ny * r0))], fill=255)
    for (x, y), r in ((p0, r0), (p1, r1)):
        d.ellipse([(x - r) * SS, (y - r) * SS, (x + r) * SS, (y + r) * SS], fill=255)

def ik(h, a, l1, l2, sign):
    """joint position for a two-bone leg; sign=+1 bends the joint toward +x (forward), -1 backward"""
    dx, dy = a[0] - h[0], a[1] - h[1]
    d = min(math.hypot(dx, dy), l1 + l2 - 0.01)
    ang = math.atan2(dy, dx)
    cosb = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)
    b = math.acos(max(-1, min(1, cosb)))
    # candidate joints either side of the h->a line; pick the one on the requested side
    c1 = (h[0] + l1 * math.cos(ang + b), h[1] + l1 * math.sin(ang + b))
    c2 = (h[0] + l1 * math.cos(ang - b), h[1] + l1 * math.sin(ang - b))
    return c1 if (c1[0] - c2[0]) * sign > 0 else c2

R_H, R_K, R_A, R_T = 14.0, 12.5, 10.5, 9.5   # outer radii (outline included); shin ~21 px wide like the source
OUTL = 3

class Leg:
    def __init__(s, name, hip, near, front, off):
        s.name, s.hip, s.near, s.front, s.off = name, hip, near, front, off
        s.l1, s.l2 = 22.0, 21.0
        s.sign = 1 if front else -1

def gait(leg, k, stride=36.0, duty=0.6, lift=5.0):
    """foot phase -> (dx from hip reference, lift, paw tilt, planted)"""
    ph = (k / NF + leg.off) % 1.0
    if ph < duty:
        u = ph / duty
        return stride / 2 - stride * u, 0.0, 0.0, True
    u = (ph - duty) / (1 - duty)
    e = u * u * (3 - 2 * u)
    x = -stride / 2 + stride * e
    return x, lift * math.sin(math.pi * u), 0.5 * math.sin(math.pi * u) - 0.25 * u ** 3, False

def leg_geometry(leg, k, dy):
    gx, lift, tilt, planted = gait(leg, k)
    hip = (leg.hip[0], leg.hip[1] + dy)
    # paw capsule: ankle circle A, toe circle T
    cy = GROUND + 1 - R_A - lift          # planted: paw bottom edge = 228 (row 227)
    A = (leg.hip[0] + gx - 4.0, cy)
    th = tilt
    T = (A[0] + 12.0 * math.cos(th), A[1] + 12.0 * math.sin(th))
    K = ik(hip, A, leg.l1, leg.l2, leg.sign)
    return dict(hip=hip, K=K, A=A, T=T, tilt=th, planted=planted, lift=lift)

def render_leg(leg, g):
    hip, K, A, T = g['hip'], g['K'], g['A'], g['T']
    out = ss_mask(lambda d: (capsule(d, hip, R_H, K, R_K), capsule(d, K, R_K, A, R_A), capsule(d, A, R_A, T, R_T)))
    pad = np.pad(out, 1)
    dist = ndi.distance_transform_edt(pad)[1:-1, 1:-1]
    fill = out & (dist > OUTL)
    # sock: paw + distal part of the lower leg
    mid = ((K[0] * 0.45 + A[0] * 0.55), (K[1] * 0.45 + A[1] * 0.55))
    sock = ss_mask(lambda d: (capsule(d, mid, R_A + 1, A, R_A + 1), capsule(d, A, R_A + 1, T, R_T + 1)))
    col = np.zeros((H, W, 3), np.uint8)
    base, sk, shade = (ORANGE, CREAM, CREAM_SH) if leg.near else (FAR, FAR_PAW, FAR_PAW)
    col[:] = base
    if leg.near:
        # two tabby stripes: one on the upper leg, one on the lower leg above the sock
        def stripes(d):
            for (p0, p1, t) in ((hip, K, 0.6), (K, A, 0.2)):
                vx, vy = p1[0] - p0[0], p1[1] - p0[1]
                L = math.hypot(vx, vy); vx, vy = vx / L, vy / L
                nx, ny = -vy, vx
                if nx > 0: nx, ny = -nx, -ny
                cx, cy2 = p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t
                e0 = (cx + nx * 14, cy2 + ny * 14 - 1.5)
                e1 = (cx - nx * 2 + vx * 2.5, cy2 - ny * 2 + vy * 2.5 + 2)
                d.line([P(e0), P(e1)], fill=255, width=int(3.2 * SS))
        st = ss_mask(stripes)
        col[st] = STRIPE
    col[sock] = sk
    # paw shading: darker bottom/back ring inside the outline on cream
    ring = fill & (dist <= OUTL + 1.5) & sock
    col[ring] = shade
    # toe lines: two short ticks near the toe tip
    def toes(d):
        ca, sa = math.cos(g['tilt']), math.sin(g['tilt'])
        for off in (-2.5, 2.0):
            bx, by = T[0] + off * ca - 0.0 * sa, T[1] + off * sa
            d.line([P((bx + sa * 1.0, by - ca * 1.0 + 0.0)), P((bx - sa * 5, by + ca * 5))], fill=255, width=SS)
    tm = ss_mask(toes) & fill & sock
    col[tm] = TOE
    return out, fill, dist, col

def lum_img(a): return lum(a)

LEGS = [
    Leg('BF', (60, 178), False, False, 0.0),
    Leg('FF', (166, 178), False, True, 0.5),
    Leg('BN', (34, 178), True, False, 0.5),
    Leg('FN', (143, 178), True, True, 0.0),
]
BOB = [1, 1, 0, 0, 1, 1, 0, 0]
TAIL = np.zeros((H, W), bool)
TAIL[:100, :48] = BODY[:100, :48, 3] > 0

def paint(cv, mask, colors):
    cv[mask, :3] = colors[mask]; cv[mask, 3] = 255

def shift_down(a, dy):
    if not dy: return a.copy()
    o = np.zeros_like(a); o[dy:] = a[:-dy]; return o

def body_frame(k, dy):
    b = BODY.copy()
    tl = np.zeros_like(b)
    sway = 1.0 + 1.0 * math.sin(2 * math.pi * k / NF)   # 0..2 px to the right: never clips the tip at x=0
    b[TAIL] = 0
    for y in range(100):
        dx = int(round(sway * ((100 - y) / 100.0) ** 1.6))
        xs = np.where(TAIL[y])[0]
        for x in xs:
            tl[y, x + dx] = BODY[y, x]
    m = tl[..., 3] > 0
    b[m] = tl[m]
    return shift_down(b, dy)

def frame(k):
    dy = BOB[k]
    cv = np.zeros((H, W, 4), np.uint8)
    geo = {l.name: leg_geometry(l, k, dy) for l in LEGS}
    rend = {l.name: render_leg(l, geo[l.name]) for l in LEGS}
    def full_paint(name):
        out, fill, dist, col = rend[name]
        c = np.zeros((H, W, 3), np.uint8)
        c[:] = OUT_CORE
        c[out & (dist <= 1)] = OUT_HALO
        c[fill] = col[fill]
        paint(cv, out, c)
    for l in LEGS:
        if not l.near: full_paint(l.name)
    body = body_frame(k, dy)
    bop = body[..., 3] > 0
    m = bop
    cv[m] = body[m]
    band = shift_down(BAND.astype(np.uint8), dy) > 0
    ytop = np.full(W, 10 ** 6)
    for x in range(W):
        ys = np.where(band[:, x])[0]
        if len(ys): ytop[x] = ys.min()
    good = bop & ~band
    idx = ndi.distance_transform_edt(~good, return_indices=True)[1]
    yy = np.arange(H)[:, None] * np.ones((1, W), int)
    for l in LEGS:
        if not l.near: continue
        out, fill, dist, col = rend[l.name]
        # belly outline crossing the leg interior -> body fur
        r = band & fill
        ys, xs = np.where(r)
        cv[ys, xs, :3] = cv[idx[0][ys, xs], idx[1][ys, xs], :3]
        # leg fill outside the body
        f = fill & ~bop
        paint(cv, f, col)
        # outline: full outside the body, tapering out inside it
        ol = out & ~fill
        o_out = ol & ~bop
        c = np.zeros((H, W, 3), np.uint8); c[:] = OUT_CORE; c[dist <= 1] = OUT_HALO
        paint(cv, o_out, c)
    cv[cv[..., 3] > 0, 3] = 255
    # fill enclosed 1-3 px pinholes where two outlines meet
    op = cv[..., 3] > 0
    hl, hn = ndi.label(ndi.binary_fill_holes(op) & ~op)
    for j in range(1, hn + 1):
        hm = hl == j
        if hm.sum() <= 6:
            cv[hm, :3] = OUT_CORE; cv[hm, 3] = 255
    return cv, geo

def lowest(a): return int(np.where(a[..., 3] > 0)[0].max())

if __name__ == '__main__':
    frames, geos = [], []
    for k in range(NF):
        f, g = frame(k)
        frames.append(f); geos.append(g)
        Image.fromarray(f).save(SP + 'walk_%d.png' % k)
    mf = json.load(open(SP + 'manifest.json'))
    mf['walkFrames'] = NF
    json.dump(mf, open(SP + 'manifest.json', 'w'), indent=1)
    bgc = (110, 20, 90, 255)
    sheet = Image.new('RGBA', (NF * W * 2, H * 2), bgc)
    legs4 = Image.new('RGBA', (NF * 252 * 1, 1), bgc)
    gif = []
    tiles = []
    for k, f in enumerate(frames):
        bg = Image.new('RGBA', (W, H), bgc); bg.alpha_composite(Image.fromarray(f))
        sheet.paste(bg.resize((W * 2, H * 2), Image.NEAREST), (k * W * 2, 0))
        gif.append(bg.convert('P'))
        tiles.append(bg.crop((0, 150, W, H)))
    sheet.save(TL + 'walk2_contact.png')
    # legs/belly region of all 8 frames at 4x, 2 columns x 4 rows
    tw, th = W * 4, (H - 150) * 4
    lg = Image.new('RGBA', (tw * 2, th * 4), bgc)
    for k, t in enumerate(tiles):
        lg.paste(t.resize((tw, th), Image.NEAREST), ((k % 2) * tw, (k // 2) * th))
    lg.save(TL + 'walk2_legs.png')
    gif[0].save(TL + 'walk2_preview.gif', save_all=True, append_images=gif[1:], duration=83, loop=0, disposal=2)
    print('lowest rows', [lowest(f) for f in frames])
