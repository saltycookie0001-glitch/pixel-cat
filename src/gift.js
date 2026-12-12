// Gifts: now and then the pet stops, shows "!" and puts a small item on the floor beside it (items.js). Click it: hearts, purr, mood and
// affection up, and it is counted. Ignored for 3 minutes: the pet glances "?" and keeps it. State 'gift' lasts a few seconds (the pet sits by the item);
// the item itself (g.gift) stays on the floor afterwards. Never placed over a desktop icon (its click box would steal icon clicks) or the house.
// The dragon's accepted gems and coins show as a small pile beside the castle (at most 8).
import { rand, sgn, clamp } from './util.js';
import { setState, margin } from './behaviors.js';
import { itemClear } from './houseplace.js';
import { drawItem, ITEMS } from './items.js';
import { calm } from './calm.js';
import { giftReady, giftGap, pickGift, giftRng, addAff, GIFT } from './life.js';
import { rec, touch } from './liferec.js';
import { HUNGRY } from './rhythm.js';
import { PET } from './pets.js';

const POP = 0.55, GONE = 0.4, HIT = { w: 7, up: 14, pop: 20 }, MILES = [5, 10, 25, 50, 100]; // seconds; hit box half width / height (the item's size; taller only while it pops up)
const rnd = (g) => (g.rng || Math.random)();

// Has the pet a free floor to sit on? (not perched, in the house, flying or on the ridden-window layer)
const onFloor = (g, c) => g.desktop && !g.boost && !c.perch && !c.inHouse && !c.fly && c.z === 0 && Math.abs(c.y - g.gy) < 2;
export const readyArgs = (g, c) => ({
  now: g.time, at: g.giftAt ?? Infinity, offered: rec(g).tally.offered, surprises: g.life.prefs.surprises, calm: calm(g),
  sleeping: c.state === 'sleep' || c.inHouse, hungry: c.stats.hunger < 35 || c.stats.appetite >= HUNGRY, energy: c.stats.energy, mood: c.stats.mood,
  floor: onFloor(g, c), busy: !!(g.bowl || g.laser.on || g.ball.drag || g.ball.speed > 30 || g.gift),
});
export const giftScore = (g, c) => (g.life && giftReady(readyArgs(g, c)) ? 85 : 0); // brain.js: beats ordinary choices once due
export const goGift = (g, c, o = {}) => setState(g, 'gift', o);

// A floor x beside the pet (in front first) where the item's box touches no icon (with its label area) and not the house.
export function giftSpot(g, c) {
  const m = margin(g), d = (g.sprites.sit.w * c.ku) / 2 + 9;
  const ok = (x) => x >= m && x <= g.W - m && itemClear(g.icons, g.house, x, g.gy, HIT.w + 1, HIT.pop);
  const cand = [c.x + c.face * d, c.x - c.face * d];
  for (let k = 1; k <= 12; k++) cand.push(c.x + c.face * (d + k * 12), c.x - c.face * (d + k * 12));
  return cand.find(ok) ?? null;
}
const schedule = (g) => { g.giftAt = g.time + giftGap(rec(g).aff, rec(g).ignoredRun, rnd(g)); };

const ENTER = {}, UPDATE = {};
ENTER.gift = (g, c, o) => {
  c.vx = 0; c.pose = 'sit'; c.dur = rand(4, 6);
  const x = giftSpot(g, c);
  if (x === null) { g.giftAt = g.time + 120; return setState(g, 'sit'); } // no free spot now: try again in 2 minutes
  const pick = ITEMS[o.kind] ? { id: o.kind, shiny: !!o.shiny } : (() => { const r = giftRng(g.dayNow, PET.id, rec(g).tally.offered); return pickGift(PET.id, r(), r()); })();
  c.face = sgn(x - c.x) || c.face;
  g.gift = { ...pick, x, born: g.time, ph: g.time, phase: 'pop' };
  g.giftAt = Infinity; rec(g).tally.offered++; touch(g, true);
  g.fx.emit('bang', c.x + 4, c.box(g.sprites, c.y).t + 2, { vy: -6, life: 1.6 });
  if (pick.shiny) for (let i = 0; i < 4; i++) g.fx.emit('star', x + rand(-8, 8), g.gy - rand(6, 20), { life: 0.7 });
  g.audio.chirp(); c.squash(1.05, 0.96);
};
UPDATE.gift = (g, c) => { c.vx = 0; if (c.t > c.dur) setState(g, 'sit'); };
export const GIFTSTATE = { enter: ENTER, update: UPDATE, pose: { gift: 'sit' } };

