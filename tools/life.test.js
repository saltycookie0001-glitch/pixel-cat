// Run: bun test tools/life.test.js  (life memory: affection, gifts, scheduler, calm, items, storage key; time and random are injected)
import { test, expect } from 'bun:test';
import { createRequire } from 'node:module';
import { loadLife, saveLife, save, KEY, LEGACY } from '../src/storage.js';
import { LIFE_KEY, parseLife, petLife, defaultPet, rollDay, careGain, dayKey, dayDiff, dayRng, mulberry32, hash, tierOf, moodBias, cuddlyTerm, greetKind,
  giftGap, giftReady, gapScale, pickGift, GIFT, CARE_MAX, firstGiftAt, giftRng } from '../src/life.js';
import { itemClear } from '../src/houseplace.js';
import { giftHit } from '../src/gift.js';
import { calm } from '../src/calm.js';
import { ITEMS, GIFTS_BY_PET } from '../src/items.js';
import { driftStats } from '../src/behaviors.js';
const { cleanLife, statsDetail, tooltip } = createRequire(import.meta.url)('../desktop/lifestats.cjs');

const fakeLS = (init = {}) => { const d = { ...init }, sets = []; globalThis.localStorage = { getItem: (k) => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = v; sets.push(k); } }; return { d, sets }; };
const rec = (o = {}) => ({ ...defaultPet(), ...o });
const clk = (s) => ({ clock: () => new Date(s) });

test('life: missing, corrupt and wrong-shape data give defaults', () => {
  for (const bad of [null, '', '{nope', '[]', '"x"', '5', '{"v":1}', '{"v":0,"pets":{}}']) {
    const r = parseLife(bad); expect(r.future).toBe(false); expect(r.life).toEqual({ v: 1, prefs: { surprises: true, cursor: true }, pets: {} });
  }
});
test('life: fields are validated and clamped; unknown pets are kept', () => {
  const raw = JSON.stringify({ v: 1, prefs: { surprises: 'x', cursor: false }, pets: {
    cat: { aff: 999, streak: -3, lastDay: 'yesterday', tally: { stroke: 'a', feed: 1e9, play: -1 }, gifts: { total: 7.9, byKind: { Fish: 2, leaf: 3, 'bad key': 1 } }, ignoredRun: 1e6, milestones: ['g5', 'g5', 'Bad Id', 3] },
    panda: 'broken', owl: { x: 1 } } });
  const { life } = parseLife(raw);
  expect(life.prefs).toEqual({ surprises: true, cursor: false });
  expect(life.pets.cat).toEqual({ aff: 100, streak: 0, lastDay: '', tally: { stroke: 0, feed: 10000, play: 0, gift: 0, offered: 0 }, gifts: { total: 7, byKind: { leaf: 3 } }, ignoredRun: 99, milestones: ['g5'], sulkDay: '' });
  expect(life.pets.panda).toBeUndefined(); expect(life.pets.owl).toEqual({ x: 1 });
  expect(petLife({ aff: -50 }).aff).toBe(15); expect(petLife({ aff: NaN }).aff).toBe(40);
});
test('life: a future version is flagged read only and never written back', () => {
  const raw = JSON.stringify({ v: 2, prefs: {}, pets: { cat: { aff: 70 } }, extra: 1 });
  const { d, sets } = fakeLS({ [LIFE_KEY]: raw });
  const r = loadLife(); expect(r.future).toBe(true); expect(r.life.pets.cat.aff).toBe(70);
  expect(saveLife(r.life)).toBe(false); expect(sets).toEqual([]); expect(d[LIFE_KEY]).toBe(raw);
  fakeLS(); expect(saveLife(parseLife(null).life)).toBe(true);
});
test('life: saving life never changes pixel-pet-v2 or pixel-cat-v1 bytes', () => {
  const v2 = JSON.stringify({ v: 2, prefs: { sound: true, quiet: true, dismissed: '' }, pets: { cat: { mood: 5, energy: 6, hunger: 7, appetite: 8, t: 9, traits: null } } }), v1 = JSON.stringify({ mood: 1, extra: 'x' });
  const { d, sets } = fakeLS({ [KEY]: v2, [LEGACY]: v1 });
  const L = loadLife(); L.life.pets.cat = rec({ aff: 66 }); saveLife(L.life);
  expect(sets).toEqual([LIFE_KEY]); expect(d[KEY]).toBe(v2); expect(d[LEGACY]).toBe(v1);
  expect(parseLife(d[LIFE_KEY]).life.pets.cat.aff).toBe(66);
  const before = JSON.parse(d[KEY]); save('cat', { mood: 50, energy: 50, hunger: 50, appetite: 10 }, true, null); // the stats save leaves the life key alone
  expect(sets.filter((k) => k === LIFE_KEY).length).toBe(1); expect(before.v).toBe(2);
});

