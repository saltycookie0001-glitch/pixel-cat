# Cuts the dragon's wings out of the cut-out rig body (assets/sprites/dragon/rig/body.png) for the flying rig (src/flyrig.js).
# Input: rig/body.png (body with small folded wings on its back; read only, never rewritten: the walking rig keeps using it) + rig/rig.json.
# Output (rig/): wing.png (near wing: arm, bones, starry membrane), wingF.png (far wing: same art, darker), bodyNW.png (the body without wings, same canvas as body.png),
# wings.json (attach = shoulder joint in body.png pixels, pivot = joint in the wing image, S = scale of the wings against the body art).
# Method: the wings are palette-snapped art on a mid-dark body, so colour alone cannot split the dark arm from the back: a hand-measured polygon (WING, in body.png pixels,
# re-measure if body.png is redrawn) holds wing + arm + membrane; BACK is the body's back line under it. Wing = polygon pixels (outline removed, holes filled, scaled by S, a fresh 1 px dark
# outline from dragon_outline.py). Body = everything outside the polygon, plus the area between BACK and the polygon bottom filled with the body colour, plus a fresh outline along the new back.
# Deterministic (no randomness). Arg: optional PNG path for the contact sheet (flap angles -60..+40 over the body, wings behind it).
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from dragon_outline import outline, DARK
HERE = os.path.dirname(os.path.abspath(__file__))
RIG = os.path.join(HERE, '..', 'assets', 'sprites', 'dragon', 'rig')
S = 1.6                      # wing scale against the body art (a baby dragon with show-off wings)
SHOULDER = (76, 66)          # where the arm meets the back (body.png px)
PEACH = [DARK]             # the shared dark outline of tools/dragon_outline.py (was a 2 px peach one)
BODYC = (72, 53, 81)
# polygon of everything that is wing (arm, bones, membrane, the dorsal spike under it) plus a few rows below the back line (hidden behind the body when drawn)
WING = [(0, 0), (97, 0), (97, 44), (90, 46), (90, 57), (94, 62), (93, 71), (86, 78), (76, 80), (66, 77), (56, 72), (46, 68), (38, 65), (30, 63), (22, 62), (19, 58), (17, 54), (0, 54)]
# the body's back line once the wings are gone (rows below it are body)
BACK = [(15, 58), (22, 58), (32, 58), (40, 60), (46, 63), (56, 66), (66, 70), (76, 72), (86, 70), (93, 64), (97, 60)]

def poly(shape, pts):
    im = Image.new('L', (shape[1], shape[0]), 0); ImageDraw.Draw(im).polygon(pts, fill=255); return np.asarray(im) > 0
def below_back(shape):
    ys, xs = np.mgrid[0:shape[0], 0:shape[1]]
    bx = np.array([p[0] for p in BACK]); by = np.array([p[1] for p in BACK])
    return ys >= np.interp(xs, bx, by) - 0.01
def ring(core, n, orig_outline=None):
    """outline pixels: up to n px around core (8-neighbour); orig_outline = (mask, rgba) keeps the original colours where they exist."""
    out = np.zeros(core.shape + (4,), np.uint8); d = ndi.distance_transform_cdt(~core, metric='chessboard'); m = (~core) & (d <= n)
    for k in range(n): out[m & (d == k + 1), :3] = PEACH[min(k, len(PEACH) - 1)]
    out[m, 3] = 255
    if orig_outline is not None:
        om, oa = orig_outline; k = m & om; out[k] = oa[k]
    return out
def over(base, top): # alpha-composite two RGBA uint8 arrays (top has alpha 0 or 255)
    r = base.copy(); k = top[..., 3] > 0; r[k] = top[k]; return r

