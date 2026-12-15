# Head anchors for the Santa hat (src/hat.js). For every pose frame: the top of the head (x, y in sprite px, art as drawn) and which way the head faces.
# SEEDS: pose -> head-centre x as a fraction of the sprite width (read by eye from the contact sheets), or [fx, y0].
# The y comes from the topmost opaque pixel near that x, so the anchor follows the head through every frame. Writes <pet>/hat.json. Usage: python tools/make_hat_anchors.py
import glob, json, os, re
import numpy as np
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'sprites')
LEFT = {'sleep', 'stretch', 'scared'}  # poses whose head faces left in the art
SINK = {'cat': 10, 'panda': 7, 'dragon': 12}  # sprite px the hat sits below the top of the head (ears and horns poke up past the trim)
HAT = {'cat': {'img': 'hat-santa-small.png', 'ax': 17, 'ay': 11}, 'panda': {'img': 'hat-santa-small.png', 'ax': 17, 'ay': 11}}  # a smaller hat (make_hat.py) where the full one is too wide; the rest use hat-santa.png
HIDE = {'cat': {'eat': [4, 5, 6, 7], 'turn': [2], 'backwalk': [0, 1, 2, 3]}, 'panda': {'eat': [2, 3, 4, 5, 6, 7], 'backwalk': [0, 1, 2, 3]}, 'dragon': {'eat': [4, 5, 6, 7], 'turn': [2], 'backwalk': [0, 1, 2, 3]}}  # pose -> frame indexes where the head cannot be followed (it turns or moves far): no hat on those frames
KSINK = {'cat': {'stretch': 14, 'climb': 6, 'climbreach': 6, 'climbledge': 14, 'jumpdown': 16}, 'panda': {'climb': -6, 'climbreach': -6}, 'dragon': {'scared': 16, 'climb': -16, 'climbledge': 38, 'climbreach': -16}}  # per-pose sink overrides (tilted heads where the top of the head is not where the hat sits)
ROT = {'cat': {'climb': 45, 'climbreach': 60}, 'panda': {'climb': [30, 30, 45, 30], 'climbreach': 30}, 'dragon': {'climb': 60, 'climbreach': 60, 'climbledge': 30}}  # head tilt in degrees (make_hat_rot.py angles 30 / 45 / 60 / 90), read by eye from the climb frames: the top of the head leans back as the face turns up the wall
ALT = {'dragon': {'img': 'hat-santa-small.png', 'ax': 17, 'ay': 11, 'poses': ['climb', 'climbreach', 'climbledge']}}  # a second, smaller hat for these poses (the climbing head is small under the full hat)
PETS = {
    'cat': ('', {'groom': .36, 'play': .47, 'pounce': .80, 'scared': .28, 'sit': .40, 'sleep': .27, 'stretch': .36, 'walk': .77, 'run': .81, 'climb': .53, 'climbledge': .75, 'climbreach': .50,
                 'eat': .79, 'jump': .71, 'jumpdown': .80, 'land': .73, 'turn': .84, 'backsit': .43, 'backwalk': .61, 'frontwalk': [.55, 60]}, .62),
    'panda': ('panda/', {'groom': .35, 'play': .54, 'pounce': .73, 'scared': .25, 'sit': .52, 'sleep': .29, 'stretch': .40, 'walk': .80, 'run': .80, 'climb': .45, 'climbledge': .70, 'climbreach': .46,
                 'eat': .75, 'jump': .65, 'jumpdown': .81, 'land': .78, 'turn': .82, 'backsit': .49, 'backwalk': .69, 'frontwalk': .60}, .50),
    'dragon': ('dragon/', {'groom': .34, 'play': .48, 'pounce': .77, 'scared': .28, 'sit': .46, 'sleep': .27, 'stretch': .26, 'walk': .82, 'run': .82, 'climb': .45, 'climbledge': .63, 'climbreach': .40,
                 'eat': .72, 'jump': .70, 'jumpdown': .77, 'land': .80, 'turn': .87, 'backsit': .52, 'backwalk': .70, 'frontwalk': [.42, 15]}, .50),
}
def track(paths, a0):
    """Follow the head through the frames of one pose: match the head patch of the previous frame (colour + alpha) in the next one, so a head that moves (eating, turning) keeps its hat."""
    out = [a0]
    for prev, cur in zip(paths, paths[1:]):
        A = np.array(Image.open(prev).convert('RGBA')).astype(np.int32); B = np.array(Image.open(cur).convert('RGBA')).astype(np.int32)
        ax, ay = out[-1]; h, w = A.shape[:2]
        x0, x1, y0, y1 = max(0, ax - 36), min(w, ax + 36), max(0, ay - 4), min(h, ay + 60)
        T = A[y0:y1:2, x0:x1:2]; R = max(40, int(w * .2)); best = (1 << 60, 0, 0)
        for dy in range(-R, R + 1, 2):
            for dx in range(-R, R + 1, 2):
                if y0 + dy < 0 or x0 + dx < 0 or y1 + dy > B.shape[0] or x1 + dx > B.shape[1]: continue
                d = int(((B[y0 + dy:y1 + dy:2, x0 + dx:x1 + dx:2] - T) ** 2).sum())
                if d < best[0]: best = (d, dx, dy)
        out.append([ax + best[1], ay + best[2]])
    return out
def anchor(path, seed):
    a = np.array(Image.open(path).convert('RGBA'))[:, :, 3] > 128
    h, w = a.shape
    seed, y0 = seed if isinstance(seed, list) else (seed, 0)  # [fx, y0]: ignore rows above y0 (a tail rising above the head)
    a[:y0] = False
    x = int(round(seed * w)); r = max(4, int(w * .07))
    while not a[:, max(0, x - r):x + r + 1].any(): r *= 2  # the head moved out of the window: widen it
    return [x, int(np.where(a[:, max(0, x - r):x + r + 1].any(1))[0][0])]
for pet, (sub, seeds, headx) in PETS.items():
    base = os.path.join(ROOT, sub); out = {}
    for pose, seed in seeds.items():
        e = {'d': -1 if pose in LEFT else 1}
        st = os.path.join(base, pose + '.png')
        if os.path.exists(st): e['s'] = anchor(st, seed)
        fr = sorted(glob.glob(os.path.join(base, 'anim', pose + '_[0-9]*.png')) + glob.glob(os.path.join(base, pose + '_[0-9].png')), key=lambda f: int(re.search(r'_(\d+)\.png', f).group(1)))
        if fr: e['f'] = track(fr, anchor(fr[0], seed))
        for i in HIDE[pet].get(pose, []): e['f'][i] = None
        if pose in KSINK[pet]: e['k'] = KSINK[pet][pose]
        if pose in ROT[pet]: e['r'] = ROT[pet][pose]
        if pose in ALT.get(pet, {}).get('poses', []): e['alt'] = 1
        if len(e) > 1: out[pose] = e
    hd = os.path.join(base, 'rig', 'head.png')
    head = anchor(hd, headx) if os.path.exists(hd) else None  # head part (rig walk / dragon flight), art facing right
    json.dump({'sink': SINK[pet], **({'hat': HAT[pet]} if pet in HAT else {}), **({'alt': {k: v for k, v in ALT[pet].items() if k != 'poses'}} if pet in ALT else {}), 'head': head, 'poses': out}, open(os.path.join(base, 'hat.json'), 'w'), separators=(',', ':'))
    print(pet, len(out), 'poses, head', head)