test('dayKey: local day from an injected clock; dayDiff counts whole days', () => {
  expect(dayKey(clk('2026-03-09T23:59:00'))).toBe('2026-03-09'); expect(dayKey(clk('2026-03-10T00:01:00'))).toBe('2026-03-10');
  expect(dayKey({ clock: () => 'junk' })).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(dayDiff('2026-02-27', '2026-03-02')).toBe(3); expect(dayDiff('2026-03-02', '2026-02-27')).toBe(-3); expect(dayDiff('2026-12-31', '2027-01-01')).toBe(1);
});
test('seeded random: same day and pet repeat, other pet or day differ', () => {
  const seq = (d, p) => { const r = dayRng(d, p); return [r(), r(), r()]; };
  expect(seq('2026-01-01', 'cat')).toEqual(seq('2026-01-01', 'cat')); expect(seq('2026-01-01', 'cat')).not.toEqual(seq('2026-01-01', 'panda')); expect(seq('2026-01-01', 'cat')).not.toEqual(seq('2026-01-02', 'cat'));
  const r = mulberry32(hash('x')); for (let i = 0; i < 100; i++) { const v = r(); expect(v >= 0 && v < 1).toBe(true); }
});

test('affection: care raises it once per day, capped at +6', () => {
  const t = { stroke: 80, feed: 2, play: 180, gift: 2, offered: 2 };
  expect(careGain(t)).toBe(CARE_MAX); expect(careGain({ stroke: 40, feed: 0, play: 0, gift: 0 })).toBe(1); expect(careGain({ stroke: 1e5, feed: 0, play: 0, gift: 0 })).toBe(2);
  const a = rollDay(rec({ aff: 50, lastDay: '2026-05-01', streak: 3, tally: t }), '2026-05-02');
  expect(a.changed).toBe(true); expect(a.rec.aff).toBe(56); expect(a.rec.streak).toBe(4); expect(a.rec.tally.stroke).toBe(0); expect(a.rec.lastDay).toBe('2026-05-02');
  const b = rollDay(a.rec, '2026-05-02'); expect(b.changed).toBe(false); expect(b.rec).toBe(a.rec); // same day: nothing again
});
test('affection: 2 or more days away costs 2 per day, with a floor of 15', () => {
  expect(rollDay(rec({ aff: 60, lastDay: '2026-05-01' }), '2026-05-03').rec.aff).toBe(56);
  expect(rollDay(rec({ aff: 60, lastDay: '2026-05-01' }), '2026-05-03').rec.streak).toBe(1);
  expect(rollDay(rec({ aff: 60, lastDay: '2026-05-01' }), '2026-05-11').rec.aff).toBe(40);
  expect(rollDay(rec({ aff: 20, lastDay: '2026-01-01' }), '2026-12-01').rec.aff).toBe(15);
  expect(rollDay(rec({ aff: 60, lastDay: '2026-05-01', tally: { stroke: 40, feed: 0, play: 0, gift: 0, offered: 0 } }), '2026-05-02').rec.aff).toBe(61); // next day: no decay
});
test('affection: a saved day in the future (clock went back) or a bad day changes nothing', () => {
  const r = rec({ aff: 70, lastDay: '2026-09-01', streak: 5 });
  const back = rollDay({ ...r, tally: { ...r.tally, stroke: 50 } }, '2026-08-01'); // clock went back: restart from today, affection kept
  expect(back.changed).toBe(true); expect(back.rec).toMatchObject({ aff: 70, streak: 5, lastDay: '2026-08-01' }); expect(back.rec.tally.stroke).toBe(0);
  expect(rollDay(r, 'x')).toEqual({ rec: r, changed: false });
  const first = rollDay(rec({ lastDay: '' }), '2026-05-01'); expect(first.changed).toBe(true); expect(first.rec.lastDay).toBe('2026-05-01'); expect(first.rec.streak).toBe(1); expect(first.rec.aff).toBe(40);
});
test('affection: tiers, mood bias (+-7) and the cuddly term', () => {
  expect([10, 30, 55, 80, 100].map(tierOf)).toEqual(['Shy', 'Friendly', 'Close', 'Bonded', 'Bonded']);
  expect(moodBias(100)).toBeCloseTo(7, 5); expect(moodBias(50)).toBe(0); expect(moodBias(15)).toBeLessThan(0); expect(moodBias(-999)).toBe(-7);
  expect(cuddlyTerm(100)).toBeGreaterThan(0); expect(cuddlyTerm(15)).toBeLessThan(0);
  const lo = { mood: 50, energy: 80, hunger: 80 }, hi = { ...lo }, z = { ...lo };
  for (let i = 0; i < 4000; i++) { driftStats(lo, false, false, 0.05, -7); driftStats(hi, false, false, 0.05, 7); driftStats(z, false, false, 0.05); }
  expect(hi.mood).toBeGreaterThan(z.mood + 5); expect(lo.mood).toBeLessThan(z.mood - 5);
});
test('greeting: by affection and time away', () => {
  const m = 60e3, h = 3600e3;
  expect(greetKind(90, 14 * m, '', 'd')).toBeNull(); expect(greetKind(90, 15 * m, '', 'd')).toBe('trot'); expect(greetKind(70, 20 * m, '', 'd')).toBe('trot');
  expect(greetKind(69, 20 * m, '', 'd')).toBe('stretch'); expect(greetKind(35, 20 * m, '', 'd')).toBe('stretch');
  expect(greetKind(20, 20 * m, '', 'd')).toBeNull(); expect(greetKind(20, 25 * h, '', 'd')).toBe('sulk'); expect(greetKind(20, 25 * h, 'd', 'd')).toBeNull(); // already sulked today
});

