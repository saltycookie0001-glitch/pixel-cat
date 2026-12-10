// Cat state machine core. States: sit walk(goal) groom stretch sleep pounce scared eat pet grumpy annoyed
// + ball states (ballplay.js: look stalk crouch bat). Decisions live in brain.js.
import { clamp, rand, chance, sgn, approach } from './util.js';
import { ANIM } from './cat.js';
import { reactToPet } from './reactions.js';
import { decide, hungerSignal, reactCursor } from './brain.js';
import { animDur } from './anim.js';
import { BALL_ENTER, BALL_UPDATE, ballNotice, strike } from './ballplay.js';
import { floorMin, descend, canPerch, roamPoint, abortHop } from './roam.js';
import { houseWindow, exitHouse } from './house.js';
import { noseOff, startEat, eatPose } from './eating.js';
import { turnTo } from './turning.js';
import { gaitPose } from './gait.js';

export const GRAV = 520;
const STRIDE = 0.8, DEPTH = 0.6; // STRIDE: fraction of sprite width covered per walk cycle; DEPTH: up/down the screen is foreshortened, so it moves slower
const WALK = { accel: 110, brake: 260, slowT: 0.45, minSpeed: 9, wind: [0.4, 0.8] }; // ease in/out: accel/brake in units/s^2, start slowing slowT s before the target
const POSE = { sit: 'sit', walk: 'walk', groom: 'groom', stretch: 'stretch', sleep: 'sleep', pounce: 'pounce', scared: 'scared',
  eat: 'sit', pet: 'sit', grumpy: 'sit', annoyed: 'sit', look: 'sit', stalk: 'walk', crouch: 'sit', bat: 'play' }; // crouch/windup use the low sit pose (the pounce sprite is a mid-air leap)
const BUSY = new Set(['pounce', 'bat', 'crouch', 'pet', 'eat', 'scared', 'grumpy', 'annoyed', 'hop', 'climb', 'rummage', 'enter', 'chore']);
const ENTER = { ...BALL_ENTER }, UPDATE = { ...BALL_UPDATE };
export const margin = (g) => (g.desktop ? 20 : clamp(g.W * 0.07, 14, 24)); // desktop: half a wide pose + edge room

// roam.js registers the desktop-only states (hop, rummage) here (a direct import would be a load-order cycle).
export function addStates(s) { Object.assign(ENTER, s.enter); Object.assign(UPDATE, s.update); Object.assign(POSE, s.pose); }

export function setState(g, name, o = {}) {
  const c = g.cat;
  if (c.state === 'hop' && name !== 'hop' && c.hop && c.hop.wind === undefined && !c.hop.done) return abortHop(g, c, () => setState(g, name, o)); // in the air: land first
  if (c.perch && !canPerch(name)) return descend(g, c, () => setState(g, name, o)); // hop off the icon first
  if (c.inHouse && name !== 'sleep' && name !== 'enter') exitHouse(g, c); // woke up inside: step out of the door
  if (g.debug) console.debug('[cat] t=' + g.time.toFixed(0) + ' ' + c.state + '->' + name + (o.goal ? '(' + o.goal.kind + ')' : '') + ' E' + c.stats.energy.toFixed(0) + ' H' + c.stats.hunger.toFixed(0) + ' M' + c.stats.mood.toFixed(0) + ' x' + c.x.toFixed(0));
  if (c.state === 'sleep' && name !== 'sleep') c.purring = false;
  c.state = name; c.t = 0; c.pose = POSE[name]; c.goal = o.goal || null; c.ox = 0; c.bobY = 0; c.turnWait = 0; c.vy = 0; c.gait = c.pin = null; c.gmv = c.gmv && name === 'walk';
  c.synth = {}; c.hold = null; c.ev = []; c.evNext = [];
  ENTER[name]?.(g, c, o);
}

export const isActive = (c) => ['pounce', 'bat', 'crouch', 'stalk'].includes(c.state) ||
  (c.state === 'walk' && c.goal && (c.goal.kind === 'laser' || c.goal.busy));

