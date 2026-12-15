// The flying / fire-breathing dragon: the walking rig's parts (rig.js) plus the wings cut out of the body (tools/extract_dragon_wings.py -> rig/wing.png, wingF.png,
// bodyNW.png, wings.json), posed freely. Parts are posed by c.fp = { pitch, bob, flap, flapF, unfold, tuck, head, tail } (all optional; angles in deg, clockwise).
// unfold 0 = the walking body with its own small wings (no extra parts): the standing pose. unfold > 0 = body without wings + the big wings, growing from the art's size to full.
import { PET } from './pets.js';
import { variant } from './rig.js';

const BASE = PET.base + 'rig/', D = Math.PI / 180, LIM = 80, MOUTH = [48, -18]; // MOUTH: snout tip in head.png px from the head's pivot
const ORDER = ['wingF', 'wing', 'hlegF', 'flegF', 'tail', 'body', 'hlegN', 'flegN', 'head'];
const TUCK = { flegN: 34, flegF: 44, hlegN: 40, hlegF: 52 }; // leg angle (deg) when fully tucked: the feet swing back and up under the belly

const img = (src) => new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = src; });

// Adds the wing parts to sprites.rig (after loadRig). Any missing file leaves sprites.rig.fly unset (no flying).
export async function loadFlyArt(sprites, q = '') {
  const r = sprites.rig;
  if (!r?.ok || r.fly) return;
  try {
    const res = await fetch(BASE + 'wings.json' + q, { cache: 'no-store' });
    if (!res.ok) return;
    const m = await res.json(), names = ['wing', 'wingF', 'bodyNW'], ims = await Promise.all(names.map((n) => img(BASE + n + '.png' + q)));
    if (!ims.every(Boolean) || !m.wing?.pivot || !m.attach || !(m.S > 1)) return;
    names.forEach((n, i) => { r.img[n] = ims[i]; });
    r.meta.wing = m.wing; r.meta.wingF = m.wingF; r.meta.bodyNW = { w: m.bodyNW.w, h: m.bodyNW.h, pivot: r.meta.body.pivot };
    r.fly = { attach: m.attach, S: m.S };
  } catch { /* no wing art: the dragon never flies */ }
}

// All parts for the pose f: [{ n, x, y, a, u }] in draw order (x, y = pivot in rig px from the feet anchor, a = deg, u = extra scale, wings only).
export function flyParts(meta, fly, f) {
  f ||= {};
  const b = meta.body, bp = [b.pos[0] + b.pivot[0], b.pos[1] + b.pivot[1]], pitch = f.pitch || 0, t = pitch * D, co = Math.cos(t), si = Math.sin(t), bob = f.bob || 0;
  const at = (j) => { const x = b.pos[0] + j[0] - bp[0], y = b.pos[1] + j[1] - bp[1]; return [bp[0] + x * co - y * si, bp[1] + x * si + y * co + bob]; };
  const un = f.unfold || 0, tuck = f.tuck || 0, wings = un > 0 && !!fly, out = {};
  if (wings) {
    const sh = at(fly.attach), u = 1 / fly.S + (1 - 1 / fly.S) * Math.min(1, un);
    out.wing = { x: sh[0], y: sh[1], a: pitch + (f.flap || 0), u };
    out.wingF = { x: sh[0] - 5 * u, y: sh[1] - 3 * u, a: pitch + (f.flapF ?? f.flap ?? 0), u };
  }
  out.body = { x: bp[0], y: bp[1] + bob, a: pitch };
  for (const n of ['hlegF', 'flegF', 'hlegN', 'flegN']) { const p = at(meta[n].attach); out[n] = { x: p[0], y: p[1], a: pitch + tuck * TUCK[n] }; }
  const tt = at(meta.tail.attach), th = at(meta.head.attach);
  out.tail = { x: tt[0], y: tt[1], a: pitch + meta.tailRest + (f.tail || 0) };
  out.head = { x: th[0], y: th[1], a: pitch + (f.head || 0) };
  return ORDER.filter((n) => out[n]).map((n) => ({ n: n === 'body' && wings ? 'bodyNW' : n, u: 1, ...out[n] }));
}

// Snout tip in rig px from the feet anchor (facing right).
export function mouthRig(meta, fly, f) {
  const h = flyParts(meta, fly, f).find((p) => p.n === 'head'), t = h.a * D, [dx, dy] = MOUTH;
  return [h.x + dx * Math.cos(t) - dy * Math.sin(t), h.y + dx * Math.sin(t) + dy * Math.cos(t)];
}

// Draws the dragon at the origin (feet), already flipped / squashed by the caller; sc = device px per rig px.
export function drawFly(ctx, r, c, sc) {
  let head = null;
  for (const p of flyParts(r.meta, r.fly, c.fp)) {
    if (p.n === 'head') head = p;
    if (p.n === 'wing' || p.n === 'wingF') { // wings: drawn straight with the transform (no cache: the scale changes while they unfold)
      const m = r.meta[p.n];
      ctx.save(); ctx.translate(Math.round(p.x * sc), Math.round(p.y * sc)); ctx.rotate(p.a * D); ctx.scale(p.u * sc, p.u * sc);
      ctx.drawImage(r.img[p.n], -m.pivot[0], -m.pivot[1]); ctx.restore();
    } else {
      const v = variant(r, p.n, Math.max(-LIM, Math.min(LIM, Math.round(p.a))), sc);
      ctx.drawImage(v.cv, Math.round(p.x * sc) - v.rad, Math.round(p.y * sc) - v.rad);
    }
  }
  return head; // the head part, for the hat (hat.js)
}

// Click-through hit test: is rig-space point (lx, ly) on an opaque pixel of a part? alpha(img) = RGBA bytes.
export function hitFly(r, c, lx, ly, alpha) {
  const P = flyParts(r.meta, r.fly, c.fp);
  for (let i = P.length - 1; i >= 0; i--) {
    const p = P[i], m = r.meta[p.n], t = p.a * D, co = Math.cos(t), si = Math.sin(t), dx = (lx - p.x) / p.u, dy = (ly - p.y) / p.u;
    const u = Math.floor(dx * co + dy * si + m.pivot[0]), v = Math.floor(-dx * si + dy * co + m.pivot[1]), im = r.img[p.n];
    if (u >= 0 && v >= 0 && u < im.naturalWidth && v < im.naturalHeight && alpha(im)[(v * im.naturalWidth + u) * 4 + 3] > 24) return true;
  }
  return false;
}
