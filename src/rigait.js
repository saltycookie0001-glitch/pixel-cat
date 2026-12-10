// Cut-out cat gaits: pure functions of the cycle phase (0..1) and a little geometry. Units: rig pixels (= sprite pixels); angles in degrees, clockwise on screen.
// Leg order everywhere: [hlN, flN, hlF, flF] = hind near, fore near, hind far, fore far. S = cycle distance as a fraction of the rig width;
// the phase advances by distance (rig.js), and a planted foot moves back relative to the body by exactly the distance the body moves, so it does not slide.
export const LEGS = ['hlN', 'flN', 'hlF', 'flF'];
export const GAITS = {
  walk: { S: 0.72, beta: 0.7, lag: [0, 0.25, 0.5, 0.75], lift: 10, bob: 1.5, bobN: 2, bobPh: 0.1, pitch: 0, head: 3, tail: 8 }, // lateral sequence: hind L, fore L, hind R, fore R
  trot: { S: 1.0, beta: 0.5, lag: [0, 0.5, 0.5, 0], lift: 12, bob: 2.2, bobN: 2, bobPh: 0.0, pitch: 0, head: 3, tail: 10 }, // diagonal pairs
  run: { S: 1.25, beta: 0.38, lag: [0.45, 0, 0.45, 0], lift: 15, bob: 5, bobN: 1, bobPh: 0.1, pitch: 4, head: 4, tail: 14 }, // bound: fore pair, then hind pair, body stretches and gathers
};
const sm = (x) => x * x * (3 - 2 * x);
const wrap = (x) => x - Math.floor(x);

// One leg at leg-phase ph: u = foot offset in -1 (back) .. 1 (front), as a fraction of half the stance travel; lift 0..1 (swing height).
// Stance is linear (the foot is planted); swing is a cubic Hermite whose end slopes continue the stance slope, so the foot never jerks.
export function leg(g, ph) {
  const p = wrap(ph), b = g.beta;
  if (p < b) return { u: 1 - (2 * p) / b, lift: 0 };
  const s = (p - b) / (1 - b), T = (-2 * (1 - b)) / b;
  return { u: -4 * s ** 3 + 6 * s * s - 1 + T * (2 * s ** 3 - 3 * s * s + s), lift: Math.sin(Math.PI * s) };
}
export const legs = (g, ph, adj) => g.lag.map((l, i) => leg(g, ph - l + (adj ? adj[i] : 0))); // adj: per-leg phase offsets (rig.js blends gaits with them)
export const reach = (g, width) => (g.beta * g.S * width) / 2; // half the stance travel in rig px (u = 1)
export const bodyBob = (g, ph) => -g.bob * Math.cos(2 * Math.PI * g.bobN * (ph - g.bobPh)); // px, up is negative
export const bodyPitch = (g, ph) => g.pitch * Math.sin(2 * Math.PI * (ph - 0.15));
export const headPose = (g, ph) => ({ dy: -0.6 * bodyBob(g, ph), ang: g.head * Math.sin(2 * Math.PI * g.bobN * (ph - g.bobPh) + 1) }); // moves against the body
export const tailSway = (g, ph) => g.tail * Math.sin(2 * Math.PI * (ph - 0.3));
// Walk (0), trot (1), run (2) from speed in world units/s with hysteresis (cur = current kind name).
export function kindFor(sp, cur) {
  if (sp >= (cur === 'run' ? 80 : 92)) return 'run';
  return sp >= (cur === 'walk' ? 60 : 52) ? 'trot' : 'walk';
}
// How far the legs swing (0 = standing still): eases in above ~3 units/s so the stop and start match the stand frame.
export const swing = (sp) => sm(Math.min(1, Math.max(0, (sp - 3) / 11)));

// Rotation (deg, clockwise) that puts the foot at horizontal offset d from the joint. (vx, vy) = rest vector joint -> foot, y down. x' = vx cos t - vy sin t.
export function legAngle(vx, vy, d) {
  const L = Math.hypot(vx, vy), a = Math.atan2(vy, vx);
  return ((Math.acos(Math.max(-1, Math.min(1, d / L))) - a) * 180) / Math.PI;
}
export const footY = (vx, vy, deg) => { const t = (deg * Math.PI) / 180; return vx * Math.sin(t) + vy * Math.cos(t); }; // foot y after the rotation