export function driftStats(s, active, sleeping, dt) {
  s.hunger = clamp(s.hunger - (sleeping ? 0.1 : 0.26) * dt, 0, 100);
  s.energy = clamp(s.energy + (sleeping ? 2.2 : -0.2 - (active ? 0.5 : 0)) * dt, 0, 100);
  const target = 55 + (s.hunger > 60 ? 10 : 0) + (s.energy > 60 ? 8 : 0) - (s.hunger < 25 ? 35 : 0) - (s.energy < 15 ? 20 : 0);
  s.mood = clamp(s.mood + (target - s.mood) * Math.min(1, 0.025 * dt), 0, 100);
}

export function updateCat(g, dt) {
  const c = g.cat;
  c.t += dt; c.time += dt;
  for (const k in c.cd) c.cd[k] = Math.max(0, c.cd[k] - dt);
  if (c.state !== 'pet') c.petM = Math.max(0, c.petM - 0.5 * dt);
  c.nextFrame(); c.pollSynth(); c.animTick(dt);
  reactToPet(g, dt);
  UPDATE[c.state](g, c, dt);
  c.idle = BUSY.has(c.state) || isActive(c) ? 0 : c.idle + dt;
  c.purring = c.state === 'pet' || (c.state === 'sleep' && g.petting) || g.time < (c.purrUntil ?? 0);
  if (c.z > 0 || c.vz > 0) { // vertical motion + landing
    c.vz -= GRAV * dt; c.z += c.vz * dt;
    if (c.z <= 0) land(g, c, -c.vz);
  }
  if (!Number.isFinite(c.x) || !Number.isFinite(c.vx)) { c.x = g.W / 2; c.vx = 0; } // guard
  c.x = clamp(c.x + c.vx * dt, margin(g), g.W - margin(g));
  if (g.desktop) { // free 2D roaming: y is the ground line under the cat (z is the jump height above it)
    if (!Number.isFinite(c.y)) c.y = g.gy;
    c.y = clamp(c.y + c.vy * dt, floorMin(g), g.gy);
  }
  separateBall(g, c, dt);
  c.fade = approach(c.fade, c.inHouse ? 0 : 1, 3 * dt);
  c.springs(dt);
}

function land(g, c, v) {
  c.z = 0; c.vz = 0; c.landed = true; c.emit('land');
  c.squashY(1 - clamp((v / 260) * ANIM.landSquash[1], ANIM.landSquash[0], ANIM.landSquash[1]));
  g.fx.dust(c.x - 7, c.y, 2); g.fx.dust(c.x + 7, c.y, 2);
  if (v > 120) g.audio.thud(v * 0.6);
}

// The cat's body never overlaps a ball on the ground: a ball under it is shoved out sideways (it rolls away).
function separateBall(g, c, dt) {
  const b = g.ball, min = g.sprites.sit.w * c.ku * 0.3, d = b.x - c.x;
  if (b.drag || c.z > 6 || Math.abs(d) >= min || b.y < g.gy + g.groundOff - b.r - 8 || Math.abs(c.y - g.gy) > 8 || c.inHouse) return; // only a cat on the ball's floor line
  b.vx += (sgn(d) || -c.face) * ((min - Math.abs(d)) * 12 + 40) * dt;
}

const watchDir = (g, c) => { // which way a moving ball / the laser is (0 = nothing to look at)
  const b = g.ball, tgt = g.laser.on && g.laser.vis ? g.laser.x : b.drag || b.speed > 30 ? b.x : null;
  return tgt !== null && Math.abs(tgt - c.x) > 14 ? sgn(tgt - c.x) : 0;
};

// Interrupts: returns true when it switched state.
export function notice(g, c) {
  const s = c.stats;
  if (c.t < 0.35 || s.energy < 8) return false;
  if (g.laser.on && g.laser.vis && c.cd.laser <= 0) { setState(g, 'walk', { goal: { kind: 'laser' } }); c.chaseT = 0; return true; }
  if (ballNotice(g, c)) return true;
  if (g.bowl && g.bowl.food > 0 && s.hunger < 92) { setState(g, 'walk', { goal: { kind: 'bowl' } }); return true; }
  return false;
}

