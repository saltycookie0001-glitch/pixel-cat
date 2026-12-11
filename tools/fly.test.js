// Run: bun test tools/fly.test.js  (the dragon's flight, wings and fire: pure parts)
import { test, expect } from 'bun:test';
import { flapAngle, WING, planFlight, fireHead, fireEnd, FIRE } from '../src/flyplan.js';
import { flyParts, mouthRig } from '../src/flyrig.js';
import { isStill } from '../src/framerate.js';
import { meowPool, PETS } from '../src/pets.js';

test('fly: wing flap stays inside -60..+40 deg and covers most of it', () => {
  let lo = 99, hi = -99;
  for (let i = 0; i <= 200; i++) { const a = flapAngle(i / 200); lo = Math.min(lo, a); hi = Math.max(hi, a); }
  expect(lo).toBeGreaterThanOrEqual(WING.lo); expect(hi).toBeLessThanOrEqual(WING.hi); expect(lo).toBeLessThan(-50); expect(hi).toBeGreaterThan(30);
  expect(flapAngle(0.25, 400)).toBe(WING.hi); expect(flapAngle(0.75, 400)).toBe(WING.lo);
});
const seeded = (a) => () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; };
const SF = [{ id: 'floor', kind: 'floor', y: 500, l: 20, r: 940 }, { id: 'i1', kind: 'icon', y: 300, l: 80, r: 100 }, { id: 'w', kind: 'win', y: 200, l: 300, r: 700 }, { id: 'roof', kind: 'roof', y: 420, l: 825, r: 825 }, { id: 'eave0', kind: 'eave', y: 460, l: 794, r: 794 }];
test('fly: a plan crosses the screen, stays within 60% height and lands on a standable surface', () => {
  const o = { W: 960, gy: 500, m: 20, minY: 45, x: 100, S: SF }, kinds = new Set();
  for (let n = 1; n <= 300; n++) {
    const p = planFlight({ ...o, x: 20 + (n * 37) % 900 }, seeded(n)); let x = o.x;
    expect(p.pts.length).toBeGreaterThanOrEqual(2); expect(p.pts.length).toBeLessThanOrEqual(3);
    for (const q of p.pts) { expect(q.y).toBeGreaterThanOrEqual(500 * 0.4 - 1e-9); expect(q.y).toBeLessThanOrEqual(500 * 0.72 + 1e-9); expect(q.x).toBeGreaterThanOrEqual(48); expect(q.x).toBeLessThanOrEqual(960 - 48); }
    expect(['floor', 'icon', 'win', 'roof']).toContain(p.land.s.kind); kinds.add(p.land.s.kind);
    expect(p.land.x).toBeGreaterThanOrEqual(p.land.s.l - 1e-9); expect(p.land.x).toBeLessThanOrEqual(p.land.s.r + 1e-9); expect(p.land.y).toBe(p.land.s.y);
  }
  expect(kinds.size).toBe(4);
  const p = planFlight({ ...o, x: 100 }, seeded(5)); expect(Math.abs(p.pts[0].x - 100)).toBeGreaterThanOrEqual(960 * 0.3);
  expect(planFlight({ ...o, x: 100, S: [SF[0]] }, seeded(1)).land.s.kind).toBe('floor'); // only the floor: lands on it
});
test('fire: the head rears during the breath and eases back; the timeline ends after the last fireball', () => {
  expect(fireHead(0)).toBeCloseTo(0); expect(fireHead(FIRE.wind)).toBe(FIRE.tilt); expect(fireHead(FIRE.wind + 0.5)).toBe(FIRE.tilt);
  expect(fireHead(fireEnd(0))).toBeCloseTo(0); expect(fireHead(5, 3)).toBeCloseTo(0);
  expect(fireEnd(3)).toBeGreaterThan(fireEnd(1)); expect(fireEnd(0)).toBeGreaterThan(FIRE.wind + FIRE.breath);
  expect(fireHead(FIRE.spitAt + 2 * FIRE.gap, 3)).toBe(FIRE.tilt); // still reared at the third fireball
  expect(FIRE.breath).toBe(1.2);
});
const RIG = JSON.parse(await Bun.file(new URL('../assets/sprites/dragon/rig/rig.json', import.meta.url)).text());
const WNG = JSON.parse(await Bun.file(new URL('../assets/sprites/dragon/rig/wings.json', import.meta.url)).text());
test('fly rig: standing pose has no extra parts; unfolded has two wings behind the body and a wingless body', () => {
  const stand = flyParts(RIG, WNG, {}).map((p) => p.n), fly = flyParts(RIG, WNG, { unfold: 1, flap: -30, tuck: 1 }).map((p) => p.n);
  expect(stand).toEqual(['hlegF', 'flegF', 'tail', 'body', 'hlegN', 'flegN', 'head']);
  expect(fly).toEqual(['wingF', 'wing', 'hlegF', 'flegF', 'tail', 'bodyNW', 'hlegN', 'flegN', 'head']);
  const w = flyParts(RIG, WNG, { unfold: 1 }).find((p) => p.n === 'wing'), w0 = flyParts(RIG, WNG, { unfold: 0.0001 }).find((p) => p.n === 'wing');
  expect(w.u).toBe(1); expect(w0.u).toBeCloseTo(1 / WNG.S, 2);
  const b = RIG.body; expect(w.x).toBeCloseTo(b.pos[0] + WNG.attach[0], 5); expect(w.y).toBeCloseTo(b.pos[1] + WNG.attach[1], 5);
});
test('fly rig: the snout is in front of the head pivot, rises with the head and follows the body pitch', () => {
  const m0 = mouthRig(RIG, WNG, {}), up = mouthRig(RIG, WNG, { head: -20 }), pitched = mouthRig(RIG, WNG, { pitch: 10 });
  const h = flyParts(RIG, WNG, {}).find((p) => p.n === 'head');
  expect(m0[0]).toBeGreaterThan(h.x + 40); expect(up[1]).toBeLessThan(m0[1]); expect(pitched[1]).toBeGreaterThan(m0[1]);
});
test('wings art: parts exist, same canvas as the body, pivot inside the wing, S > 1', async () => {
  const root = new URL('../assets/sprites/dragon/rig/', import.meta.url);
  for (const f of ['wing.png', 'wingF.png', 'bodyNW.png', 'wings.json']) expect(await Bun.file(new URL(f, root)).exists()).toBe(true);
  expect(WNG.S).toBeGreaterThan(1); expect(WNG.bodyNW).toEqual({ w: RIG.body.w, h: RIG.body.h });
  for (const k of ['wing', 'wingF']) { expect(WNG[k].pivot[0]).toBeGreaterThan(0); expect(WNG[k].pivot[0]).toBeLessThan(WNG[k].w); expect(WNG[k].pivot[1]).toBeLessThan(WNG[k].h); }
});
test('dragon flags: fly and fire on, only the dragon; the rawr clip is the dragon_e voice', () => {
  expect(PETS.dragon.fly).toBe(true); expect(PETS.dragon.fire).toBe(true);
  expect(PETS.cat.fly).toBeUndefined(); expect(PETS.panda.fly).toBeUndefined(); expect(PETS.cat.fire).toBeUndefined(); expect(PETS.panda.fire).toBeUndefined();
  expect(meowPool('rawr', ['a', 'e', 'f'])).toEqual(['e']); expect(meowPool('rawr', ['a'])).toEqual([]);
  expect(PETS.dragon.sounds.clips.e).toBe('dragon_e');
});
test('framerate: a flying or fire-breathing pet, or live flames, is never still', () => {
  const c = { vx: 0, vy: 0, z: 0 }, ball = { speed: 0, drag: false }, laser = { on: false }, fx = { list: [] };
  expect(isStill(c, fx, ball, laser, false)).toBe(true); expect(isStill(c, fx, ball, laser, true)).toBe(false);
  for (const st of ['fly', 'fire']) expect(isStill({ ...c, state: st }, fx, ball, laser)).toBe(false);
});

