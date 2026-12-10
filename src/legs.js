// Surfaces and legs for the live game (the pure core is surfaces.js): which surface the cat stands on, where to walk to change surface,
// and how to run a leg (hop / drop / climb). The cat only walks left/right; y changes only inside a leg.
import { clamp } from './util.js';
import { setState, margin } from './behaviors.js';
import { buildSurfaces, project, plans, SURF } from './surfaces.js';

// The cat's head must stay on screen: lowest ground y it may stand on.
export const floorMin = (g) => Math.ceil(g.sprites.sit.h * g.cat.ku * 1.15);
// ponytail: icons in the top row are skipped (the cat would clip off screen); the top surface is the 48 px glyph box.
export const canStand = (g, i) => !i.bin && i.t >= floorMin(g) + 2 && i.t <= g.gy - 20 && i.cx > margin(g) && i.cx < g.W - margin(g);
export const hopTo = (g, c, x, y, o = {}) => setState(g, 'hop', { x, y, ...o });
export const homeSid = (g) => (g.house && g.house.by < g.gy - 2 ? 'home' : 'floor'); // ground at the house door

// All surfaces now (cached for the step). g.winOk: the foreground window when it is usable (ride.js).
export function surfacesOf(g) {
  const k = g.sfc;
  if (k && k.t === g.time && k.i === g.icons && k.w === g.winOk && k.h === g.house) return k.list;
  const list = buildSurfaces({ W: g.W, gy: g.gy, m: margin(g), minY: floorMin(g), icons: g.icons.filter((i) => canStand(g, i)), win: g.winOk, house: g.house });
  g.sfc = { t: g.time, i: g.icons, w: g.winOk, h: g.house, list };
  return list;
}

// The surface the cat stands on: the one it is perched on, else the nearest in height that covers its x.
export function curSurf(g, c) {
  const S = surfacesOf(g), p = c.perch && S.find((s) => s.id === c.perch.id);
  if (p) return p;
  let best = S[0], bd = Infinity;
  for (const s of S) { const d = Math.abs(s.y - c.y) + (c.x < s.l - 8 || c.x > s.r + 8 ? 1e4 : 0); if (d < bd) { bd = d; best = s; } }
  return best;
}
export const span = (g, c) => { const s = curSurf(g, c); return [s.l, s.r]; }; // where the cat may walk now

export function legOpts(g, c) {
  const S = g.sprites, climb = !!(S.climb?.anim && S.climbledge?.anim);
  return { W: g.W, m: margin(g), hw: climb ? (S.climb.w * c.ku) / 2 : 14, climb, hopUp: climb ? SURF.hopUp : SURF.hopFar };
}
export const reachable = (g, c) => plans(surfacesOf(g), curSurf(g, c), c.x, legOpts(g, c)); // Map surface id -> { cost, leg }

// Walk step towards x on surface sid (omitted = stay on this surface). Returns { tx, leg } (walk to tx; at tx run leg), or null when unreachable.
export function planStep(g, c, tx, sid) {
  const S = surfacesOf(g), cur = curSurf(g, c), to = sid ? S.find((s) => s.id === sid) : cur;
  if (!to) return null;
  if (to.id === cur.id) return { tx: clamp(tx, cur.l, cur.r) };
  const r = reachable(g, c).get(to.id);
  return r ? { tx: r.leg.xa, leg: r.leg } : null;
}

export function runLeg(g, c, leg, again) {
  const B = leg.to;
  if (leg.kind === 'climb') return setState(g, 'climb', { ic: { t: B.y, hx: leg.xb, ref: B.ref }, x: leg.xc ?? leg.xa, side: leg.side, rise: leg.rise, then: again });
  hopTo(g, c, leg.xb, B.y, { perch: B.ref, drop: leg.kind === 'drop', then: again });
}

// Jump down from where she is: to the surface below (floor: all the way to the ground), then call then.
export function fall(g, c, then, floor = false) {
  const S = surfacesOf(g), s = floor ? S[0] : project(S, c.x, c.y, { tol: 0, strict: true });
  hopTo(g, c, clamp(c.x, s.l, s.r), s.y, { drop: true, perch: s.ref, then });
}

// Walk to x on surface sid (leg by leg, see UPDATE.walk in walk.js), then next(g, c).
export const goThen = (g, c, x, sid, next) => setState(g, 'walk', { goal: { kind: 'point', x, sid, speed: clamp(Math.abs(x - c.x) / 8, 34, 80), stop: 2, busy: true, max: 70, next } });

export { project };