export function wander(g, c) {
  if (g.desktop) return setState(g, 'walk', { goal: { kind: 'point', ...roamPoint(g, c) } });
  const m = margin(g);
  let d = rand(40, g.W * 0.45) * (chance(0.5) ? 1 : -1);
  if (c.x + d < m || c.x + d > g.W - m) d = -d;
  setState(g, 'walk', { goal: { kind: 'point', x: clamp(c.x + d, m, g.W - m) } });
}

export function goSleep(g, c) {
  if (!g.desktop && chance(0.5) && Math.abs(g.scene.spotX - c.x) > 20) setState(g, 'walk', { goal: { kind: 'point', x: g.scene.spotX, then: 'sleep' } });
  else setState(g, 'sleep');
}

ENTER.sit = (g, c) => {
  c.vx = 0; c.dur = rand(2, 5);
  if (g.sprites.backsit?.anim && c.time - (c.lastBack ?? -99) < 1 && chance(0.6)) c.pose = 'backsit'; // just walked away: sit seen from behind
};
ENTER.groom = (g, c) => { c.vx = 0; c.dur = rand(3, 5.5); c.stats.mood = Math.min(100, c.stats.mood + 2); };
ENTER.stretch = (g, c) => { c.vx = 0; c.dur = (animDur(g.sprites, 'stretch') || 2.1) + 0.3; g.audio.blip(330, 0.3, 0.1); };
ENTER.sleep = (g, c) => { c.vx = 0; c.zT = 0.5; c.sleepMin = rand(45, 60); c.plays = 0; };
ENTER.eat = (g, c) => { c.vx = 0; c.dur = 4.2; c.munchT = 0; if (g.bowl) startEat(g, c, g.bowl.x); }; // sniff, eat/chew loop, lick, content (eating.js)
ENTER.grumpy = (g, c) => {
  c.vx = 0; c.cd.sleep = 60; c.dur = 2.2; c.stats.mood = Math.max(0, c.stats.mood - 8);
  g.audio.meow({ kind: 'angry' });
  g.fx.emit('anger', c.x + 8, c.box(g.sprites, c.y).t + 2, { life: 1.8 });
};
ENTER.annoyed = (g, c) => { // no facing change: petting must never turn the cat
  c.vx = 0; c.dur = 1.1; c.cd.pet = 10; c.stats.mood = Math.max(0, c.stats.mood - 6);
  g.audio.meow({ kind: 'angry' });
  g.fx.emit('anger', c.x, c.box(g.sprites, c.y).t, { life: 1.4 });
};
ENTER.scared = (g, c) => {
  c.dur = 1.5; c.vz = 150; c.vx = -sgn((g.pointer?.x ?? c.x - 1) - c.x || 1) * 50; c.cd.scared = 4;
  c.squash(0.8, 1.3); g.audio.hiss(); c.stats.mood = Math.max(0, c.stats.mood - 4);
};
ENTER.pounce = (g, c, o) => {
  c.tx = o.tx; c.kind = o.kind || 'laser'; c.phase2 = 'wind'; c.vx = 0; c.landed = false;
  c.face = sgn(o.tx - c.x) || c.face;
  c.pose = g.sprites.pounce?.anim?.events.leap !== undefined ? 'pounce' : 'sit'; // animated pounce includes its own crouch
  const pa = g.sprites.pounce?.anim, wind = Math.max(0.001, o.wind ?? rand(...WALK.wind)); // anticipation: crouch + butt wiggle, randomized
  if (pa && pa.events.leap !== undefined) { c.hold = [1, 2]; c.synth.coil = wind; } // frames 0-2 = crouch + wiggle loop; then 'coil' -> animation plays on to its own leap event
  else c.expect('leap', wind); // static fallback
};
ENTER.walk = (g, c) => { c.pose = c.spd() > 6 ? 'walk' : 'sit'; }; // never start on a standing walk pose
ENTER.pet = (g, c) => { c.vx = 0; c.petGap = 0; c.heartT = 0; };

