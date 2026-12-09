# Pixel Cat: pounce / play / run animation frames.  Run: python tools/anim_play.py [pounce|play|run ...]
# Method: legless body (cut + fresh outline) -> rigid / column-warped body -> limbs redrawn per frame (capsules, outline, socks).
import json, math, sys
import numpy as np
from scipy import ndimage as ndi
from PIL import Image, ImageDraw

import os; D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SP = D + '/assets/sprites/'
AN = SP + 'anim/'
TL = D + '/tools/'

OUT_CORE = (88, 42, 40)
OUT_HALO = (112, 86, 90)
ORANGE = (241, 173, 98)
STRIPE = (219, 134, 66)
FAR = (205, 126, 64)
CREAM = (252, 238, 212)
CREAM_SH = (232, 206, 178)
FAR_PAW = (224, 190, 156)
TAN = (214, 184, 152)
TOE = (150, 105, 85)
PINK = (222, 128, 120)
OUTL = 3
SS = 4
W = H = 0

def setcv(w, h):
    global W, H, GB
    W, H = w, h
    GB = h          # bottom edge of the ground row

def load(name):
    return np.asarray(Image.open(SP + name + '.png').convert('RGBA')).copy()

def lum(a):
    return (a[..., 0].astype(int) * 3 + a[..., 1].astype(int) * 6 + a[..., 2]) // 10

def poly_mask(pts):
    im = Image.new('L', (W, H), 0)
    ImageDraw.Draw(im).polygon([(x, y) for x, y in pts], fill=255)
    return np.asarray(im) > 0

def line_mask(pts, width=1):
    im = Image.new('L', (W, H), 0)
    ImageDraw.Draw(im).line(pts, fill=255, width=width)
    return np.asarray(im) > 0

def edt_in(op):
    return ndi.distance_transform_edt(np.pad(op, 1))[1:-1, 1:-1]

def keep_largest(a):
    op = a[..., 3] > 0
    l, n = ndi.label(op, structure=np.ones((3, 3)))
    sz = ndi.sum(op, l, range(1, n + 1))
    a[l != 1 + int(np.argmax(sz))] = 0
    return a

def make_legless(src, cut, closer, bad_zone=None, bad_lum=128):
    """erase everything on the far side of polyline cut (closed with closer), keep largest part,
    and draw a fresh outline stroke along the cut. returns (body RGBA, band mask)"""
    a = src.copy()
    a[poly_mask(list(cut) + list(closer))] = 0
    keep_largest(a)
    op = a[..., 3] > 0
    near_c = ndi.binary_dilation(line_mask(list(cut)), structure=np.ones((3, 3)), iterations=5)
    dist = edt_in(op)
    band = op & near_c & (dist <= 3)
    if bad_zone is not None:
        zone = poly_mask(bad_zone)
        bad = zone & op & ~band & (lum(a) < bad_lum)
        good = op & ~bad & ~band
        idx = ndi.distance_transform_edt(~good, return_indices=True)[1]
        ys, xs = np.where(bad)
        a[ys, xs, :3] = a[idx[0][ys, xs], idx[1][ys, xs], :3]
    a[band & (dist <= 1), :3] = OUT_HALO
    a[band & (dist > 1), :3] = OUT_CORE
    return a, band

def reoutline(a, keep=None):
    """uniform outline (1 halo + 2 core) on every silhouette edge; use after rotating a body"""
    op = a[..., 3] > 0
    dist = edt_in(op)
    m = op & (dist <= 1); a[m, :3] = OUT_HALO
    m = op & (dist > 1) & (dist <= 3); a[m, :3] = OUT_CORE
    return a

def xform(arr, theta=0.0, pivot=(0, 0), t=(0, 0), size=None):
    """rigid transform of an HxWxC array (channel 3 = alpha), nearest sampling at 4x, majority alpha down to 1x.
    theta degrees clockwise on screen about pivot, then translate by t."""
    H0, W0 = arr.shape[:2]
    Ho, Wo = size or (H0, W0)
    K = SS
    xs = (np.arange(Wo * K) + 0.5) / K
    ys = (np.arange(Ho * K) + 0.5) / K
    X, Y = np.meshgrid(xs, ys)
    th = math.radians(theta); c, s = math.cos(th), math.sin(th)
    dx = X - t[0] - pivot[0]; dy = Y - t[1] - pivot[1]
    sx = dx * c + dy * s + pivot[0]
    sy = -dx * s + dy * c + pivot[1]
    ix = np.floor(sx).astype(int); iy = np.floor(sy).astype(int)
    ok = (ix >= 0) & (ix < W0) & (iy >= 0) & (iy < H0)
    sub = np.zeros((Ho * K, Wo * K, arr.shape[2]), arr.dtype)
    sub[ok] = arr[iy[ok], ix[ok]]
    A = (sub[..., 3] > 0)
    blk = lambda z: z.reshape(Ho, K, Wo, K, *z.shape[2:]).swapaxes(1, 2).reshape(Ho, Wo, K * K, *z.shape[2:])
    Ab = blk(A)
    sb = blk(sub)
    kk = np.arange(K * K); cy, cx = kk // K, kk % K
    d2 = (cy - (K - 1) / 2) ** 2 + (cx - (K - 1) / 2) ** 2
    score = np.where(Ab, 100 - d2, -1)
    best = score.argmax(2)
    out = np.take_along_axis(sb, best[:, :, None, None], 2)[:, :, 0]
    keep = Ab.sum(2) >= K * K / 2
    out[~keep] = 0
    return out