// ---- review fixes: window landing, stale fire, a hover spot that moves (needs the live modules: fake g, real Cat and setState)
globalThis.window ??= {};
const { Cat } = await import('../src/cat.js');
const { setState, margin, addStates } = await import('../src/behaviors.js');
const { setWindow, rideStep } = await import('../src/ride.js');
const { finish, fixLand, FLYSTATE } = await import('../src/fly.js');
const { winBox } = await import('../src/surfaces.js');
const { FIRESTATE } = await import('../src/dragonfire.js');
addStates(FLYSTATE); addStates(FIRESTATE);
function world() {
  const stats = { mood: 80, energy: 100, hunger: 80, appetite: 0 }, c = new Cat(stats, 400);
  const g = { W: 960, H: 520, gy: 500, P: 2, cssU: 0.5, time: 10, winAt: 10, desktop: true, debug: false, icons: [], sprites: { sit: { h: 198, w: 168 } }, laser: { on: false }, audio: { chirp() {}, thud() {}, meow() {} }, fx: { dust() {}, emit() {} }, cat: c, bowl: null };
  c.ku = 0.16; c.sc = 0.32; c.y = 200; c.perch = null; c.cd.sleep = 999;
  setWindow(g, { id: 'w1', x: 600, y: 400, w: 800, h: 400 }); // CSS px -> l 300, t 200, r 700
  return { g, c };
}
test('fly: landing on a window top gives the perch its offset; the ride follows without NaN and keeps her on the window', () => {
  const { g, c } = world(), w = g.win, ref = winBox(w, margin(g), g.W);
  expect(ref.off).toBeUndefined(); g.winOk = w;
  c.x = 450; c.y = w.t; c.fly = { land: { s: { kind: 'win', ref, id: w.id }, x: 450, y: w.t }, then: null, ph: 'touch' };
  finish(g, c, c.fly);
  expect(c.perch).toBe(ref); expect(ref.off).toBe(150); expect(ref.dropped).toBe(false);
  rideStep(g, 1 / 60); expect(Number.isFinite(c.x)).toBe(true); expect(c.x).toBeGreaterThan(w.l); expect(c.x).toBeLessThan(w.r);
  w.l += 100; w.r += 100; g.winAt = g.time; rideStep(g, 1); // the window moves: she follows
  expect(Number.isFinite(c.x)).toBe(true); expect(c.x).toBeGreaterThan(500);
  const ref2 = winBox(w, margin(g), g.W); c.perch = ref2; c.x = 500; delete ref2.off; rideStep(g, 1 / 60); // a perch without off (any path): hardened, still finite
  expect(Number.isFinite(c.x)).toBe(true); expect(ref2.off).toBe(500 - w.l);
});
test('fire: anything that starts after a fire (a click, a drag, a landing) clears c.fi; the fire state keeps it', () => {
  const { g, c } = world(); c.perch = null; c.y = 500;
  c.fi = { t: 0 }; setState(g, 'fire'); expect(c.fi.t).toBe(0); expect(c.fi.spits).toBeDefined(); // the fire state starts its own
  setState(g, 'sit'); expect(c.fi).toBeNull();
  c.fi = { t: 1 }; setState(g, 'carry', { off: { x: 0, y: 0 } }); expect(c.fi).toBeNull();
});
test('fly: the hover spot is re-clamped after a resize, a closed window sends her to the floor, a moved window moves the spot', () => {
  const { g, c } = world(), w = g.win, S = [{ id: 'floor', kind: 'floor', y: 500, l: 20, r: 940, ref: null }], ref = winBox(w, margin(g), g.W);
  g.winOk = w; g.sfc = { t: g.time, i: g.icons, w: g.winOk, h: g.house, list: S };
  const F = { land: { s: { kind: 'win', id: w.id, ref }, x: 5000, y: 9999 } };
  fixLand(g, c, F); expect(F.land.x).toBeLessThanOrEqual(w.r); expect(F.land.y).toBe(w.t);
  w.t = 260; fixLand(g, c, F); expect(F.land.y).toBe(260); // the window moved down
  g.win = null; g.winOk = null; fixLand(g, c, F); expect(F.land.s.kind).toBe('floor'); expect(F.land.y).toBe(500); expect(F.land.s.ref).toBeNull();
  g.W = 600; g.gy = 400; const G = { land: { s: S[0], x: 940, y: 500 } }; fixLand(g, c, G);
  expect(G.land.x).toBeLessThanOrEqual(600 - margin(g)); expect(G.land.y).toBe(400);
});
test('fly: the drop watchdog sets her down after 8 s even when the spot is out of reach', () => {
  const { g, c } = world(); g.sprites.jump = { anim: { fps: 8 } }; g.sprites.rig = { fly: {} }; c.y = g.gy;
  const F = { ph: 'drop', land: { s: { kind: 'floor', ref: null }, x: 400, y: 500 }, y: 300, vy: 0, p: 0, unfold: 1, tuck: 0, age: 0, hz: 5 };
  c.fly = F; c.state = 'fly'; c.x = 100; c.z = 200; c.t = 9; // far from the spot, 9 s in the drop phase
  FLYSTATE.update.fly(g, c, 1 / 60);
  expect(F.ph).toBe('touch'); expect(c.z).toBe(0); expect(c.x).toBe(400); expect(c.y).toBe(500);
});