UPDATE.sit = (g, c, dt) => {
  c.vx = 0;
  if (notice(g, c)) return;
  const tn = turnTo(g, c, dt, watchDir(g, c)); // looks at the ball / laser: turn frames, not a snap
  if (tn === 'turn') c.pose = 'turn'; else if (c.pose === 'turn') c.pose = 'sit';
  if (tn) return;
  hungerSignal(g, c);
  if (c.t > 0.8) reactCursor(g, c, dt);
  if (c.t > c.dur) decide(g, c);
};
UPDATE.groom = (g, c) => { c.vx = 0; if (notice(g, c)) return; if (c.t > c.dur) decide(g, c); };
UPDATE.stretch = (g, c) => {
  c.vx = 0;
  if (c.t > c.dur) { if (c.greet) { c.greet = false; g.audio.meow({ kind: 'soft' }); } setState(g, 'sit'); } // greeting after waking up
};
UPDATE.sleep = (g, c, dt) => {
  c.vx = 0; c.zT -= dt;
  if (c.zT <= 0) {
    c.zT = 1.4; const b = c.box(g.sprites, c.y), w = c.inHouse && houseWindow(g); // asleep inside: z's float out of the round window
    g.fx.emit('z', w ? w.x : c.x + c.face * 12, w ? w.y : b.t + 4, { life: 2.4 });
  }
  const s = c.stats;
  // Sleep at least ~45-60 s and until mostly rested (energy >= 85); food wakes it; hard cap 150 s. Then a long no-sleep cooldown.
  if ((g.bowl && s.hunger < 70 && c.t > 2) || (c.t > c.sleepMin && s.energy >= 85) || c.t > 150) { c.cd.sleep = rand(60, 100); setState(g, 'stretch'); c.greet = true; }
};
UPDATE.eat = (g, c, dt) => {
  c.vx = 0;
  if (!g.bowl) return setState(g, 'sit');
  c.munchT -= dt;
  if (c.munchT <= 0) { c.munchT = 0.3; g.audio.munch(); if (!c.plan) c.squash(1.03, 0.94); }
  eatPose(g, c);
  c.stats.hunger = Math.min(100, c.stats.hunger + 11 * dt); c.stats.appetite = Math.max(0, c.stats.appetite - 25 * dt); // a full meal ends the real-time hunger
  g.bowl.food = Math.max(0, 1 - c.t / c.dur);
  if (c.t > c.dur) { g.bowl = null; c.lastMeal = g.time; c.stats.mood = Math.min(100, c.stats.mood + 6); setState(g, chance(0.6) ? 'groom' : 'sit'); }
};
UPDATE.pet = (g, c, dt) => { // never touches facing
  c.vx = 0; c.petM += dt;
  if (g.petting) {
    c.petGap = 0; c.heartT -= dt;
    c.stats.mood = Math.min(100, c.stats.mood + 7 * dt);
    if (c.heartT <= 0) { c.heartT = 0.35; g.fx.emit('heart', c.x + rand(-8, 8), c.box(g.sprites, c.y).t + 4); }
  } else if ((c.petGap += dt) > 0.7) setState(g, 'sit');
  if (c.petM > 8) { c.petM = 0; setState(g, 'annoyed'); }
};
UPDATE.grumpy = (g, c) => {
  c.vx = 0; c.ox = Math.sin(c.t * 40) * 0.4;
  if (c.t > c.dur) { c.stats.energy = Math.max(c.stats.energy, 30); setState(g, 'sit'); }
};
UPDATE.annoyed = (g, c) => {
  c.vx = 0;
  if (c.t > c.dur) {
    const m = margin(g);
    let x = c.x + c.face * 100;
    if (x < m + 30 || x > g.W - m - 30) x = c.x - c.face * 100;
    setState(g, 'walk', { goal: { kind: 'point', x: clamp(x, m, g.W - m), speed: 70, busy: true } });
  }
};
UPDATE.scared = (g, c, dt) => {
  if (c.z === 0) c.vx = approach(c.vx, 0, 120 * dt);
  if (c.t > 0.4) c.ox = Math.sin(c.t * 50) * 0.5;
  if (c.t > c.dur) { c.ox = 0; setState(g, 'sit'); }
};