def shift(a, dx, dy):
    o = np.zeros_like(a)
    h, w = a.shape[:2]
    ys0, ys1 = max(0, dy), min(h, h + dy); xs0, xs1 = max(0, dx), min(w, w + dx)
    o[ys0:ys1, xs0:xs1] = a[ys0 - dy:ys1 - dy, xs0 - dx:xs1 - dx]
    return o

def shear_rows(a, region, ybase, amp, power=1.6, span=None):
    """tail sway: rows of region shift horizontally by amp*((ybase-y)/span)^power (0 at ybase)"""
    span = span or ybase
    o = a.copy()
    o[region] = 0
    for y in range(min(ybase, a.shape[0])):
        d = int(round(amp * (max(0, ybase - y) / span) ** power))
        xs = np.where(region[y])[0]
        for x in xs:
            if 0 <= x + d < a.shape[1]:
                o[y, x + d] = a[y, x]
    return o

# ------------------------------------------------------------------ limbs
def ss_mask(draw_fn):
    im = Image.new('L', (W * SS, H * SS), 0)
    draw_fn(ImageDraw.Draw(im))
    return np.asarray(im.resize((W, H), Image.BOX)).astype(float) / 255.0 >= 0.5

def Pp(p):
    return (p[0] * SS, p[1] * SS)

def capsule(d, p0, r0, p1, r1):
    (x0, y0), (x1, y1) = p0, p1
    dx, dy = x1 - x0, y1 - y0
    L = math.hypot(dx, dy) or 1e-6
    nx, ny = -dy / L, dx / L
    d.polygon([Pp((x0 + nx * r0, y0 + ny * r0)), Pp((x1 + nx * r1, y1 + ny * r1)),
               Pp((x1 - nx * r1, y1 - ny * r1)), Pp((x0 - nx * r0, y0 - ny * r0))], fill=255)
    for (x, y), r in ((p0, r0), (p1, r1)):
        d.ellipse([(x - r) * SS, (y - r) * SS, (x + r) * SS, (y + r) * SS], fill=255)

def ik(h, a, l1, l2, sign):
    """2-bone joint; sign=+1 puts the joint on the +x side of the h->a line, -1 on the -x side"""
    dx, dy = a[0] - h[0], a[1] - h[1]
    d = max(min(math.hypot(dx, dy), l1 + l2 - 0.01), abs(l1 - l2) + 0.01)
    ang = math.atan2(dy, dx)
    b = math.acos(max(-1, min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))))
    c1 = (h[0] + l1 * math.cos(ang + b), h[1] + l1 * math.sin(ang + b))
    c2 = (h[0] + l1 * math.cos(ang - b), h[1] + l1 * math.sin(ang - b))
    return c1 if (c1[0] - c2[0]) * sign > 0 else c2

class Limb:
    """hip -> knee -> ankle -> toe.  near limbs are drawn over the body, far limbs behind it."""
    def __init__(s, name, near, sign, l1=22.0, l2=21.0, rad=(14.0, 12.5, 10.5, 9.5), toe=12.0, stripes=True, sockfrac=0.55):
        s.name, s.near, s.sign, s.l1, s.l2, s.rad, s.toe, s.stripes, s.sockfrac = name, near, sign, l1, l2, rad, toe, stripes, sockfrac

def limb_geo(L, hip, ankle, tilt=0.0, knee=None, pad=False):
    K = knee or ik(hip, ankle, L.l1, L.l2, L.sign)
    T = (ankle[0] + L.toe * math.cos(tilt), ankle[1] + L.toe * math.sin(tilt))
    return dict(hip=hip, K=K, A=ankle, T=T, tilt=tilt, pad=pad)

