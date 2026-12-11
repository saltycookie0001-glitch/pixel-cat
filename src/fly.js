// The dragon flies by itself now and then (pets.js flag fly): turn, crouch (jump frame), take off (the wings unfold and flap), cruise along a smooth path across the screen
// (up to 60 % of its height), land on the floor, an icon, a window top or the castle roof (surfaces.js; landing = jump frames), then sit. State 'fly'. Drawn by flyrig.js.
// Position: c.x / c.vx as usual; c.y = the floor line (the shadow), c.z = height of the feet above it (behaviors.js leaves a flying pet's z alone: c.fly is set).
// Interrupts: setState lands first (flyIntercept), then runs the wanted state; a drag picks it up where it hangs (carry.js); a click, hunger, a tired pet or a bowl land it.
import { clamp, rand, sgn, approach } from './util.js';
import { setState, notice, margin } from './behaviors.js';
import { surfacesOf, floorMin, project } from './legs.js';
import { onIcon } from './roam.js';
import { turnTo } from './turning.js';
import { PET } from './pets.js';
import { HUNGRY } from './rhythm.js';
import { ANIM } from './cat.js';
import { planFlight, flapAngle, WING } from './flyplan.js';
import { fireReady, fireStep, startFire } from './dragonfire.js';

const FLY = { first: [60, 150], cooldown: [180, 360], crouch: 0.45, rise: 0.6, unfold: 0.3, speed: [85, 115], accel: 100, climb: 55, hover: 3.6, max: 55, touch: 0.25, dropMax: 8 };

export const flyOk = (g, c) => !!(PET.fly && g.desktop && !g.boost && g.sprites.rig?.fly && g.sprites.jump?.anim && !c.inHouse && !c.cl && !c.fly && c.state !== 'carry');

// brain.js score: rare (cooldown 3 to 6 min), never when tired, hungry or a bowl waits. The first one comes 1 to 2.5 minutes after the start.
export function flyScore(g, c, T) {
  if (!flyOk(g, c)) return 0;
  if (c.cd.fly === undefined) { c.cd.fly = rand(...FLY.first); return 0; }
  const s = c.stats;
  if (c.cd.fly > 0 || s.energy < 30 || s.hunger < 25 || s.appetite >= HUNGRY || g.bowl) return 0;
  return 55 + T.playful * 20;
}

export function goFly(g, c, plan) {
  if (!flyOk(g, c) || c.state === 'fly') return false;
  c.cd.fly = rand(...FLY.cooldown);
  plan ||= planFlight({ W: g.W, gy: g.gy, m: margin(g), minY: floorMin(g), x: c.x, S: surfacesOf(g) });
  setState(g, 'fly', { plan });
  return true;
}

const ENTER = {}, UPDATE = {};
ENTER.fly = (g, c, o) => {
  c.fly = { ph: 'prep', plan: o.plan, i: 0, y: c.y - c.z, vy: 0, p: 0, hz: rand(4.6, 5.6), unfold: 0, tuck: 0, speed: rand(...FLY.speed), age: 0, then: null, land: null, dir0: sgn(o.plan.pts[0].x - c.x) || c.face };
  const q = c.fly.plan.pts[0]; q.y = Math.max(floorMin(g) + 4, Math.min(q.y, c.fly.y + 40)); // taking off from a high perch: no dive to the cruise height at first
  c.vx = c.vy = 0; c.fi = c.fp = null; c.pose = 'jump'; c.hold = [0, 0]; c.fly.pose0 = 'jump'; // crouch frame, held
};

// ---- the ways out (called by behaviors.js setState while c.fly is set) ----
function beginLand(g, c, F, then) { // the nearest surface below, straight down
  if (then !== undefined) F.then = then;
  if (F.ph === 'drop') return;
  const s = project(surfacesOf(g), c.x, F.y, { tol: 0, strict: true });
  F.land = { s, x: clamp(c.x, s.l, s.r), y: s.y }; F.ph = 'drop'; c.t = 0;
}
export function flyIntercept(g, c, name, o) {
  const F = c.fly;
  if (name === 'carry' || F.ph === 'prep' || F.ph === 'touch') { // dragged, or still on the ground: nothing to land
    if (F.ph === 'touch') c.perch = F.land.s.ref;
    c.fly = null; c.fp = null; return false;
  }
  beginLand(g, c, F, () => setState(g, name, o));
  return true;
}