UPDATE.pounce = (g, c, dt) => {
  if (c.phase2 === 'wind') {
    c.vx = 0;
    if (c.took('coil')) { c.hold = null; c.animT = 3 / g.sprites.pounce.anim.fps; c.pose = 'pounce'; }
    if (c.pose === 'sit') { c.ox = Math.sin(c.t * 70) * 0.7; c.sx = 1.08; c.sy = 0.86; } // static fallback: low crouch, butt wiggle
    if (c.took('leap')) {
      c.ox = 0; c.phase2 = 'air'; c.landed = false; c.pose = 'pounce';
      const ev = g.sprites.pounce?.anim?.events, fps = g.sprites.pounce?.anim?.fps;
      const T = ev && ev.land !== undefined && ev.leap !== undefined ? clamp((ev.land - ev.leap) / fps, 0.25, 0.8) : 0.5; // flight time follows the animation
      c.vz = (GRAV * T) / 2; c.vx = clamp(c.tx - c.x, -90, 90) / T;
      c.squashY(1 + ANIM.leapStretch); g.audio.chirp();
    }
  } else if (c.phase2 === 'air') {
    if (c.took('land') && c.landed) { // contact: physical touchdown (the animation's own land event may arrive a frame early)
      c.phase2 = 'rec'; c.t = 0; c.vx = 0;
      if (c.kind === 'ball') { c.hit = strike(g, c, 'pounce'); if (c.hit) c.pose = 'play'; }
      else if (g.laser.on) {
        g.fx.emit('star', g.laser.x - 1, g.laser.y - 1, { life: 0.4 }); g.laser.hit = 0.4;
        c.stats.mood = Math.min(100, c.stats.mood + 2.5); c.stats.energy = Math.max(0, c.stats.energy - 2);
        c.pounces++; if (c.pounces % 5 === 0) c.cd.laser = 4;
      }
    }
  } else if (c.t > 0.45) { c.cd.act = 0.2; if (c.kind === 'ball' && c.plays >= c.playLimit) { c.plays = 0; c.cd.ball = rand(45, 90); } decide(g, c); }
};

// Shared walking: eases speed, pauses ~0.15 s then flips instantly when reversing, drives walk-cycle frames by distance.
// Desktop mode walks in 2D toward (tx, ty); the web room only walks along x (ty is ignored there). Returns true once within `stop` of the target.
export function moveToward(g, c, dt, tx, speed, stop, ty = c.y) {
  tx = clamp(tx, margin(g), g.W - margin(g)); // targets outside the walkable range could never be reached
  ty = g.desktop ? clamp(ty, floorMin(g), g.gy) : c.y;
  const dx = tx - c.x, dy = ty - c.y, dist = Math.hypot(dx, dy), arrived = dist <= stop;
  const depth = g.desktop && g.sprites.backwalk?.anim && g.sprites.frontwalk?.anim, vert = depth && Math.abs(dy) > Math.abs(dx); // mostly up/down the screen: back or front view
  const dir = !vert && Math.abs(dx) > 2 ? sgn(dx) : 0; // vertical-only legs never flip the cat
  const acc = Math.max(WALK.accel, speed * 1.6); // fast runs (zoomies, 165) keep a snappy start
  const v = speed * clamp((dist - stop) / (speed * WALK.slowT), WALK.minSpeed / speed, 1); // decelerate on approach
  let wx = arrived ? 0 : (dx / dist) * v, wy = arrived ? 0 : (dy / dist) * v * DEPTH;
  const tn = turnTo(g, c, dt, arrived ? 0 : dir, speed); // reversing: stop, turn frames (or pause), flip; zoomies flip at once
  if (tn) wx = wy = 0;
  c.vx = approach(c.vx, wx, (Math.abs(wx) > Math.abs(c.vx) ? acc : WALK.brake) * dt); c.vy = approach(c.vy, wy, (Math.abs(wy) > Math.abs(c.vy) ? acc : WALK.brake) * dt); // ease in from rest, brake harder
  const sp = c.spd(), prev = Math.floor(c.phase);
  c.phase += sp * dt * 0.09;
  const fast = sp > 60, wk = g.sprites.walk;
  const run = g.sprites.run?.anim ? g.sprites.run : null;
  const back = c.pose === 'backwalk' || c.pose === 'frontwalk';
  if (c.pose === 'walk' || c.pose === 'run' || back) c.stride += (sp * dt) / ((c.pose === 'run' ? run.w : wk.w) * STRIDE * (back ? DEPTH : 1) * c.ku); // distance-driven: one cycle = STRIDE body lengths (shorter on screen up/down)
  c.bobY = -Math.abs(Math.sin(c.phase * Math.PI)) * (fast ? 2.4 : 1.4) * (wk.frames || run ? 0.25 : 1);
  if (back) c.bobY = (-1.5 / g.P) * Math.abs(Math.sin(2 * Math.PI * (c.stride - 0.125))); // body lifts on the passing frames, two steps per cycle
  if (fast && Math.floor(c.phase) !== prev) g.fx.dust(c.x - c.face * 8, c.y, 1);
  // hysteresis: no walk/sit/run flicker. Run frames are used for fast chases and zoomies.
  const was = c.pose, mv = !arrived && was === 'turn'; // a finished turn walks on at once: no sit frame
  c.pose = run && sp > (c.pose === 'run' ? 70 : 90) ? 'run' : mv || sp > (c.pose === 'walk' || c.pose === 'run' || back ? 2.5 : 6) ? 'walk' : 'sit';
  if (c.pose === 'walk' && depth && Math.abs(dy) > Math.abs(dx) * (back ? 0.8 : 1.1)) c.pose = dy < 0 ? 'backwalk' : 'frontwalk'; // up the screen = moving away
  if (c.pose === 'backwalk') c.lastBack = c.time;
  c.pose = gaitPose(c, dt, was, c.pose); // sit <-> walk lead from stand frames
  if (tn === 'turn') { c.pose = 'turn'; c.pin = null; }
  return arrived && sp < 2.5 && !c.gait; // brake to a stop, show the stand frame, then sit
}