def render_limb(L, g, pad=None):
    hip, K, A, T = g['hip'], g['K'], g['A'], g['T']
    R_H, R_K, R_A, R_T = L.rad
    out = ss_mask(lambda d: (capsule(d, hip, R_H, K, R_K), capsule(d, K, R_K, A, R_A), capsule(d, A, R_A, T, R_T)))
    dist = edt_in(out)
    fill = out & (dist > OUTL)
    mid = (K[0] * (1 - L.sockfrac) + A[0] * L.sockfrac, K[1] * (1 - L.sockfrac) + A[1] * L.sockfrac)
    sock = ss_mask(lambda d: (capsule(d, mid, R_A + 1, A, R_A + 1), capsule(d, A, R_A + 1, T, R_T + 1)))
    col = np.zeros((H, W, 3), np.uint8)
    base, sk, shade = (ORANGE, CREAM, CREAM_SH) if L.near else (FAR, FAR_PAW, FAR_PAW)
    col[:] = base
    if L.near and L.stripes:
        def stripes(d):
            for (p0, p1, t) in ((hip, K, 0.6), (K, A, 0.2)):
                vx, vy = p1[0] - p0[0], p1[1] - p0[1]
                n = math.hypot(vx, vy) or 1e-6; vx, vy = vx / n, vy / n
                nx, ny = -vy, vx
                if nx > 0: nx, ny = -nx, -ny
                cx, cy2 = p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t
                d.line([Pp((cx + nx * 14, cy2 + ny * 14 - 1.5)), Pp((cx - nx * 2 + vx * 2.5, cy2 - ny * 2 + vy * 2.5 + 2))], fill=255, width=int(3.2 * SS))
        col[ss_mask(stripes)] = STRIPE
    if L.near and L.stripes:
        ring = fill & (dist <= OUTL + 2.2)
        low = ring & (~np.roll(out, -2, 0) | ~np.roll(out, -2, 1))
        col[low] = (226, 150, 80)
        hi = ring & ~low & (~np.roll(out, 2, 0) | ~np.roll(out, 2, 1))     # upper/left edge highlight
        col[hi] = (247, 190, 118)
    col[sock] = sk
    col[fill & (dist <= OUTL + 1.5) & sock] = shade
    def toes(d):
        ca, sa = math.cos(g['tilt']), math.sin(g['tilt'])
        for off in (-2.5, 2.0):
            bx, by = T[0] + off * ca, T[1] + off * sa
            d.line([Pp((bx + sa, by - ca)), Pp((bx - sa * 5, by + ca * 5))], fill=255, width=SS)
    if g.get('pad'):      # palm toward the viewer: main pad + three toe beans
        ca, sa = math.cos(g['tilt']), math.sin(g['tilt'])
        c0 = (A[0] + (T[0] - A[0]) * 0.55, A[1] + (T[1] - A[1]) * 0.55)
        def pad(d):
            def bean(c, rx, ry):
                pts = [Pp((c[0] + math.cos(a) * rx * ca - math.sin(a) * ry * -sa, c[1] + math.cos(a) * rx * sa + math.sin(a) * ry * ca)) for a in np.linspace(0, 2 * math.pi, 24)]
                d.polygon(pts, fill=255)
            bean((c0[0] - ca * 1.0, c0[1] - sa * 1.0), 4.4, 5.4)
            for off in (-6.2, 0.0, 6.2):
                bc = (c0[0] + ca * 8.6 - sa * off, c0[1] + sa * 8.6 + ca * off)
                bean((bc[0] + ca * (2.2 if off == 0 else 0), bc[1] + sa * (2.2 if off == 0 else 0)), 2.6, 2.6)
        pm = ss_mask(pad) & fill
        col[pm] = (216, 112, 108)
        col[ndi.binary_erosion(pm, iterations=1) & pm & ss_mask(lambda d: capsule(d, c0, 2, c0, 2))] = (196, 92, 90)
    else:
        col[ss_mask(toes) & fill & sock] = TOE
    return out, fill, dist, col


WARN = []

def pad_mask(A, T, tilt):
    """palm toward the viewer: main pad + three toe beans (mask)"""
    ca, sa = math.cos(tilt), math.sin(tilt)
    c0 = (A[0] + (T[0] - A[0]) * 0.55, A[1] + (T[1] - A[1]) * 0.55)
    def pad(d):
        def bean(c, rx, ry):
            pts = [Pp((c[0] + math.cos(a) * rx * ca + math.sin(a) * ry * sa, c[1] + math.cos(a) * rx * sa - math.sin(a) * ry * ca)) for a in np.linspace(0, 2 * math.pi, 24)]
            d.polygon(pts, fill=255)
        bean((c0[0] - ca, c0[1] - sa), 4.4, 5.4)
        for off in (-6.2, 0.0, 6.2):
            bc = (c0[0] + ca * 8.6 - sa * off, c0[1] + sa * 8.6 + ca * off)
            bean((bc[0] + ca * (2.2 if off == 0 else 0), bc[1] + sa * (2.2 if off == 0 else 0)), 2.6, 2.6)
    return ss_mask(pad), c0

