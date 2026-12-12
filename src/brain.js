// Utility-based behaviour brain: needs + persisted personality + short memory + time-of-day routines.
import { clamp, rand, chance } from './util.js';
import { setState, wander, goSleep, margin, notice } from './behaviors.js';
import { startBall } from './ballplay.js';
import { climb, rummage, rummageSpot } from './roam.js';
import { canStand, surfacesOf, project } from './legs.js';
import { homeOk, roofOk, goHome, goRoof, goBowl, goPost, goBowlWait } from './house.js';
import { rideOk, goRide } from './ride.js';
import { stalkScore, goStalk } from './stalkclimb.js';
import { flyScore, goFly } from './fly.js';
import { fireScore, goFire } from './dragonfire.js';
import { giftScore, goGift } from './gift.js';
import { cuddlyTerm } from './life.js';
import { hourNow, sleepNudge, zoomNudge, HUNGRY } from './rhythm.js';

export const newTraits = () => {
  const r = () => +rand(0.15, 0.95).toFixed(2);
  return { playful: r(), lazy: r(), cuddly: r(), curious: r() };
};

const night = (h) => h >= 23 || h < 6;

// A hungry cat with no bowl complains: meow (muted if sound is off) + a small "!" above the head.
export function hungerSignal(g, c) {
  const low = c.stats.hunger < 25;
  if ((!low && c.stats.appetite < HUNGRY) || g.bowl || c.cd.cry > 0) return;
  c.cd.cry = low ? rand(18, 25) : rand(50, 80); // real-time hunger (rhythm.js) complains less often
  g.audio.meow({ kind: 'hungry' });
  g.fx.emit('bang', c.x + 4, c.box(g.sprites, c.y).t + 2, { vy: -6, life: 1.6 });
}

function zoomies(g, c) { // short run burst back and forth across the strip
  const m = margin(g), q = [];
  let x = c.x;
  for (let i = 0; i < 3; i++) { x = x < g.W / 2 ? rand(g.W * 0.65, g.W - m) : rand(m, g.W * 0.35); q.push(clamp(x, m, g.W - m)); }
  c.cd.zoom = rand(300, 600);
  setState(g, 'walk', { goal: { kind: 'point', x: q.shift(), sid: g.desktop ? 'floor' : undefined, speed: 165, queue: q, busy: true } });
}

function approachCursor(g, c, speed, stop, cb) {
  const p = g.pointer, m = margin(g), sid = g.desktop ? project(surfacesOf(g), p.x, p.y).id : undefined; // the surface below the pointer
  setState(g, 'walk', { goal: { kind: 'point', x: clamp(p.x, m, g.W - m), sid, speed, stop, cb } });
}

const seek = (g, c) => {
  c.cd.attn = rand(180, 300);
  g.audio.meow({ kind: 'short' });
  approachCursor(g, c, 48, 30, () => g.audio.meow({ kind: 'short' }));
};
const follow = (g, c) => { c.cd.follow = rand(25, 50); approachCursor(g, c, 26, 40); };

const pointerKnown = (g) => g.pointer && g.time - (g.pointerT ?? -1e9) < 60;
const pointerNear = (g, r) => pointerKnown(g) && (g.desktop ? Math.hypot(g.pointer.x - g.cat.x, g.pointer.y - g.cat.y) : Math.abs(g.pointer.x - g.cat.x)) < r * g.cssU;