UPDATE.walk = (g, c, dt) => {
  const goal = c.goal || { kind: 'point', x: c.x }, s = c.stats;
  const mood = 0.75 + s.mood / 400;
  if (c.t > (goal.max ?? 20) && (goal.kind === 'point' || goal.kind === 'bowl')) return setState(g, 'sit'); // never walk forever
  let tx = c.x, ty = c.y, speed = 34 * mood, stop = 3;
  if (goal.kind === 'point') {
    tx = goal.x; ty = goal.y ?? c.y; speed = (goal.speed || 34) * mood; stop = goal.stop ?? 3;
    if (!goal.then && !goal.busy && notice(g, c)) return;
    hungerSignal(g, c);
  } else if (goal.kind === 'bowl') {
    if (!g.bowl || g.bowl.food <= 0) return setState(g, 'sit');
    tx = g.bowl.x - (sgn(g.bowl.x - c.x) || 1) * (noseOff(g, c) ?? 14); ty = g.gy; speed = 55; stop = 2; // nose over the bowl
  } else if (goal.kind === 'laser') {
    if (!g.laser.on || !g.laser.vis || s.energy < 6) return setState(g, 'sit');
    c.chaseT += dt; tx = g.laser.x; ty = g.laser.y + 1;
    const d = g.desktop ? Math.hypot(tx - c.x, clamp(ty, floorMin(g), g.gy) - c.y) : Math.abs(tx - c.x);
    speed = d > 60 ? 95 : d > 20 ? 62 : 40; stop = 8;
    if (c.chaseT > 30) { c.cd.laser = 6; return setState(g, 'sit'); }
    if (d < 22 && c.cd.act <= 0 && c.t > 0.2) return setState(g, 'pounce', { tx, kind: 'laser' });
  }
  if (moveToward(g, c, dt, tx, speed, stop, ty)) {
    goal.cb?.();
    if (goal.queue?.length) setState(g, 'walk', { goal: { ...goal, x: goal.queue.shift() } });
    else if (goal.next) goal.next(g, c); // e.g. climb: continue with a hop
    else if (goal.kind === 'point') setState(g, goal.then || 'sit');
    else if (goal.kind === 'bowl') { c.face = sgn(g.bowl.x - c.x) || c.face; setState(g, 'eat'); }
  }
};
