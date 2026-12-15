// Santa hat: a worn sprite (assets/sprites/hat-santa.png, 1 art px = 1 image px) drawn on the pet's head from Dec 1 to Jan 15, or when the tray toggle says so.
// Per-pet head anchors come from <pet>/hat.json (tools/make_hat_anchors.py): { sink, head, poses: { pose: { d: facing, s: [x, y], f: [[x, y] or null per frame], k: sink override } } }, x/y = top of the head in sprite px.
// Pixel rules: integer device px per hat px (nearest neighbour, no smoothing, no canvas rotation), so the hat stays crisp. A head that tilts (climbing) gets a pre-rendered tilted hat (30 / 45 / 60 / 90 deg, tools/make_hat_rot.py), chosen per pose or frame by the "r" angle in hat.json. ponytail: only those fixed angles, no free rotation; the hat is not a click target.
import { PET } from './pets.js';
export const HAT_KEY = 'pixel-pet-hat';
const PX = 3; // sprite px per hat px (the pets' art grid is about 3 px)
const get = () => { try { return localStorage.getItem(HAT_KEY); } catch { return null; } };
let pref = get(); // 'on' | 'off' | null (null = by the calendar)

export const inSeason = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 15); // Dec 1 - Jan 15, local time
export const hatWear = (p, d) => (p === 'on' ? true : p === 'off' ? false : inSeason(d)); // pure: the saved choice wins over the calendar
let seenAt = 0, seen = false; // wearing() is asked every frame: the date is read at most once a second
export const wearing = () => {
  const t = Date.now();
  if (t - seenAt > 1000) { seenAt = t; seen = hatWear(pref, new Date(t)); }
  return seen;
};
export function toggleHat() {
  // ponytail: once clicked, the choice beats the calendar for good (no way back to automatic). Upgrade: a tri-state menu (Auto / On / Off) or a reset item.
  pref = wearing() ? 'off' : 'on'; seenAt = 0;
  try { localStorage.setItem(HAT_KEY, pref); } catch { /* private mode: the choice lasts until the next start */ }
}

const img = (src) => new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = src; });
// One hat art { img, ax, ay, rot } with its tilted variants (tools/make_hat_rot.py): square images with the anchor pixel in the middle; a missing one falls back to the nearest loaded angle.
async function loadVariant(v, angles, q) {
  const im = await img('assets/sprites/' + v.img + q); if (!im) return null;
  const rot = {};
  await Promise.all(angles.map(async (a) => { const t = await img('assets/sprites/' + v.img.replace('.png', '-r' + a + '.png') + q); if (t) rot[a] = { img: t, ax: (t.naturalWidth - 1) / 2, ay: (t.naturalHeight - 1) / 2 }; }));
  return { img: im, ax: v.ax, ay: v.ay, rot, keys: Object.keys(rot).map(Number), miss: angles.length - Object.keys(rot).length }; // keys: the loaded angles (read every frame); miss: tilted images that did not load
}
// Sets sprites.hat = { img, cfg, ax, ay, rot, keys, alt, miss }; miss > 0 (a tilted or alt image failed) makes the loader try again. (ax, ay) = the middle of the white trim, the point that sits on the head. cfg.hat picks a smaller hat for narrow heads. Missing art leaves it unset (no hat).
export async function loadHat(sprites, q = '') {
  if (sprites.hat && !sprites.hat.miss) return;
  try {
    const r = await fetch(PET.base + 'hat.json' + q, { cache: 'no-store' });
    if (!r.ok) return;
    const cfg = await r.json(), main = await loadVariant(cfg.hat || { img: 'hat-santa.png', ax: 21, ay: 14 }, hatAngles(cfg, false), q);
    if (!main) return;
    const alt = cfg.alt ? await loadVariant(cfg.alt, hatAngles(cfg, true), q) : null; // alt: a second (smaller) hat for the poses marked alt in hat.json
    sprites.hat = { ...main, cfg, alt, miss: main.miss + (alt ? alt.miss : cfg.alt ? 1 : 0) };
  } catch { /* no hat art */ }
}

// Head tilt in degrees (counter-clockwise on a right-facing head, i.e. the top of the head leans back): pose.r is one angle or one per frame. Angles come from a fixed set (make_hat_rot.py).
export const hatAngles = (cfg, alt = false) => [...new Set(Object.values(cfg.poses || {}).filter((e) => !!e.alt === alt).flatMap((e) => [].concat(e.r ?? []).filter((a) => a > 0)))]; // alt: the poses that wear the second hat
export const hatK = (sc) => Math.max(1, Math.round(PX * sc)); // device px per hat px: a whole number
// Frame art: [x, y, facing, sink, tilt] for pose / frame index idx (idx null: the still sprite), or null when this pose has no anchor. sink: the pose's own, else the pet's.
export function hatPoint(h, pose, idx) { // [x, y, facing, sink, tilt, hat art (h, or h.alt for a pose marked alt)]
  const e = h.cfg.poses?.[pose], p = e && (idx != null && e.f ? e.f[idx] : e.s); // a null frame entry: the head is not followed there, no hat
  return p ? [p[0], p[1], e.d, e.k ?? h.cfg.sink, (Array.isArray(e.r) ? e.r[idx ?? 0] : e.r) || 0, (e.alt && h.alt) || h] : null;
}
// Rig art: the head anchor in rig px from the feet, from the head part hd = { x, y, a } (pivot position, angle in deg); null without anchor.
export function rigHatPoint(h, rg, hd) {
  const a = h.cfg.head, pv = rg.meta.head?.pivot;
  if (!hd || !a || !pv) return null;
  const t = (hd.a * Math.PI) / 180, co = Math.cos(t), si = Math.sin(t), dx = a[0] - pv[0], dy = a[1] - pv[1];
  return [hd.x + dx * co - dy * si, hd.y + dx * si + dy * co];
}
// Draws the hat with its trim middle at (x, y) + sink sprite px (device px, in the pet's flip transform). d < 0 mirrors it (head faces left in the art). ds = device px per sprite px.
export function drawHat(ctx, h, x, y, k, d, ds, sink = h.cfg.sink, r = 0, art = h) {
  const keys = r > 0 ? art.keys || [] : [], a = keys.length ? keys.reduce((b, c) => (Math.abs(c - r) < Math.abs(b - r) ? c : b)) : 0, v = a ? art.rot[a] : art; // nearest tilted variant (none loaded: the level hat)
  const t = (a * Math.PI) / 180; // the sink runs along the tilted head: down the head's axis, not straight down the screen
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x + d * sink * ds * Math.sin(t)), Math.round(y + sink * ds * Math.cos(t)));
  if (d < 0) ctx.scale(-1, 1);
  ctx.drawImage(v.img, -v.ax * k, -v.ay * k, v.img.naturalWidth * k, v.img.naturalHeight * k);
  ctx.restore();
}
