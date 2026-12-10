// Surfaces the cat walks on (pure, no DOM; unit-tested in tools/pure.test.js). The cat walks left/right along ONE surface (y is fixed) and
// changes surface only with a leg: hop (up or level), drop (down) or climb (a wall beside the target, or the screen edge). Units: world units.
// ponytail: nothing blocks a jump (no occlusion test) and a box wall is assumed to reach down to the surface below it (icons: up to 90 units); upgrade: ray test against the other surfaces.
import { rand } from './util.js';

export const SURF = { hopUp: 56, hopFar: 110, gap: 36, minClimb: 24, edge: 4, grip: 0.5, legs: 4, legCost: 60 }; // hopUp: highest jump; gap: widest jump sideways; legs: most legs in one plan

const clampX = (x, s) => Math.min(s.r, Math.max(s.l, x));
const gapOf = (a, b) => Math.max(a.l - b.r, b.l - a.r, 0);

export const roofPerch = (H) => ({ id: 'house-roof', house: true, cx: H.x0 + H.geo.apex, t: H.y0 + H.geo.roofTop, b: H.by });

// The perch record of a window top: where the cat may land along it (hxFor) and which edge it climbed.
export const winBox = (w, m, W) => ({ id: w.id, win: true, l: w.l, r: w.r, t: w.t, b: w.b, cx: (w.l + w.r) / 2,
  hxFor: (side) => { const a = Math.max(w.l, m) + 18, b = Math.min(w.r, W - m) - 18; return Math.min(b, Math.max(a, side > 0 ? a + rand(0, 30) : b - rand(0, 30))); } });

// o: { W, gy, m (screen margin), minY (highest ground the cat's head fits under), icons (standable), win (usable window or null), house }
export function buildSurfaces({ W, gy, m, minY = 0, icons = [], win = null, house = null }) {
  const S = [{ id: 'floor', kind: 'floor', y: gy, l: m, r: W - m, ref: null }]; // always first
  for (const i of icons) S.push({ id: i.id, kind: 'icon', y: i.t, l: Math.max(m, i.l + SURF.edge), r: Math.min(W - m, i.r - SURF.edge), box: i, wall: 90, ref: i });
  if (win) { const b = winBox(win, m, W); S.push({ id: win.id, kind: 'win', y: win.t, l: Math.max(win.l, m) + 14, r: Math.min(win.r, W - m) - 14, box: win, wall: Infinity, hx: b.hxFor, ref: b }); }
  if (house) {
    const H = house, G = H.geo;
    if (H.by < gy - 2) S.push({ id: 'home', kind: 'home', y: H.by, l: Math.max(m, H.x0 + 4), r: Math.min(W - m, H.x0 + H.w - 4), ref: null }); // door ground of a raised house
    if (H.y0 + G.roofTop >= minY + 2) { // the cat must fit on screen up there
      const ey = H.y0 + G.eaveY, ws = H.wall || G.wall, wall = { l: H.x0 + ws[0], r: H.x0 + ws[1] }, roof = roofPerch(H);
      for (const s of [0, 1]) { const ex = H.x0 + G.eaveX[s]; S.push({ id: 'eave' + s, kind: 'eave', y: ey, l: ex, r: ex, box: wall, wall: Infinity, side: s ? -1 : 1, ref: { id: 'eave' + s, house: true, cx: ex, t: ey, b: H.by } }); }
      S.push({ id: roof.id, kind: 'roof', y: roof.t, l: roof.cx, r: roof.cx, hopIn: Math.max(SURF.hopUp, ey - roof.t + 1), reach: 70, ref: roof });
    }
  }
  return S.filter((s, i) => !i || s.r >= s.l); // the floor stays even on a tiny screen
}

// Surface at or below (x, y) whose span covers x (tol: sideways slack). strict: below y only. Falls back to the floor.
export function project(S, x, y, { tol = 12, strict = false } = {}) {
  let best = null;
  for (const s of S) if (s.y >= y + (strict ? 2 : -6) && x >= s.l - tol && x <= s.r + tol && (!best || s.y < best.y)) best = s;
  return best || S[0];
}