// Every step: the item's life cycle (pop -> rest -> taken or ignored).
export function giftStep(g) {
  const it = g.gift;
  if (!it) return;
  const age = g.time - it.ph;
  if (it.phase === 'pop' && age >= POP) { it.phase = 'rest'; it.ph = g.time; }
  else if (it.phase === 'rest' && g.time - it.born >= GIFT.ignoreS) { // ignored: a glance, and the pet keeps it
    const r = rec(g), c = g.cat;
    r.ignoredRun++; it.phase = 'fade'; it.ph = g.time; schedule(g); touch(g, true);
    g.fx.emit('q', c.x + 4, c.box(g.sprites, c.y).t, { vy: -5, life: 1.6 });
  } else if ((it.phase === 'take' || it.phase === 'fade') && age >= GONE) g.gift = null;
}
export const giftBusy = (g) => !!g.gift && g.gift.phase !== 'rest'; // animating: framerate.js draws at the moving rate

export function giftHit(g, p) {
  const it = g.gift;
  return !!it && !g.boost && (it.phase === 'pop' || it.phase === 'rest') && Math.abs(p.x - it.x) <= HIT.w && p.y >= g.gy - (it.phase === 'pop' ? HIT.pop : HIT.up) && p.y <= g.gy
    && itemClear(g.icons, g.house, it.x, g.gy, HIT.w, HIT.pop); // an icon that appeared under it wins the click
}
export function giftClick(g) {
  const it = g.gift, c = g.cat;
  if (!it || (it.phase !== 'pop' && it.phase !== 'rest')) return;
  const r = rec(g);
  Object.assign(r, addAff(r, 1.5));
  r.gifts.total++; r.gifts.byKind[it.id] = (r.gifts.byKind[it.id] || 0) + 1; r.tally.gift++; r.ignoredRun = 0;
  const mile = MILES.find((n) => r.gifts.total >= n && !r.milestones.includes('g' + n)); if (mile) r.milestones.push('g' + mile);
  for (let i = 0; i < (mile ? 5 : 3); i++) g.fx.emit('heart', it.x + rand(-7, 7), g.gy - 12 - i * 3, { life: 1.1 });
  c.stats.mood = Math.min(100, c.stats.mood + 8); c.purrUntil = g.time + 2.5; c.squash(1.08, 0.94);
  g.audio.blip(660, 0.16, 0.18); g.audio.chirp();
  it.phase = 'take'; it.ph = g.time; schedule(g); touch(g, true);
}

// ---- drawing ----
const PILE = [[0, 0], [6, 0], [12, 0], [18, 0], [3, -5], [9, -5], [15, -5], [9, -10]]; // offsets of up to 8 items (world units)
function drawPile(ctx, P, g) {
  const H = g.house, b = rec(g).gifts.byKind;
  if (PET.id !== 'dragon' || !H || g.boost) return;
  let gem = Math.min(8, b.gem || 0), coin = Math.min(8, b.coin || 0), n = Math.min(8, gem + coin);
  for (let i = 0; i < n; i++) {
    const id = (i % 2 === 0 ? gem > 0 : coin <= 0) ? (gem--, 'gem') : (coin--, 'coin');
    drawItem(ctx, P, id, H.x0 - 24 + PILE[i][0] + 3.5, H.by + PILE[i][1], { k: 0.5 });
  }
}
export function drawGifts(ctx, P, g, t) {
  drawPile(ctx, P, g);
  const it = g.gift;
  if (!it) return;
  const age = g.time - it.ph;
  let k = 1, lift = 0;
  if (it.phase === 'pop') { const f = clamp(age / POP, 0, 1); lift = Math.sin(f * Math.PI) * 9; k = 0.4 + 0.6 * Math.min(1, f * 2.5); }
  else if (it.phase !== 'rest') { const f = clamp(age / GONE, 0, 1); k = 1 - f; lift = it.phase === 'take' ? f * 10 : 0; }
  drawItem(ctx, P, it.id, it.x, g.gy, { k, lift, shiny: it.shiny, t });
}
