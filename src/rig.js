// Cut-out (paper-doll) side walk: seven parts from assets/sprites/rig (tools/extract_parts.py) drawn at the cat's anchor (feet on the ground), posed by
// the pure gaits in rigait.js. Phase advances by distance, so planted feet stay put. Parts are rotated with nearest-neighbour into a small cache.
import { GAITS, LEGS, leg, legs, reach, bodyBob, bodyPitch, headPose, tailSway, kindFor, swing, legAngle, footY } from './rigait.js';
import { PET } from './pets.js';
const BASE = PET.base + 'rig/', NAMES = ['head', 'body', 'tail', 'flegN', 'flegF', 'hlegN', 'hlegF'], STEP = 1, LIM = 80, BLEND = 0.25; // variant angle step and limit (deg): 1 deg of a 95 px leg is under 0.3 css px at the paw
const ORDER = ['hlegF', 'flegF', 'tail', 'body', 'hlegN', 'flegN', 'head'], LEG_OF = { hlN: 'hlegN', flN: 'flegN', hlF: 'hlegF', flF: 'flegF' };

// Loads the parts into sprites.rig = { ok, meta, img, cache }; any missing file leaves ok false (the cat keeps the frame art).
export async function loadRig(sprites, q = '') {
  if (sprites.rig?.ok) return;
  try {
    const r = await fetch(BASE + 'rig.json' + q, { cache: 'no-store' });
    if (!r.ok) return;
    const meta = await r.json();
    const imgs = await Promise.all(NAMES.map((n) => new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = BASE + n + '.png' + q; })));
    if (imgs.every(Boolean) && NAMES.every((n) => meta[n]) && Number.isFinite(meta.width) && Number.isFinite(meta.tailRest)) sprites.rig = { ok: true, meta, img: Object.fromEntries(NAMES.map((n, i) => [n, imgs[i]])), cache: new Map(), sc: 0 };
  } catch { /* no rig art: frame walk */ }
}

// After a gait change each paw continues from where it is: per-leg phase offsets (k.adj0) that fade out over BLEND s, so the gait changes without a pop.
function blendTo(k, to, w) {
  const F = GAITS[k.kind], T = GAITS[to], pos = (G, p) => { const l = leg(G, p); return [l.u * reach(G, w), l.lift * G.lift]; };
  k.adj0 = LEGS.map((_, i) => {
    const a = pos(F, k.ph - F.lag[i]);
    let bx = 0, bd = Infinity;
    for (let s = 0; s < 96; s++) { const b = pos(T, s / 96), d = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]); if (d < bd) { bd = d; bx = s / 96; } }
    const x = bx - (k.ph - T.lag[i]);
    return x - Math.round(x);
  });
  k.w = 1; k.kind = to;
}

// Called every sim step while the cat walks: picks the gait from the speed and advances the cycle by distance (c.ku = world units per rig px).
export function rigAdvance(g, c, sp, dt) {
  const r = g.sprites.rig;
  if (!r?.ok) return;
  const k = c.rig ??= { ph: 0, kind: 'walk', m: 0 }, t = swing(sp);
  k.m = Math.max(k.m - dt / 0.12, Math.min(k.m + dt / 0.2, t)); // legs open over 0.2 s and close over 0.12 s (stand lead, stop)
  const kd = kindFor(sp, k.kind);
  if (kd !== k.kind) blendTo(k, kd, r.meta.width);
  k.w = Math.max(0, (k.w || 0) - dt / BLEND); k.adj = k.w > 0 ? k.adj0.map((a) => a * k.w) : null;
  const d = Math.max(k.m, 0.3) * GAITS[k.kind].S * r.meta.width * c.ku;
  if (d > 0) k.ph = (k.ph + (sp * dt) / d) % 1; // shorter steps when the legs swing less: the planted paw still does not slide
}