function hopLeg(kind, A, B, x0) {
  const lo = Math.max(A.l, B.l), hi = Math.min(A.r, B.r);
  const xa = lo <= hi ? Math.min(hi, Math.max(lo, x0)) : B.l > A.r ? A.r : A.l; // spans overlap: jump from where she stands; else from the near end
  return { kind, xa, xb: clampX(xa, B), to: B };
}

// Climb: stand beside the wall of B (its own side, or the screen edge when B is near it and a jump cannot do it) on A, scale up, pull over. o: { W, m, hw }
function climbLeg(A, B, x0, o, edge) {
  const box = B.box || B, dy = A.y - B.y, reach = B.reach ?? SURF.gap, out = [];
  // xs: where the cat's centre hangs so that her paw-side edge (the sprite's opaque edge) is flush with the wall; the screen edge is a wall too
  if (dy <= (B.wall ?? 0)) for (const side of B.side ? [B.side] : [1, -1]) out.push({ side, xs: side > 0 ? box.l + SURF.grip - o.hw : box.r - SURF.grip + o.hw, hx: B.hx ? B.hx(side) : (B.l + B.r) / 2 });
  if (edge && !B.side) for (const [side, xs] of [[-1, o.hw], [1, o.W - o.hw]]) if (gapOf({ l: xs, r: xs }, B) <= reach) out.push({ side, xs, hx: clampX(xs, B) });
  let best = null;
  for (const k of out) {
    k.xa = Math.min(o.W - o.m, Math.max(o.m, k.xs)); // she walks to xa (inside the margin) and slides to xs while she turns to the wall
    if (k.xs >= 0 && k.xs <= o.W && k.xa >= A.l - 0.5 && k.xa <= A.r + 0.5 && (!best || Math.abs(k.xa - x0) < Math.abs(best.xa - x0))) best = k;
  }
  return best && { kind: 'climb', xa: best.xa, xc: best.xs, xb: clampX(best.hx, B), side: best.side, rise: dy, to: B };
}

// One transition from surface A (standing at x0) to surface B, or null. o: { W, m, hw, climb (art present), hopUp }
export function link(A, B, x0, o) {
  const dy = A.y - B.y, gap = gapOf(A, B), reach = B.reach ?? SURF.gap;
  if (dy > 2) { // B is higher
    const canHop = dy <= (B.hopIn ?? o.hopUp) && gap <= reach;
    if (o.climb && dy >= SURF.minClimb) { const k = climbLeg(A, B, x0, o, !canHop); if (k) return k; }
    return canHop ? hopLeg('hop', A, B, x0) : null;
  }
  if (dy < -2) return gap <= SURF.gap ? hopLeg('drop', A, B, x0) : null; // lower: jump down (any height)
  return gap > 0 && gap <= reach ? hopLeg('hop', A, B, x0) : null; // same level across a gap
}

// Cheapest plans from surface 'from' (standing at x0) to every reachable surface within SURF.legs legs: Map id -> { cost, leg (the FIRST leg) }.
// Cost = walking distance + a fixed price per leg.
export function plans(S, from, x0, o) {
  const best = new Map([[from.id, { cost: 0, leg: null }]]);
  let cur = [{ s: from, x: x0, cost: 0, leg: null }];
  for (let n = 0; n < SURF.legs && cur.length; n++) {
    const next = [];
    for (const a of cur) for (const B of S) {
      if (B === a.s) continue;
      const l = link(a.s, B, a.x, o);
      if (!l) continue;
      const cost = a.cost + Math.abs(l.xa - a.x) + SURF.legCost, b = best.get(B.id);
      if (b && b.cost <= cost) continue;
      const leg = a.leg || l;
      best.set(B.id, { cost, leg }); next.push({ s: B, x: l.xb, cost, leg });
    }
    cur = next;
  }
  return best;
}
export const route = (S, from, x0, toId, o) => plans(S, from, x0, o).get(toId) || null;
