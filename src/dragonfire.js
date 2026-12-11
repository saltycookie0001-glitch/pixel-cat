// The dragon breathes fire by itself (pets.js flag fire): on the ground (state 'fire') or while it flies (fly.js calls startFire / fireStep). Awake and happy only,
// every 2 to 5 minutes. The flame art and particles live in flame.js; the timeline (wind-up, 1.2 s breath, 0 to 3 fireballs) in flyplan.js.
// The flames are only drawn: they are no hit target, so clicks go through them.
import { rand, chance } from './util.js';
import { setState } from './behaviors.js';
import { HUNGRY } from './rhythm.js';
import { PET } from './pets.js';
import { createFlames, breathe, spit, update, draw, active } from './flame.js';
import { FIRE, fireEnd, fireHead } from './flyplan.js';
import { mouthRig } from './flyrig.js';

export const initFire = (g) => { if (PET.fire) g.flames = createFlames(); };
export const stepFire = (g, dt) => { if (g.flames) update(g.flames, dt, { w: g.W, h: g.H }); };
export const drawFire = (ctx, g) => { if (g.flames) draw(ctx, g.flames, g.P); };
export const flamesOn = (g) => !!g.flames && active(g.flames);

export const fireArt = (g) => !!(PET.fire && g.desktop && g.flames && g.sprites.rig?.fly);
// Happy and awake: good mood, rested, fed, no bowl waiting, not hungry; not inside the house or on a wall.
export function fireReady(g, c) {
  const s = c.stats;
  return fireArt(g) && !c.fi && !c.inHouse && !c.cl && s.mood >= 60 && s.energy >= 35 && s.hunger >= 25 && s.appetite < HUNGRY && !g.bowl;
}

// brain.js score: rare; the first one comes 1 to 2.5 minutes after the start (the cooldown c.cd.fire counts down in updateCat).
export function fireScore(g, c, T) {
  if (!fireArt(g) || g.boost) return 0;
  if (c.cd.fire === undefined) { c.cd.fire = rand(...FIRE.first); return 0; }
  return c.cd.fire > 0 || !fireReady(g, c) ? 0 : 58 + T.playful * 15;
}

// Snout tip in world units (the pose c.fp is set by the state that is drawing).
export function mouthPos(g, c) {
  const r = g.sprites.rig, [mx, my] = mouthRig(r.meta, r.fly, c.fp), k = c.ku;
  return { x: c.x + (c.ox || 0) + c.face * mx * k, y: c.y - c.z + (c.bobY || 0) + my * k };
}

export function startFire(g, c, air) {
  const spits = chance(0.55) ? 1 + Math.floor(Math.random() * 3) : 0;
  c.fi = { t: 0, air: !!air, spits, spat: 0, head: 0, stream: null, end: fireEnd(spits) };
  c.cd.fire = rand(...FIRE.cooldown);
  c.stats.mood = Math.min(100, c.stats.mood + 1.5);
  g.audio.meow({ kind: 'rawr' }); // the dragon_e rawr clip
}

// Advances the fire (call every step while c.fi): head tilt, the 1.2 s breath at the snout, the fireballs. Returns false once it is over.
export function fireStep(g, c, dt) {
  const f = c.fi;
  if (!f) return false;
  f.t += dt; f.head = fireHead(f.t, f.spits);
  c.fp = { ...c.fp, head: (c.fp?.head || 0) + f.head };
  const m = mouthPos(g, c), s = g.flames;
  if (!f.stream && f.t >= FIRE.wind && f.t < FIRE.wind + 0.2) {
    breathe(s, m.x, m.y, c.face, { dur: FIRE.breath }); f.stream = s.streams[s.streams.length - 1];
    if (!f.air) c.squash(0.97, 1.04);
  }
  if (f.stream) { f.stream.x = m.x; f.stream.y = m.y; } // the flame leaves the mouth wherever it is now
  if (f.spat < f.spits && f.t >= FIRE.spitAt + f.spat * FIRE.gap) { spit(s, m.x, m.y, c.face); f.spat++; if (!f.air) c.squash(0.96, 1.05); }
  if (f.t < f.end) return true;
  c.fi = null;
  return false;
}

// Ground fire (brain action, or the test hook): stand (the flight rig's standing pose, wings folded), rear the head, breathe.
export function goFire(g, c) {
  if (!fireArt(g) || c.fi || c.inHouse || c.state === 'fire' || c.state === 'carry') return false;
  if (c.state === 'fly') { if (c.fly?.ph !== 'cruise') return false; startFire(g, c, true); return true; } // in the air: breathe on the way
  setState(g, 'fire');
  return true;
}

const ENTER = {}, UPDATE = {};
ENTER.fire = (g, c) => { c.vx = c.vy = 0; c.pose = 'fly'; c.fp = { unfold: 0 }; startFire(g, c, false); };
UPDATE.fire = (g, c, dt) => {
  c.vx = 0;
  c.fp = { unfold: 0, pitch: -3 * Math.min(1, c.t / FIRE.wind) };
  if (!fireStep(g, c, dt)) { c.fp = null; setState(g, 'sit'); c.dur = rand(1.5, 3); }
};
export const FIRESTATE = { enter: ENTER, update: UPDATE, pose: { fire: 'sit' } };