test('gifts: the gap is 25-60 min, scaled by affection, doubled after 3 ignores', () => {
  expect(giftGap(50, 0, 0)).toBe(25 * 60); expect(giftGap(50, 0, 1)).toBe(60 * 60); expect(giftGap(50, 0, 0.5)).toBe(42.5 * 60);
  expect(giftGap(20, 0, 0)).toBe(25 * 60 * 1.5); expect(giftGap(90, 0, 1)).toBeCloseTo(60 * 60 * 0.7, 5); expect(gapScale(35)).toBe(1); expect(gapScale(70)).toBe(0.7);
  expect(giftGap(50, 2, 0.5)).toBe(42.5 * 60); expect(giftGap(50, 3, 0.5)).toBe(85 * 60); expect(giftGap(20, 5, 1)).toBe(60 * 60 * 1.5 * 2);
  expect(GIFT.firstS).toBeGreaterThanOrEqual(15 * 60);
});
const ok = { now: 5000, at: 4000, offered: 0, surprises: true, calm: false, sleeping: false, hungry: false, energy: 80, mood: 80, floor: true, busy: false };
test('gifts: the gate (day cap, calm, sleep, hunger, energy, mood, floor, props)', () => {
  expect(giftReady(ok)).toBe(true);
  expect(giftReady({ ...ok, now: 3999 })).toBe(false);
  expect(giftReady({ ...ok, offered: 2 })).toBe(true); expect(giftReady({ ...ok, offered: 3 })).toBe(false);
  for (const bad of [{ calm: true }, { sleeping: true }, { hungry: true }, { energy: 39 }, { mood: 39 }, { floor: false }, { busy: true }, { surprises: false }]) expect(giftReady({ ...ok, ...bad })).toBe(false);
  expect(giftReady({ ...ok, energy: 40, mood: 40 })).toBe(true);
});
test('gifts: pickGift gives one of the pet\'s four, about 1 in 12 shiny', () => {
  for (const pet of ['cat', 'panda', 'dragon']) { for (let i = 0; i < 20; i++) expect(GIFTS_BY_PET[pet]).toContain(pickGift(pet, i / 20, 0.5).id); expect(pickGift(pet, 0.999, 0.5).id).toBe(GIFTS_BY_PET[pet][3]); }
  const r = mulberry32(7); let n = 0; for (let i = 0; i < 12000; i++) if (pickGift('cat', r(), r()).shiny) n++;
  expect(n).toBeGreaterThan(800); expect(n).toBeLessThan(1200); expect(pickGift('cat', 0, 0.99).shiny).toBe(false); expect(pickGift('cat', 0, 0.01).shiny).toBe(true);
});