def render_arm(L, g, curl=0.0):
    """tapered, smoothly bent limb: Bezier centre line, shaded underside, upper highlight, stripes, cream paw
    (optionally curled by 'curl' rad toward the ground). returns (out, fill, dist, col) like render_limb"""
    hip, K, A = g['hip'], g['K'], g['A']
    r0, rk, ra, rp = L.rad
    mid = ((hip[0] + A[0]) / 2, (hip[1] + A[1]) / 2)
    K2 = (mid[0] + 0.9 * (K[0] - mid[0]), mid[1] + 0.9 * (K[1] - mid[1]))
    C = (2 * K2[0] - mid[0], 2 * K2[1] - mid[1])
    def bez(t):
        return ((1 - t) ** 2 * hip[0] + 2 * (1 - t) * t * C[0] + t * t * A[0], (1 - t) ** 2 * hip[1] + 2 * (1 - t) * t * C[1] + t * t * A[1])
    rw = ra
    rad = lambda t: r0 + (rw - r0) * t ** 0.8
    ex = max(bez(t)[1] + rad(t) - (H - 0.5) for t in np.linspace(0, 1, 24) if t < 0.95)   # keep the elbow inside the canvas
    if ex > 0:
        C = (C[0], C[1] - 2 * ex)
    ts = np.linspace(0, 1, 56)
    d0 = (math.cos(g['tilt']), math.sin(g['tilt']))
    sgn = 1 if d0[0] > 0 else -1
    tilt2 = g['tilt'] + curl * sgn
    T = (A[0] + L.toe * math.cos(tilt2), A[1] + L.toe * math.sin(tilt2))
    if T[1] + rp > H: T = (T[0], H - rp)       # paw bottom exactly on the last row
    g['T'] = T; g['tilt2'] = tilt2
    for t in (0, 0.5, 1):
        x, y = bez(t)
        if x - rad(t) < 0 or y - rad(t) < 0 or x + rad(t) > W - 1 or y + rad(t) > H - 1: WARN.append((L.name, 'arm', round(x), round(y)))
    if T[0] - rp < 0 or T[0] + rp > W - 1 or T[1] + rp > H - 1: WARN.append((L.name, 'paw', round(T[0]), round(T[1])))
    def body_(d):
        for t in ts:
            x, y = bez(t); r = rad(t)
            d.ellipse([(x - r) * SS, (y - r) * SS, (x + r) * SS, (y + r) * SS], fill=255)
        capsule(d, A, rw, T, rp)
    out = ss_mask(body_)
    dist = edt_in(out)
    fill = out & (dist > OUTL)
    def sock_(d):
        for t in ts[ts >= 0.9]:
            x, y = bez(t); r = rad(t) + 1
            d.ellipse([(x - r) * SS, (y - r) * SS, (x + r) * SS, (y + r) * SS], fill=255)
        capsule(d, A, rw + 1, T, rp + 1)
    sock = ss_mask(sock_)
    near = L.near
    col = np.zeros((H, W, 3), np.uint8)
    col[:] = ORANGE if near else FAR
    ring = fill & (dist <= OUTL + 3.6)
    low = ring & (~np.roll(out, -6, 0) | ~np.roll(out, -5, 1))
    hi = fill & (dist <= OUTL + 1.6) & (~np.roll(out, 5, 0) | ~np.roll(out, 5, 1)) & ~low
    if near:
        col[hi] = (247, 190, 118)
        def stripes(d):
            for t in getattr(L, 'stripe_t', (0.2, 0.45)):
                c = bez(t); c2 = bez(min(1, t + 0.02))
                vx, vy = c2[0] - c[0], c2[1] - c[1]; n = math.hypot(vx, vy) or 1e-6; vx, vy = vx / n, vy / n
                nx, ny = -vy, vx
                if ny > 0: nx, ny = -nx, -ny      # normal towards the upper side
                r = rad(t)
                d.line([Pp((c[0] + nx * (r + 1.5), c[1] + ny * (r + 1.5))), Pp((c[0] - nx * r * 0.2 + vx * 2.2, c[1] - ny * r * 0.2 + vy * 2.2))], fill=255, width=int(2.6 * SS))
        col[ss_mask(stripes) & fill] = STRIPE
        col[low] = (212, 130, 64)
    else:
        col[low] = (186, 108, 54)
    col[sock & fill] = CREAM if near else FAR_PAW
    col[sock & low] = CREAM_SH if near else (200, 168, 138)
    if g.get('pad'):
        pm, c0 = pad_mask(A, T, tilt2)
        pm &= fill
        col[pm] = (216, 112, 108)
        col[ss_mask(lambda d: capsule(d, c0, 2, c0, 2)) & pm] = (196, 92, 90)
    else:
        ca, sa = math.cos(tilt2), math.sin(tilt2)
        def toes(d):
            tip = (T[0] + ca * (rp - 4.5), T[1] + sa * (rp - 4.5))
            for off in (-3.4, 3.4):
                b = (tip[0] - sa * off, tip[1] + ca * off)
                d.line([Pp(b), Pp((b[0] - ca * 5.5, b[1] - sa * 5.5))], fill=255, width=SS)
        col[ss_mask(toes) & fill & sock] = TOE
    return out, fill, dist, col

def paint(cv, mask, colors):
    cv[mask, :3] = colors[mask]; cv[mask, 3] = 255

def draw_far(cv, rend):
    out, fill, dist, col = rend
    c = np.zeros((H, W, 3), np.uint8); c[:] = OUT_CORE
    c[out & (dist <= 1)] = OUT_HALO
    c[fill] = col[fill]
    paint(cv, out, c)

def compose(body, band, far, near, keep_band=False):
    """far limbs behind the body, near limbs over it (belly stroke removed inside near-limb fill)"""
    cv = np.zeros((H, W, 4), np.uint8)
    for r in far: draw_far(cv, r)
    bop = body[..., 3] > 0
    cv[bop] = body[bop]
    good = bop & ~band
    idx = ndi.distance_transform_edt(~good, return_indices=True)[1]
    for out, fill, dist, col in near:
        ys, xs = np.where(band & out & (not keep_band))
        cv[ys, xs, :3] = cv[idx[0][ys, xs], idx[1][ys, xs], :3]
        paint(cv, fill & ~bop, col)
        o_out = out & ~fill & ~bop
        c = np.zeros((H, W, 3), np.uint8); c[:] = OUT_CORE; c[dist <= 1] = OUT_HALO
        paint(cv, o_out, c)
    cv[cv[..., 3] > 0, 3] = 255
    op = cv[..., 3] > 0
    hl, hn = ndi.label(ndi.binary_fill_holes(op) & ~op)
    for j in range(1, hn + 1):
        hm = hl == j
        if hm.sum() <= 6:
            cv[hm, :3] = OUT_CORE; cv[hm, 3] = 255
    return cv