// name -> [score(g,c,T,h), run(g,c)]
const ACTIONS = {
  sleep: [(g, c, T, h) => {
    const e = c.stats.energy;
    if (c.cd.sleep > 0 && e >= 5) return 0;
    const need = Math.max(0, 65 - e) * 2.2;
    const bonus = e < 60 ? sleepNudge(h) + (g.time - c.lastMeal < 120 ? 15 : 0) + T.lazy * 15 : 0;
    return need + bonus;
  }, goSleep],
  groom: [(g, c) => 18 + (g.time - c.lastGroom > 240 ? 15 : 0) + (g.time - c.lastMeal < 90 ? 30 : 0), (g, c) => { c.lastGroom = g.time; setState(g, 'groom'); }],
  wander: [(g, c, T) => 22 + T.curious * 30 + (c.stats.hunger < 25 ? 25 : 0) + (c.stats.energy > 60 ? 10 : -10) - T.lazy * 20, wander],
  rest: [(g, c, T) => 20 + T.lazy * 25 + (c.stats.energy < 45 ? 10 : 0), (g, c, T) => { setState(g, 'sit'); c.dur = rand(3, 6 + T.lazy * 5); }],
  stretch: [(g, c) => 6 + (g.time - c.lastStretch > 180 ? 10 : 0), (g, c) => { c.lastStretch = g.time; setState(g, 'stretch'); }],
  playBall: [(g, c, T) => (c.cd.ball > 0 || c.stats.energy < 35 ? 0 : 15 + T.playful * 45 + (100 - c.stats.mood) * 0.1), startBall],
  zoomies: [(g, c, T, h) => (c.cd.zoom > 0 || c.stats.energy < 55 ? 0 : zoomNudge(h) * T.playful * 45), zoomies],
  seekAttention: [(g, c, T) => {
    const quiet = g.time - (g.lastTouch ?? 0);
    return c.cd.attn > 0 || quiet < 150 || !pointerKnown(g) ? 0 : Math.min(70, (quiet - 150) / 2) * (0.4 + T.cuddly + cuddlyTerm(g.aff ?? 50));
  }, seek],
  // Desktop only: hop onto an icon and sit or nap there; rummage through the Recycle Bin.
  climb: [(g, c, T) => (!g.desktop || c.cd.climb > 0 || c.perch || c.stats.energy < 25 || !g.icons.some((i) => canStand(g, i)) ? 0 : 14 + T.curious * 25 + T.playful * 10), climb],
  rummage: [(g, c, T) => (!g.desktop || c.cd.bin > 0 || c.perch || c.stats.energy < 20 || !rummageSpot(g) ? 0 : 10 + T.curious * 30 + (c.stats.hunger < 50 ? 15 : 0)), rummage],
  // Desktop only, with the house: sleep inside, sit on the roof, eat from the bowl, scratch the post.
  home: [(g, c, T, h) => (!homeOk(g) || c.cd.home > 0 || c.perch ? 0 : 6 + Math.max(0, 70 - c.stats.energy) * 0.6 + T.lazy * 10 + (night(h) ? 12 : 0)), goHome],
  roof: [(g, c, T) => (!roofOk(g) || c.cd.house > 0 || c.perch || c.stats.energy < 25 ? 0 : 8 + T.curious * 20 + T.playful * 10), goRoof],
  bowl: [(g, c) => (!homeOk(g) || c.cd.house > 0 || c.perch || c.stats.hunger > 75 ? 0 : 8 + (75 - c.stats.hunger) * 0.5), goBowl],
  // Real-time hunger: stand by the house bowl and ask for food (the tray's "Fill the bowl" feeds her).
  beg: [(g, c) => (!homeOk(g) || c.cd.beg > 0 || c.perch || g.bowl || c.stats.appetite < HUNGRY ? 0 : 12 + (c.stats.appetite - HUNGRY) * 1.2), goBowlWait],
  ride: [(g, c, T) => (rideOk(g, c) ? 40 + T.curious * 20 : 0), goRide], // Windows only: sit on the foreground window's top edge (rare: long cooldown)
  post: [(g, c, T) => (!homeOk(g) || c.cd.house > 0 || c.perch || c.stats.energy < 30 ? 0 : 7 + T.playful * 20), goPost],
  bamboo: [stalkScore, (g, c) => goStalk(g, c)], // panda only (needs the stalk art, pets.js flag)
  fly: [flyScore, (g, c) => goFly(g, c)], fire: [fireScore, (g, c) => goFire(g, c)], // dragon only (pets.js flags fly, fire): rare, each with its own cooldown
  gift: [giftScore, (g, c) => goGift(g, c)], // brings a small present now and then (gift.js)
  followCursor: [(g, c, T) => (c.cd.follow > 0 || !pointerNear(g, 260) ? 0 : Math.max(0, T.cuddly + cuddlyTerm(g.aff ?? 50)) * 50), follow], // a bonded pet is a little more cuddly
};

const LEAVES = new Set(['wander', 'playBall', 'zoomies', 'seekAttention', 'followCursor', 'home', 'bowl', 'post', 'beg', 'ride']);

export function decide(g, c) {
  if (notice(g, c)) return;
  const T = g.traits, h = hourNow(g), now = g.time, rows = [], stay = c.perch && now < c.perchUntil; // perched cats stay a while
  for (const [name, [score]] of Object.entries(ACTIONS)) {
    const base = stay && LEAVES.has(name) ? 0 : score(g, c, T, h);
    let s = base;
    if (base > 0) {
      for (const m of c.mem) if (m.a === name) s -= 22 * Math.exp(-(now - m.t) / 90); // novelty: recent repeats lose (never below 25% of base)
      s = Math.max(base * 0.25, s) + rand(0, 8);
    }
    rows.push([name, Math.max(0, s)]);
  }
  rows.sort((a, b) => b[1] - a[1]);
  const pick = rows[0][1] > 0 ? rows[0][0] : 'rest';
  c.mem.push({ a: pick, t: now }); if (c.mem.length > 8) c.mem.shift();
  if (g.debug) console.debug('[brain] t=' + now.toFixed(0) + ' pick=' + pick + ' | ' + rows.slice(0, 5).map(([n, s]) => n + ':' + s.toFixed(0)).join(' '));
  ACTIONS[pick][1](g, c, T);
}

// Called while sitting: cats are independent, so the cursor is only sometimes interesting.
export function reactCursor(g, c, dt) {
  const T = g.traits, p = g.pointer;
  if (!pointerKnown(g) || c.cd.curious > 0 || !pointerNear(g, 160)) { c.curT = 0; c.lastP = p && { x: p.x, y: p.y }; return; }
  const moved = c.lastP ? Math.hypot(p.x - c.lastP.x, p.y - c.lastP.y) : 0;
  c.lastP = { x: p.x, y: p.y };
  c.curT = moved > 0.3 ? (c.curT || 0) + dt : 0;
  if (c.curT < 0.4) return;
  c.curT = 0; c.cd.curious = rand(8, 16);
  if (!chance(0.25 + 0.6 * T.curious)) return; // ignores it this time
  c.dur = Math.max(c.dur, c.t + 2.5); // stop and stare (no turning)
  g.fx.emit('q', c.x + 4, c.box(g.sprites, c.y).t, { vy: -5, life: 1.3 });
  if (T.cuddly > 0.55 && chance(0.5) && c.cd.follow <= 0) follow(g, c);
}