// All parts for the cycle phase ph: [{ n, x, y, a }] in draw order (pivot position in rig px from the feet anchor, y up is negative; a = rotation in deg).
export function rigPose(meta, kind, ph, m, adj) {
  const G = GAITS[kind], M = meta, b = M.body, bp = [b.pos[0] + b.pivot[0], b.pos[1] + b.pivot[1]];
  const pitch = m * bodyPitch(G, ph), dy = m * bodyBob(G, ph), t = (pitch * Math.PI) / 180, co = Math.cos(t), si = Math.sin(t), out = {};
  const at = (n, tilt = true) => { // joint position on the body (the body tilts about its middle)
    const x = b.pos[0] + M[n].attach[0] - bp[0], y = b.pos[1] + M[n].attach[1] - bp[1];
    return tilt ? [bp[0] + x * co - y * si, bp[1] + x * si + y * co + dy] : [bp[0] + x, bp[1] + y];
  };
  out.body = { x: bp[0], y: bp[1] + dy, a: pitch };
  const E = m * reach(G, M.width), L = legs(G, ph, adj), h = headPose(G, ph);
  LEGS.forEach((k, i) => {
    const n = LEG_OF[k], p = M[n], a = at(n), r = at(n, false), vx = p.foot[0] - p.pivot[0], vy = p.foot[1] - p.pivot[1];
    const ang = legAngle(vx, vy, r[0] + vx + E * L[i].u - a[0]);
    const ty = r[1] + vy - m * L[i].lift * G.lift - (a[1] + footY(vx, vy, ang)); // keeps the planted paw on the ground while the hip bobs and the leg swings
    out[n] = { x: a[0], y: a[1] + Math.max(-30, Math.min(10, ty)), a: ang };
  });
  const th = at('head'), tt = at('tail');
  out.head = { x: th[0], y: th[1] + m * h.dy, a: pitch + m * h.ang };
  out.tail = { x: tt[0], y: tt[1], a: pitch + M.tailRest + m * tailSway(G, ph) };
  return ORDER.map((n) => ({ n, ...out[n] }));
}

export function variant(r, n, deg, sc) { // part n rotated deg (nearest-neighbour) and scaled to device px, pivot at the canvas centre
  if (r.sc !== sc) { r.cache.clear(); r.sc = sc; }
  const key = n + '|' + deg;
  let v = r.cache.get(key);
  if (v) return v;
  const p = r.meta[n], pv = n === 'body' ? r.meta.body.pivot : p.pivot, rad = Math.ceil(Math.hypot(Math.max(pv[0], p.w - pv[0]), Math.max(pv[1], p.h - pv[1])) * sc) + 1;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 2 * rad;
  const x = cv.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.translate(rad, rad); x.rotate((deg * Math.PI) / 180); x.scale(sc, sc);
  x.drawImage(r.img[n], -pv[0], -pv[1]);
  if (r.cache.size > 600) r.cache.clear(); // ponytail: square canvases around the pivot; fine at the pet's size (a few px per part), crop to the rotated box if the cat ever draws much bigger
  r.cache.set(key, v = { cv, rad });
  return v;
}

// Click-through hit test: is rig-space point (lx, ly) (rig px from the feet anchor, facing already unflipped) on an opaque pixel of a part? alpha(img) = RGBA bytes.
export function hitRig(r, c, lx, ly, alpha) {
  const k = c.rig;
  if (!k) return false;
  const P = rigPose(r.meta, k.kind, k.ph, k.m, k.adj);
  for (let i = P.length - 1; i >= 0; i--) { // front to back
    const p = P[i], m = r.meta[p.n], t = (Math.max(-LIM, Math.min(LIM, Math.round(p.a / STEP) * STEP)) * Math.PI) / 180, co = Math.cos(t), si = Math.sin(t);
    const dx = lx - p.x, dy = ly - p.y, u = Math.floor(dx * co + dy * si + m.pivot[0]), v = Math.floor(-dx * si + dy * co + m.pivot[1]), im = r.img[p.n];
    if (u >= 0 && v >= 0 && u < im.naturalWidth && v < im.naturalHeight && alpha(im)[(v * im.naturalWidth + u) * 4 + 3] > 24) return true;
  }
  return false;
}

// Draws the cat at (cx, cy) device px (feet), already flipped / squashed by the caller's transform.
export function drawRig(ctx, r, c, sc) {
  const k = c.rig ??= { ph: 0, kind: 'walk', m: 0 }, m = k.m;
  let head = null;
  for (const p of rigPose(r.meta, k.kind, k.ph, m, k.adj)) {
    const v = variant(r, p.n, Math.max(-LIM, Math.min(LIM, Math.round(p.a / STEP) * STEP)), sc);
    ctx.drawImage(v.cv, Math.round(p.x * sc) - v.rad, Math.round(p.y * sc) - v.rad);
    if (p.n === 'head') head = p;
  }
  return head; // the head part, for the hat (hat.js)
}