def despeckle(a, xmax, maxsize=6):
    """remove isolated tiny dark clumps (left-over outline bits) left of column xmax"""
    op = a[..., 3] > 0
    dk = op & (lum(a) < 80)
    dk[:, xmax:] = False
    l, n = ndi.label(dk, structure=np.ones((3, 3)))
    if not n: return a
    sz = ndi.sum(dk, l, range(1, n + 1))
    rm = np.isin(l, [i + 1 for i in range(n) if sz[i] <= maxsize])
    good = op & ~rm & ~dk
    idx = ndi.distance_transform_edt(~good, return_indices=True)[1]
    ys, xs = np.where(rm)
    a[ys, xs, :3] = a[idx[0][ys, xs], idx[1][ys, xs], :3]
    return a

def lowest(a):
    return int(np.where(a[..., 3] > 0)[0].max())

# ------------------------------------------------------------------ output
BG = (110, 20, 90, 255)

def save_frames(pose, frames):
    for i, f in enumerate(frames):
        Image.fromarray(f).save(AN + '%s_%d.png' % (pose, i))

def sheet(pose, frames, fps, crop=None):
    h, w = frames[0].shape[:2]
    n = len(frames)
    cols = min(n, 4)
    rows = (n + cols - 1) // cols
    sh = Image.new('RGBA', (cols * w * 2, rows * h * 2), BG)
    gif = []
    for k, f in enumerate(frames):
        bg = Image.new('RGBA', (w, h), BG); bg.alpha_composite(Image.fromarray(f))
        sh.paste(bg.resize((w * 2, h * 2), Image.NEAREST), ((k % cols) * w * 2, (k // cols) * h * 2))
        gif.append(bg.convert('P'))
    sh.save(TL + 'anim_play_%s_contact.png' % pose)
    gif[0].save(TL + 'anim_play_%s.gif' % pose, save_all=True, append_images=gif[1:], duration=int(1000 / fps), loop=0, disposal=2)

def zoom(pose, frames, box, name, sc=4):
    """4x crop of the same box from every frame, stacked in a grid (QA)"""
    x0, y0, x1, y1 = box
    n = len(frames); cols = 3; rows = (n + cols - 1) // cols
    tw, th = (x1 - x0) * sc, (y1 - y0) * sc
    sh = Image.new('RGBA', (cols * tw, rows * th), BG)
    for k, f in enumerate(frames):
        bg = Image.new('RGBA', (f.shape[1], f.shape[0]), BG); bg.alpha_composite(Image.fromarray(f))
        sh.paste(bg.crop(box).resize((tw, th), Image.NEAREST), ((k % cols) * tw, (k // cols) * th))
    sh.save(TL + 'anim_play_%s_zoom_%s.png' % (pose, name))

META = {}
def write_json():
    p = AN + 'play.json'
    try: cur = json.load(open(p))
    except Exception: cur = {}
    cur.update(META)
    json.dump(cur, open(p, 'w'), indent=1)

# ================================================================== POUNCE
HIPS = {'HN': (60, 138), 'HF': (88, 142), 'FN': (193, 126), 'FF': (203, 118)}
LIMBS = {
    'HN': Limb('HN', True, -1, 24, 23),
    'HF': Limb('HF', False, -1, 24, 23),
    'FN': Limb('FN', True, -1, 26, 26, rad=(12.5, 11.5, 9.5, 10.0), toe=5.0),
    'FF': Limb('FF', False, -1, 26, 26, rad=(12.5, 11.5, 9.5, 10.0), toe=5.0),
}
LIMBS['FN'].stripe_t = (0.55, 0.74)
SX0, SX1 = 70, 165      # vertical-shear ramp along the trunk (rear = 0, head = full); head and tail stay rigid

def sdy(x, delta):
    u = min(1.0, max(0.0, (x - SX0) / (SX1 - SX0)))
    return int(round(delta * u * u * (3 - 2 * u)))

def vshear(arr, delta, tx=0, ty=0):
    """column-wise vertical shear + integer translation (seamless: whole columns move)"""
    a = shift(arr, tx, 0)
    o = np.zeros_like(arr)
    for x in range(arr.shape[1]):
        d = sdy(x - tx, delta) + ty
        col = a[:, x]
        if d >= 0: o[d:, x] = col[:arr.shape[0] - d]
        else: o[:d, x] = col[-d:]
    return o

def wp(p, delta, t):
    return (p[0] + t[0], p[1] + sdy(p[0], delta) + t[1])

def gy(tilt):
    return GB - max(10.5, 12 * math.sin(tilt) + 9.5)

# leg target helpers: each returns f(hip) -> (ankle, tilt, knee)
def gr(dx, tilt=0.0, knee=None, lift=0.0):
    return lambda h: ((h[0] + dx, gy(tilt) - lift), tilt, knee)
def rel(dx, dy, tilt=0.0, knee=None):
    return lambda h: ((h[0] + dx, h[1] + dy), tilt, knee)

TAILP = [(0, 0), (76, 0), (76, 68), (66, 74), (56, 80), (48, 90), (44, 97), (0, 97)]

def pounce_base():
    setcv(268, 197)
    src = load('pounce')
    CUT = [(44, 146), (47, 155), (54, 162), (64, 166), (78, 166), (92, 160), (100, 153), (108, 150), (140, 149), (150, 146),
           (165, 145), (180, 143), (190, 142), (198, 133), (206, 124), (212, 116), (214, 106), (214, 93)]
    src[144:146, 38:46, 3] = 0          # stray halo stub left of the haunch
    body, band = make_legless(src, CUT, [(270, 93), (270, 200), (0, 200), (0, 146)],
                              bad_zone=[(68, 138), (118, 138), (118, 170), (68, 170)])
    return src, body, band

def fit(body, delta, hx, bottom):
    """translation so the hind hip sits at x=hx and the lowest trunk pixel on row 'bottom'"""
    o = vshear(body, delta)
    low = np.where(o[..., 3] > 0)[0].max()
    right = np.where(o[..., 3] > 0)[1].max()
    return (min(hx - HIPS['HN'][0], 263 - right), bottom - low)  # x is clamped later by the tail slack

def pounce_frame(body, band, delta, t, legs, tail=0):
    arr = np.dstack([body, band.astype(np.uint8)])
    if tail:
        reg = poly_mask(TAILP) & (arr[..., 3] > 0)
        arr = shear_rows(arr, reg, 97, tail, 1.6, 97)
    t = (int(min(0, max(t[0], -int(0.85 * max(tail, 0))))), int(t[1]))   # base art touches both side edges: no room to move
    o = vshear(arr, delta, t[0], t[1])
    b, bd = o[..., :4].copy(), o[..., 4] > 0
    hx = SX1 + t[0]
    if delta:   # uniform outline on the sheared trunk/tail; the head (rigid) keeps its original pixels
        keep = b.copy()
        reoutline(b)
        b[:, hx:] = keep[:, hx:]
    far, near = [], []
    for k, f in legs.items():
        L = LIMBS[k]
        hip = wp(HIPS[k], delta, t)
        ank, tilt, knee = f(hip)
        g = limb_geo(L, hip, ank, tilt, knee)
        r = render_arm(L, g, 0.55 if delta < 0 else 0.25) if k[0] == 'F' else render_limb(L, g)
        (near if L.near else far).append(r)
    cv = compose(b, bd, far, near)
    return despeckle(cv, hx)

def pounce_specs(body):
    F = lambda d, hx, bot: fit(body, d, hx, bot)
    return [
        # (shear delta, translation, tail shear, legs)
        (30, F(30, 62, 190), 0, {'HF': gr(-2), 'HN': gr(-4), 'FF': gr(40), 'FN': gr(26)}),                       # 0 crouch
        (36, F(36, 62, 190), 5, {'HF': gr(-6), 'HN': gr(-8), 'FF': gr(40), 'FN': gr(26)}),                       # 1 wiggle: rear up, tail right
        (24, F(24, 62, 190), -5, {'HF': gr(0), 'HN': gr(0), 'FF': gr(40), 'FN': gr(26)}),                        # 2 wiggle: rear down, tail left
        (20, F(20, 54, 194), 0, {'HF': gr(6), 'HN': gr(2), 'FF': gr(30), 'FN': gr(16)}),                         # 3 coil
        (-4, (0, 6), 4, {'HF': gr(-2, 1.3), 'HN': gr(-10, 1.3), 'FF': rel(48, -22, -0.45), 'FN': rel(46, -2, -0.2)}),  # 4 launch
        None,                                                                                                      # 5 mid-air = base pounce.png
        (18, (-4, 6), 6, {'HF': gr(8, 1.2), 'HN': gr(-8, 1.2), 'FF': rel(24, 28, 0.9), 'FN': rel(30, 22, 0.9)}),  # 6 descent
        (34, (-12, 6), 3, {'HF': rel(-8, 30, 1.0), 'HN': rel(-14, 28, 1.0), 'FF': gr(34), 'FN': gr(20)}),         # 7 land
    ]

def build_pounce():
    src, body, band = pounce_base()
    fr, offs = [], []
    for sp in pounce_specs(body):
        if sp is None:
            fr.append(src.copy()); offs.append([0, 0]); continue
        d, t, tail, legs = sp
        f = pounce_frame(body, band, d, t, legs, tail)
        ys, xs = np.where(f[..., 3] > 0)
        print('pounce d', d, 't', tuple(int(v) for v in t), 'bbox x', xs.min(), xs.max(), 'y', ys.min(), ys.max(), 'lowest', ys.max())
        tx = int(min(0, max(t[0], -int(0.85 * max(tail, 0))))); fr.append(f); offs.append([tx, int(d + t[1])])
    save_frames('pounce', fr)
    sheet('pounce', fr, 10)
    zoom('pounce', fr, (0, 90, 140, 197), 'rear')
    zoom('pounce', fr, (150, 90, 268, 197), 'front')
    META['pounce'] = dict(frames=len(fr), fps=10, loop=False, eyeRect=[182, 44, 62, 24], headMoves=True,
                          headOffsets=offs, events=dict(wiggleStart=1, wiggleEnd=2, coil=3, leap=4, air=5, land=7))
    return fr


# ================================================================== PLAY
def play_base():
    setcv(197, 237)
    src = load('play')
    CUT = [(46, 98), (49, 104), (50, 112), (50, 125), (50, 140), (51, 150), (53, 158)]
    body, band = make_legless(src, CUT, [(0, 158), (0, 84), (36, 84)])
    return src, body, band

ARM = Limb('arm', True, -1, 22, 20, rad=(13.0, 12.0, 10.5, 11.5), toe=6.5, stripes=True, sockfrac=0.9)

def play_frame(body, band, hip, paw, tail, pad=True, curl=0.0, tilt=None, elbow=None):
    """paw = wrist target (canvas coords); tilt None -> paw points along the forearm"""
    b = body.copy()
    reg = (ndi.label(b[..., 3] > 0)[0] * 0)  # placeholder
    arr = np.dstack([b, band.astype(np.uint8)])
    if tail:
        op = arr[..., 3] > 0
        t0 = op.copy(); t0[192:] = False
        l, n = ndi.label(t0, structure=np.ones((3, 3)))
        reg = l == l[150, 185]
        arr = shear_rows(arr, reg, 192, tail, 1.5, 192 - 103)
    b, bd = arr[..., :4].copy(), arr[..., 4] > 0
    K = ik(hip, paw, ARM.l1, ARM.l2, ARM.sign)
    if tilt is None:
        tilt = math.atan2(paw[1] - K[1], paw[0] - K[0])
    g = limb_geo(ARM, hip, paw, tilt, elbow, pad)
    rl = render_arm(ARM, g, curl)
    wh = np.zeros((H, W), bool); wh[55:82, :40] = True
    b[wh & rl[0]] = 0           # whiskers under the raised paw are hidden
    cv = compose(b, bd, [], [rl], keep_band=True)
    return cv, g

PLAY_KEYS = [  # shoulder, arm angle (deg, screen), reach, tail sway, pad visible, paw curl (rad, toward the ground)
    ((43, 124), -140, 36, 0, True, 0.0),      # 0 ready
    ((44, 117), -125, 37, -1, True, 0.0),     # 1 windup (shoulder lifts, paw high)
    ((43, 127), 135, 33, -3, False, 0.45),    # 2 strike (arm foreshortens toward the viewer)
    ((44, 130), 125, 38, -4, False, 0.6),     # 3 contact
    ((43, 128), 140, 33, -3, False, 0.4),     # 4 recoil
    ((43, 125), -145, 32, -1, True, 0.0),     # 5 return
]

def build_play():
    src, body, band = play_base()
    fr, contact = [], None
    for hip, phi, reach, tail, pad, curl in PLAY_KEYS:
        paw = (hip[0] + reach * math.cos(math.radians(phi)), hip[1] + reach * math.sin(math.radians(phi)))
        f, g = play_frame(body, band, hip, paw, tail, pad, curl)
        fr.append(f)
        if len(fr) == 4: contact = [int(round(g['T'][0])), int(round(g['T'][1]))]
        print('play', paw, 'K', tuple(round(v) for v in g['K']), 'T', tuple(round(v) for v in g['T']), 'lowest', lowest(f))
    save_frames('play', fr)
    sheet('play', fr, 12)
    zoom('play', fr, (0, 60, 100, 180), 'arm')
    META['play'] = dict(frames=len(fr), fps=12, loop=True, eyeRect=[41, 40, 65, 29], headMoves=False,
                        contactPoint=contact, events=dict(windup=1, strike=2, contact=3, recoil=4))
    return fr


# ================================================================== RUN
RUN_HIPS = {'BN': (34, 178), 'BF': (60, 178), 'FN': (143, 178), 'FF': (166, 178)}
RUN_LIMBS = {'BN': Limb('BN', True, -1), 'BF': Limb('BF', False, -1), 'FN': Limb('FN', True, 1), 'FF': Limb('FF', False, 1)}
RXA, RXH = 60, 165      # torso squeeze zone; the head (x >= RXH) never changes

def colmap(n):
    """output column -> source column (-1 = empty): rear moves right by n, n columns dropped evenly in the torso"""
    m = np.full(251, -1)
    for x in range(251):
        if x < n: continue
        if x < RXA + n: m[x] = x - n
        elif x < RXH: m[x] = RXA + int((x - (RXA + n)) * (RXH - RXA) / (RXH - RXA - n)) if n else x
        else: m[x] = x
    return m

def sx_pt(x, n):
    if x < RXA: return x + n
    if x < RXH: return RXA + n + (x - RXA) * (RXH - RXA - n) / (RXH - RXA)
    return x

def colwarp(arr, n):
    m = colmap(n)
    o = np.zeros_like(arr)
    for x in range(arr.shape[1]):
        if m[x] >= 0: o[:, x] = arr[:, m[x]]
    return o

def run_base():
    setcv(251, 228)
    sys.path.insert(0, TL)
    import walk2
    body = walk2.BODY.copy()
    # muddy pixels left under the old front leg: repaint as fur / cream shade
    z = np.zeros((228, 251), bool); z[164:180, 148:172] = True
    c = body[..., :3].astype(int)
    mud = z & (body[..., 3] > 0) & (np.abs(c - ORANGE).sum(2) > 40) & (np.abs(c - CREAM).sum(2) > 40) & (lum(body) > 100)
    xs = np.indices(mud.shape)[1]
    body[mud & (xs < 163), :3] = ORANGE
    body[mud & (xs >= 163), :3] = CREAM_SH
    z2 = np.zeros((228, 251), bool); z2[165:181, 165:184] = True       # grey-brown speck at the shoulder
    sp = z2 & (body[..., 3] > 0) & (lum(body) > 100) & (lum(body) < 150)
    body[sp, :3] = (221, 185, 153)
    tail = np.zeros((228, 251), bool); tail[:100, :48] = body[:100, :48, 3] > 0
    return body, walk2.BAND.copy(), tail

def rdy(x, delta, arch):
    u = min(1.0, max(0.0, (x - RXA) / (RXH - RXA)))
    return sdy(x, delta) - int(round(arch * math.sin(math.pi * u)))

def run_frame(body, band, tailm, n, delta, ty, arch, amp, legs):
    arr = np.dstack([body, band.astype(np.uint8), tailm.astype(np.uint8)])
    arr = colwarp(arr, n)
    if amp:
        reg = arr[..., 5] > 0
        amp = max(amp, -int(0.85 * n) - 1)       # tail tip must stay inside the canvas
        arr = shear_rows(arr, reg, 100, amp, 1.6, 100)
    o = np.zeros_like(arr)
    for x in range(arr.shape[1]):          # per-column vertical offset: head/tail rigid, spine arched
        d = rdy(x, delta, arch) + ty
        if d >= 0: o[d:, x] = arr[:arr.shape[0] - d, x]
        else: o[:d, x] = arr[-d:, x]
    b, bd = o[..., :4].copy(), o[..., 4] > 0
    keep = b.copy(); reoutline(b); b[:, RXH:] = keep[:, RXH:]
    far, near = [], []
    for k, f in legs.items():
        L = RUN_LIMBS[k]
        hx, hy = RUN_HIPS[k]
        x2 = sx_pt(hx, n)
        hip = (x2, hy + rdy(int(round(x2)), delta, arch) + ty)
        ank, tilt, knee = f(hip)
        (near if L.near else far).append(render_limb(L, limb_geo(L, hip, ank, tilt, knee)))
    return despeckle(compose(b, bd, far, near), RXH)

RUN_SPECS = [  # n squeeze, delta (head vs rear), ty, arch, tail, legs
    (0, 14, 9, 0, 1,  {'BF': gr(-6, 0.5, lift=12), 'BN': lambda h: ((h[0] - 10, gy(0.5) - 6), 0.5, (h[0] - 12, h[1] + 15)), 'FF': gr(36, lift=3), 'FN': gr(26)}),            # 0 reach: fronts land
    (5, 6, 5, 3, -3, {'BF': gr(2, 0.3, lift=20), 'BN': gr(-4, 0.3, lift=16), 'FF': gr(12), 'FN': gr(5)}),                      # 1 fronts carry, backs swing forward
    (16, -12, 3, 10, -6, {'BF': gr(16), 'BN': gr(9), 'FF': gr(2, lift=14), 'FN': gr(-6, lift=10)}),                              # 2 gather: spine arched, backs land
    (10, -4, 4, 6, -4, {'BF': gr(8), 'BN': gr(1), 'FF': gr(28, -0.2, lift=20), 'FN': gr(19, -0.2, lift=16)}),                   # 3 push
    (3, 8, 8, 0, -1, {'BF': gr(-12, 0.8), 'BN': gr(-20, 0.8), 'FF': gr(36, lift=16), 'FN': gr(28, lift=12)}),                  # 4 push-off, stretch
    (0, 12, 9, 0, 1,  {'BF': gr(-4, 0.9, lift=3), 'BN': lambda h: ((h[0] - 10, gy(0.9)), 0.9, (h[0] - 12, h[1] + 17)), 'FF': gr(38, lift=8), 'FN': gr(30, lift=6)}),            # 5 flight reach
]

def build_run():
    body, band, tailm = run_base()
    fr = []
    for sp in RUN_SPECS:
        f = run_frame(body, band, tailm, *sp)
        ys, xs = np.where(f[..., 3] > 0)
        print('run', sp[:4], 'bbox x', xs.min(), xs.max(), 'y', ys.min(), ys.max())
        fr.append(f)
    save_frames('run', fr)
    sheet('run', fr, 14)
    zoom('run', fr, (0, 140, 125, 228), 'rear')
    zoom('run', fr, (120, 140, 251, 228), 'front')
    META['run'] = dict(frames=len(fr), fps=14, loop=True, eyeRect=[174, 84, 59, 22], headMoves=True,
                       headOffsets=[[0, int(sp[1] + sp[2])] for sp in RUN_SPECS],
                       events=dict(frontLand=0, gather=2, pushOff=4, flight=5))
    return fr

if __name__ == '__main__':
    which = sys.argv[1:] or ['pounce', 'play', 'run']
    for w in which:
        globals()['build_' + w]()
    print('clip warnings:', WARN)
    write_json()