function launch(g, c, F) {
  Object.assign(F, { ph: 'rise', y: c.y - c.z });
  c.y = g.gy; c.z = c.y - F.y; c.perch = null; c.t = 0; c.hold = null; c.ox = 0; c.pose = 'fly'; c.fp = { unfold: 0, tuck: 0 }; F.vy = -60; c.vx = c.face * 12;
  c.squashY(1 + ANIM.leapStretch); g.audio.chirp(); g.fx.dust(c.x - 7, F.y, 2); g.fx.dust(c.x + 7, F.y, 2);
}

// Steers towards (tx, ty): speed limited, smooth. slow = brake on arrival. A pet that must turn brakes first and flips once nearly stopped (a quick flip).
function steer(g, c, F, dt, tx, ty, speed, slow) {
  const dx = tx - c.x, dir = sgn(dx);
  const want = Math.abs(dx) < 2 ? 0 : dir * (slow ? clamp(Math.abs(dx) * 1.5, 8, speed) : speed);
  if (dir && dir !== c.face && Math.abs(c.vx) < 14) { c.face = dir; c.squash(0.9, 1.04); }
  c.vx = approach(c.vx, want, FLY.accel * dt);
  F.vy = approach(F.vy, clamp((ty - F.y) * 1.6, -FLY.climb, FLY.climb * 0.8), 130 * dt);
}

function touch(g, c, F) {
  const L = F.land, ja = g.sprites.jump.anim;
  Object.assign(c, { x: L.x, y: L.y, z: 0, vx: 0, vy: 0, vz: 0, bobY: 0, pose: 'jump', _lp: 'jump', ox: 0 }); c.t = 0; F.ph = 'touch'; c.fp = null; c.hold = null; // _lp: no pose-swap reset of the landing frame
  c.animT = 3.5 / ja.fps; // landing frame: front paws first
  c.squashY(1 - ANIM.landSquash[1]); g.fx.dust(c.x - 7, c.y, 2); g.fx.dust(c.x + 7, c.y, 2); g.audio.thud(80);
}

// The spot can move or vanish while she hovers over it: a window may be dragged or closed, the screen may resize (never hover forever).
export function fixLand(g, c, F) {
  let L = F.land;
  const m = margin(g), w = g.win;
  if (L.s.kind === 'win' && !(w && w.id === L.s.id && g.winOk === w)) F.land = L = { s: surfacesOf(g)[0], x: L.x, y: g.gy }; // the window is gone: the floor
  if (L.s.kind === 'win') { L.x = clamp(L.x, Math.max(w.l, m) + 14, Math.min(w.r, g.W - m) - 14); L.y = w.t; }
  L.x = clamp(L.x, m, g.W - m); L.y = L.s.kind === 'floor' ? g.gy : Math.min(L.y, g.gy);
}

export function finish(g, c, F) {
  c.perch = F.land.s.ref; c.fly = null; c.fp = null; c.stats.mood = Math.min(100, c.stats.mood + 2);
  if (c.perch?.win && g.win && g.win.id === c.perch.id) { c.perch.off = c.x - g.win.l; c.perch.dropped = false; } // a window perch needs its offset (ride.js onWindow)
  if (F.then) F.then();
  else if (F.land.s.kind === 'floor') { setState(g, 'sit'); c.dur = rand(2, 4); }
  else onIcon(g, c);
}