const box = { l: 100, r: 140, t: 100, b: 150 };
const G = (o = {}) => ({ audio: { call: false, quiet: true }, time: 10, cat: { y: 150, box: () => box }, sprites: {}, win: null, ...o });
test('calm: call and quiet, or a window over 85% of the pet box', () => {
  expect(calm(G())).toBe(false);
  expect(calm(G({ audio: { call: true, quiet: true } }))).toBe(true); expect(calm(G({ audio: { call: true, quiet: false } }))).toBe(false); expect(calm(G({ audio: { call: false, quiet: true } }))).toBe(false);
  expect(calm(G({ win: { l: 0, t: 0, r: 500, b: 500 } }))).toBe(true);
  expect(calm(G({ win: { l: 100, t: 100, r: 140, b: 150 } }))).toBe(true);
  expect(calm(G({ win: { l: 100, t: 100, r: 140, b: 108 } }))).toBe(false); // top strip: 16%
  expect(calm(G({ win: { l: 100, t: 100, r: 140, b: 143 } }))).toBe(true); // 86%
  expect(calm(G({ win: { l: 100, t: 100, r: 140, b: 142 } }))).toBe(false); // 84%
  expect(calm(G({ win: { l: 200, t: 0, r: 500, b: 500 } }))).toBe(false); expect(calm(G({ win: { l: 0, t: 0, r: 500, b: 500 }, winAt: 1 }))).toBe(false); // stale data
  expect(calm({ audio: {}, cat: {} })).toBe(false);
});