def build():
    a = np.asarray(Image.open(os.path.join(RIG, 'body.png')).convert('RGBA')).copy(); H, W = a.shape[:2]
    op = a[..., 3] > 0; mx = a[..., :3].max(2).astype(int); mn = a[..., :3].min(2).astype(int)
    rim = op & ~ndi.binary_erosion(np.pad(op, 1), structure=np.ones((3, 3)))[1:-1, 1:-1]   # body.png carries the shared 1 px dark outline
    outl = rim | (op & ((mx - mn) <= 24) & (mx >= 95))   # the dark rim, plus any peach line left inside the silhouette
    core = op & ~outl; inW = poly((H, W), WING); belowB = below_back((H, W))
    # ---- body without wings
    bc = core & ~inW
    fill = inW & belowB                                    # the strip between the back line and the polygon bottom: plain body colour
    body = np.zeros((H, W, 4), np.uint8); body[bc] = a[bc]
    body[fill & ~bc, :3] = BODYC; body[fill & ~bc, 3] = 255
    solid = body[..., 3] > 0
    keep = (outl & ~inW)                                   # original outline outside the cut stays as it was
    rg = ring(solid, 1, (keep, a))
    body = over(rg, body)
    # ---- wings: polygon pixels, outline removed, holes filled, scaled, fresh outline
    wc = core & inW
    ys, xs = np.where(inW & (core | outl)); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    wm = ndi.binary_fill_holes(ndi.binary_closing(wc, structure=np.ones((3, 3)), iterations=2))
    idx = ndi.distance_transform_edt(~wc, return_distances=False, return_indices=True)
    wimg = np.zeros((H, W, 4), np.uint8); wimg[..., :3] = a[idx[0], idx[1], :3]; wimg[wm, 3] = 255; wimg[~wm, :3] = 0
    wimg = wimg[y0:y1, x0:x1]
    nw, nh = round(wimg.shape[1] * S), round(wimg.shape[0] * S)
    sc = np.asarray(Image.fromarray(wimg, 'RGBA').resize((nw, nh), Image.BICUBIC)).copy(); sc[..., 3] = np.where(sc[..., 3] >= 128, 255, 0)
    sc[sc[..., 3] == 0, :3] = 0
    P = 3; sc = np.pad(sc, ((P, P), (P, P), (0, 0)))      # room for the outline
    full = outline(over(ring(sc[..., 3] > 0, 1), sc))
    piv = ((SHOULDER[0] - x0) * S + P, (SHOULDER[1] - y0) * S + P)
    far = full.copy(); k = far[..., 3] > 0; far[k, :3] = (far[k, :3].astype(float) * 0.66 + np.array([8, 0, 20])).clip(0, 255).astype(np.uint8)
    Image.fromarray(full, 'RGBA').save(os.path.join(RIG, 'wing.png')); Image.fromarray(far, 'RGBA').save(os.path.join(RIG, 'wingF.png'))
    body = outline(body)
    Image.fromarray(body, 'RGBA').save(os.path.join(RIG, 'bodyNW.png'))
    meta = {'S': S, 'attach': list(SHOULDER), 'wing': {'w': full.shape[1], 'h': full.shape[0], 'pivot': [round(piv[0], 2), round(piv[1], 2)]},
            'wingF': {'w': far.shape[1], 'h': far.shape[0], 'pivot': [round(piv[0], 2), round(piv[1], 2)]}, 'bodyNW': {'w': W, 'h': H}}
    json.dump(meta, open(os.path.join(RIG, 'wings.json'), 'w'), indent=1, sort_keys=True)
    return meta

def rot_about(img, pivot, deg, size):
    """img (RGBA array) rotated clockwise by deg about pivot, onto a transparent canvas size (w,h) with the pivot kept at 'pivot'"""
    im = Image.fromarray(img, 'RGBA'); P = 200
    pad = Image.new('RGBA', (im.width + 2 * P, im.height + 2 * P)); pad.paste(im, (P, P))
    r = pad.rotate(-deg, center=(pivot[0] + P, pivot[1] + P), resample=Image.NEAREST)
    return r, P
def contact(path):
    meta = json.load(open(os.path.join(RIG, 'wings.json'))); rig = json.load(open(os.path.join(RIG, 'rig.json')))
    ld = lambda n: Image.open(os.path.join(RIG, n + '.png')).convert('RGBA')
    wing, wingF, body = ld('wing'), ld('wingF'), ld('bodyNW'); parts = {n: ld(n) for n in ['head', 'tail', 'flegN', 'flegF', 'hlegN', 'hlegF']}
    angs = [-60, -40, -20, 0, 20, 40]; CW, CH = 340, 330; sheet = Image.new('RGBA', (CW * len(angs), CH), (110, 150, 120, 255))
    for i, ang in enumerate(angs):
        cv = Image.new('RGBA', (CW, CH), (0, 0, 0, 0)); ox, oy = 60, 120                    # body top-left on the cell
        def put(im, x, y): cv.alpha_composite(im, (int(round(x)), int(round(y)))) if x >= 0 and y >= 0 else cv.alpha_composite(im.crop((max(0, -int(round(x))), max(0, -int(round(y))), im.width, im.height)), (max(0, int(round(x))), max(0, int(round(y)))))
        ax, ay = meta['attach']
        for im, dx, dy, ph in ((wingF, -10, -3, 0.5), (wing, 0, 0, 0)):
            m = meta['wing']; r, P = rot_about(np.asarray(im), m['pivot'], ang + (0 if ph == 0 else -12), None)
            put(r, ox + ax + dx - m['pivot'][0] - P, oy + ay + dy - m['pivot'][1] - P)
        for n in ['hlegF', 'flegF']:
            p = rig[n]; put(parts[n], ox + p['attach'][0] - p['pivot'][0], oy + p['attach'][1] - p['pivot'][1])
        t = rig['tail']; r, P = rot_about(np.asarray(parts['tail']), t['pivot'], rig['tailRest'], None); put(r, ox + t['attach'][0] - t['pivot'][0] - P, oy + t['attach'][1] - t['pivot'][1] - P)
        put(body, ox, oy)
        for n in ['hlegN', 'flegN', 'head']:
            p = rig[n]; put(parts[n], ox + p['attach'][0] - p['pivot'][0], oy + p['attach'][1] - p['pivot'][1])
        sheet.alpha_composite(cv, (i * CW, 0))
    d = ImageDraw.Draw(sheet)
    for i, ang in enumerate(angs): d.text((i * CW + 6, 6), str(ang) + ' deg', fill=(255, 255, 255, 255))
    sheet.save(path)

if __name__ == '__main__':
    print(json.dumps(build()))
    if len(sys.argv) > 1: contact(sys.argv[1])