UPDATE.fly = (g, c, dt) => {
  const F = c.fly, s = c.stats;
  if (!F) return setState(g, 'sit');
  if (F.ph === 'prep') {
    c.vx = 0;
    const tn = turnTo(g, c, dt, F.dir0); // standing and facing away: turn first
    if (tn) { c.pose = tn === 'turn' ? 'turn' : F.pose0; c.t = 0; c.ox = 0; return; }
    if (c.pose === 'turn') c.pose = F.pose0;
    c.ox = Math.sin(c.t * 60) * 0.7 * Math.min(1, c.t / 0.15);
    c.squashY(1 - 0.08 * Math.sin(Math.min(1, c.t / FLY.crouch) * Math.PI / 2));
    if (c.t >= FLY.crouch) launch(g, c, F);
    return;
  }
  if (F.ph === 'touch') { c.vx = 0; if (c.t >= FLY.touch) finish(g, c, F); return; }
  F.age += dt; s.energy = Math.max(0, s.energy - 0.8 * dt);
  const air = F.ph === 'rise' || F.ph === 'cruise' || F.ph === 'approach';
  if (air && F.ph !== 'rise') { // interrupts: a bowl, the ball or the laser (notice), a click, hunger, tiredness, too long in the air
    if (notice(g, c)) return;
    if (c.clicks.some((t) => g.time - t < 0.08) || s.energy < 20 || s.hunger < 25 || s.appetite >= HUNGRY || F.age > FLY.max) beginLand(g, c, F, null);
  }
  let hz = F.hz, tx = c.x, ty = F.y, slow = false;
  const slowFire = c.fi && F.ph === 'cruise' ? 0.35 : 1; // hovers while it breathes
  if (F.ph === 'rise') {
    hz = 7.5; F.unfold = Math.min(1, c.t / FLY.unfold); F.tuck = approach(F.tuck, 1, 4 * dt);
    const q = F.plan.pts[0]; tx = q.x; ty = q.y;
    if (c.t >= FLY.rise) { F.ph = 'cruise'; c.t = 0; }
  } else if (F.ph === 'cruise') {
    const q = F.plan.pts[F.i]; tx = q.x; ty = q.y;
    if (Math.abs(tx - c.x) < 28 && Math.abs(ty - F.y) < 30 && ++F.i >= F.plan.pts.length) { F.ph = 'approach'; c.t = 0; }
    if (!c.fi && F.age > 4 && c.cd.fire <= 0 && fireReady(g, c) && Math.random() < 0.5 * dt) startFire(g, c, true); // breathes now and then on the way
  } else if (F.ph === 'approach') {
    const L = F.plan.land; tx = L.x; ty = Math.max(L.y - 34, floorMin(g) + 4); slow = true; F.land = L;
    F.tuck = approach(F.tuck, 0.3, 1.2 * dt);
    if (Math.abs(tx - c.x) < 4 && Math.abs(ty - F.y) < 8) { F.ph = 'drop'; c.t = 0; }
  }
  if (F.ph === 'drop') { // hover down onto the spot: wings wide, legs out, nose up
    fixLand(g, c, F); if (c.t > FLY.dropMax) return touch(g, c, F); // watchdog: the spot never moves her in 8 s? set her down
    hz = FLY.hover; F.tuck = approach(F.tuck, 0.1, 1.5 * dt);
    c.vx = approach(c.vx, clamp((F.land.x - c.x) * 2, -25, 25), 120 * dt);
    if (c.vx && sgn(c.vx) !== c.face && Math.abs(F.land.x - c.x) > 6) { c.face = sgn(c.vx); c.squash(0.9, 1.04); }
    const d = F.land.y - F.y; // far above the spot (a click or a bowl): descend faster, slow down for the last stretch
    F.vy = approach(F.vy, clamp(d * 1.6 + 12, 12, Math.min(110, 42 + Math.max(0, d - 60) * 0.9)), 140 * dt);
  } else steer(g, c, F, dt, tx, ty, F.speed * slowFire, slow);
  F.y = clamp(F.y + F.vy * dt, floorMin(g) + 4, g.gy - 0.5); F.p += hz * dt;
  if (F.ph === 'drop' && F.y >= F.land.y - 0.6 && Math.abs(F.land.x - c.x) < 3) return touch(g, c, F);
  c.y = g.gy; c.z = c.y - F.y; c.bobY = -Math.sin(F.p * 2 * Math.PI + 0.8) * 1.0 + Math.sin(c.time * 1.9) * 1.4 * (F.ph === 'drop' ? 0 : 1);
  const pitch = clamp(F.vy * 0.2, -12, 12) - (F.ph === 'drop' ? 9 : 3), amp = WING.amp;
  c.fp = { pitch, flap: flapAngle(F.p, amp), flapF: flapAngle(F.p - 0.12, amp * 0.92), unfold: F.unfold, tuck: F.tuck, head: -pitch * 0.45, tail: (-34 + Math.sin(c.time * 3.1) * 8) * F.unfold };
  if (c.fi && !fireStep(g, c, dt)) c.fi = null;
};

export const FLYSTATE = { enter: ENTER, update: UPDATE, pose: { fly: 'sit' } };
