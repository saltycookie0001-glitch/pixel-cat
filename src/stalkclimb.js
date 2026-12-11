// The panda climbs the bamboo stalk at the left edge (stalk.js): walks to its foot, climbs slowly to a random height, clings a few seconds
// (a climb frame held), slides back down feet first (climb frames played backwards), then goes on as usual. State 'bamboo' (not 'stalk': ballplay.js has that one).
// Interrupts: behaviors.js setState lets a pet that hangs there fall from where it is (same as the house wall climb); dragging is the carry state.
// ponytail: no art for the way down, so it reverses the climb cycle; the pet ignores the ball, laser and bowl until it is down (at most ~30 s).
import { rand, chance, approach } from './util.js';
import { setState, margin } from './behaviors.js';
import { goThen } from './legs.js';
import { turnTo } from './turning.js';
import { HUNGRY } from './rhythm.js';
import { hangX, stalkRise } from './stalk.js';

const SK = { up: 11, down: 15, cycle: 8, reachT: 0.4, hold: [4, 8], hangFrame: 2, burst: [1.2, 2.2], rest: [0.35, 0.8], cooldown: [240, 480], first: [90, 200] }; // speeds: units/s; cycle: units climbed per 4-frame cycle

export function stalkOk(g, c) {
  return !!(g.stalkArt && g.desktop && !g.boost && g.sprites.climb?.anim && !c.perch && !c.inHouse && c.z === 0 && Math.abs(c.y - g.gy) < 2);
}

// brain.js score: rare (cooldown 4 to 8 min), never when tired, hungry or a bowl waits. The first one comes 1.5 to 3.5 min after the start.
export function stalkScore(g, c, T) {
  if (!stalkOk(g, c)) return 0;
  if (c.cd.stalk === undefined) { c.cd.stalk = rand(...SK.first); return 0; }
  const s = c.stats;
  if (c.cd.stalk > 0 || s.energy < 30 || s.hunger < 40 || s.appetite >= HUNGRY || g.bowl) return 0;
  return 30 + T.playful * 20 + T.curious * 15;
}

// Walk to the foot of the stalk (floor), then climb. rise: test hook (world units), default random.
export function goStalk(g, c, rise) {
  if (!g.stalkArt || !g.sprites.climb?.anim) return;
  const S = g.sprites.climb, hw = (S.w * c.ku) / 2, r = typeof rise === 'number' ? rise : stalkRise(g.gy, S.h * c.ku, Math.random());
  c.cd.stalk = rand(...SK.cooldown);
  if (r === null) return;
  const x = hangX(g.stalkWallR, hw); // the floor walk stops at the screen margin; the bamboo state slides the last units to the trunk
  goThen(g, c, Math.max(x, margin(g)), 'floor', () => setState(g, 'bamboo', { x, rise: r }));
}

const ENTER = {}, UPDATE = {};
ENTER.bamboo = (g, c, o) => {
  c.sk = { x0: o.x, rise: o.rise, ph: -1, up: 0, cyc: 0, rest: 0, burst: rand(...SK.burst), hold: rand(...SK.hold) };
  c.vx = c.vy = 0; c.pose = 'sit';
};
const frame = (g, c) => { const a = g.sprites.climb.anim; c.animT = (((c.sk.cyc % 1) + 1) % 1 + 0.01) * a.frames.length / a.fps; }; // show the cycle position cyc (0..1)

UPDATE.bamboo = (g, c, dt) => {
  const k = c.sk, ra = g.sprites.climbreach?.anim, a = g.sprites.climb.anim;
  c.vx = c.vy = 0;
  if (k.ph === -1) { // face the stalk (left), slide to the hanging spot, reach up
    c.x = approach(c.x, k.x0, 30 * dt);
    const tn = turnTo(g, c, dt, -1);
    if (tn) { c.pose = tn === 'turn' ? 'turn' : 'sit'; return; }
    if (k.reach === undefined) { k.reach = c.t; c.pose = ra ? 'climbreach' : 'climb'; }
    if (c.t - k.reach >= (ra ? SK.reachT : 0)) { k.ph = 0; c.t = 0; c.x = k.x0; c.pose = 'climb'; g.audio.chirp(); }
    return;
  }
  c.pose = 'climb'; c.ox = 0;
  if (k.ph === 0) { // up: short bursts with a pause between (a cub, not a machine)
    if (k.rest > 0) k.rest -= dt;
    else {
      const d = Math.min(SK.up * dt, k.rise - k.up); k.up += d; k.cyc += d / SK.cycle; k.burst -= dt;
      if (k.burst <= 0) { k.rest = rand(...SK.rest); k.burst = rand(...SK.burst); }
    }
    frame(g, c);
    if (k.up >= k.rise) { k.ph = 1; k.t1 = c.t; }
  } else if (k.ph === 1) { // cling: one climb frame held, a slight sway
    c.animT = (SK.hangFrame + 0.5) / a.fps; c.ox = Math.sin((c.t - k.t1) * 1.7) * 0.25;
    if (c.t - k.t1 >= k.hold) { k.ph = 2; if (chance(0.5)) g.audio.chirp(); }
  } else { // down, feet first
    const d = Math.min(SK.down * dt, k.up); k.up -= d; k.cyc -= d / SK.cycle; frame(g, c);
    if (k.up <= 0) { c.sk = null; c.bobY = 0; setState(g, 'sit'); c.dur = rand(2, 4); return; }
  }
  c.bobY = -k.up;
};

export const STALKCLIMB = { enter: ENTER, update: UPDATE, pose: { bamboo: 'sit' } };