test('items: every bitmap is 7x7 and uses only its palette', () => {
  const all = Object.values(GIFTS_BY_PET).flat(); expect(all.length).toBe(12); expect(new Set(all).size).toBe(12);
  for (const id of all) {
    const it = ITEMS[id]; expect(it).toBeDefined(); expect(it.rows.length).toBe(7);
    for (const row of it.rows) { expect(row.length).toBe(7); for (const ch of row) expect(ch === '.' || ch in it.pal).toBe(true); }
    for (const col of Object.values(it.pal)) expect(col).toMatch(/^#[0-9a-f]{6}$/);
    expect(it.rows.join('')).toMatch(/[^.]/);
  }
  expect(Object.keys(ITEMS).sort()).toEqual([...all].sort());
});

test('tray: life fields are validated and shown', () => {
  expect(cleanLife({ tier: 'Close', gifts: 4, streak: 2, kinds: { gem: 2, 'Bad': 1, coin: -1 } })).toEqual({ tier: 'Close', gifts: 4, streak: 2, kinds: { gem: 2, coin: 0 } });
  expect(cleanLife({ tier: '<script>', gifts: 1.5, streak: 'x' })).toEqual({ tier: '', gifts: 0, streak: 0, kinds: {} }); expect(cleanLife(null).gifts).toBe(0);
  const s = { mood: 70.4, energy: 80, hunger: 65, tier: 'Close', gifts: 3, streak: 1, kinds: { gem: 2, coin: 1, ember: 0 } };
  expect(statsDetail(s)).toBe('Mood 70  Energy 80  Fed 65\nBond: Close\nStreak: 1 day\nGifts: 3 (gem 2, coin 1)');
  expect(statsDetail({ mood: 1, energy: 2, hunger: 3 })).toBe('Mood 1  Energy 2  Fed 3\nGifts: 0'); expect(tooltip(' (Panda)', s)).toBe('Pixel Pet (Panda): Mood 70  Energy 80  Fed 65 | Close');
});

test('life: a newer or unknown version marker is read only on EVERY shape', () => {
  for (const raw of ['{"v":2,"pets":[1]}', '{"v":2,"prefs":{}}', '{"v":2}', '{"v":"1","pets":{}}', '{"v":"2"}', '{"v":99,"pets":{"cat":{"aff":50}}}']) {
    const r = parseLife(raw); expect(r.future).toBe(true); expect(r.life.pets).toBeDefined();
    const { d, sets } = fakeLS({ [LIFE_KEY]: raw }); expect(saveLife(loadLife().life)).toBe(false); expect(sets).toEqual([]); expect(d[LIFE_KEY]).toBe(raw);
  }
  for (const raw of [null, '{"v":0}', '{"v":1}', '{"v":null,"pets":{}}', '[]']) expect(parseLife(raw).future).toBe(false);
});
test('gifts: the first gift keeps the 15 minute floor and honours affection and backoff', () => {
  expect(firstGiftAt(50, 0, 0)).toBe(25 * 60); expect(firstGiftAt(90, 0, 0)).toBe(25 * 60 * 0.7); // 17.5 min, above the 15 minute floor
  expect(firstGiftAt(20, 0, 0.5)).toBe(42.5 * 60 * 1.5); expect(firstGiftAt(50, 3, 0.5)).toBe(85 * 60);
  for (const [a, n, r] of [[15, 0, 0], [100, 0, 0], [60, 5, 0.3]]) expect(firstGiftAt(a, n, r)).toBeGreaterThanOrEqual(15 * 60);
});
test('gifts: the pick changes with the count offered today, and repeats for the same count', () => {
  const pick = (n) => { const r = giftRng('2026-05-01', 'cat', n); return pickGift('cat', r(), r()); };
  expect(pick(0)).toEqual(pick(0));
  expect(new Set([0, 1, 2, 3, 4, 5, 6, 7].map((n) => pick(n).id)).size).toBeGreaterThan(1);
  const r = giftRng('2026-05-01', 'cat', 0), s = giftRng('2026-05-02', 'cat', 0); expect(r()).not.toBe(s());
});
test('gift hit: false when an icon (with its label) overlaps the item; the box is the item size', () => {
  const g = { boost: false, gy: 500, icons: [], house: null, gift: { x: 300, phase: 'rest' } };
  expect(giftHit(g, { x: 300, y: 495 })).toBe(true); expect(giftHit(g, { x: 308, y: 495 })).toBe(false); expect(giftHit(g, { x: 300, y: 484 })).toBe(false); expect(giftHit(g, { x: 300, y: 501 })).toBe(false);
  expect(giftHit({ ...g, gift: { x: 300, phase: 'pop' } }, { x: 300, y: 484 })).toBe(true); // taller only while it pops
  g.icons = [{ l: 290, r: 330, t: 440, b: 480 }]; expect(giftHit(g, { x: 300, y: 495 })).toBe(false); // the icon's label area covers the item
  g.icons = [{ l: 100, r: 140, t: 440, b: 480 }]; expect(giftHit(g, { x: 300, y: 495 })).toBe(true);
  expect(itemClear([], { x0: 280, w: 50, y0: 400, by: 500 }, 300, 500, 7, 20)).toBe(false); expect(itemClear([], null, 300, 500, 7, 20)).toBe(true);
});
test('tray: only the four tier names pass', () => {
  for (const t of ['Shy', 'Friendly', 'Close', 'Bonded']) expect(cleanLife({ tier: t }).tier).toBe(t);
  for (const t of ['Other', 'close', 'Bonded ', 'AAAA', 7, null]) expect(cleanLife({ tier: t }).tier).toBe('');
});
