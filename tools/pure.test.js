// Run: bun test tools/pure.test.js  (pure helpers: daily rhythm and real-time appetite; time is injected)
import { test, expect } from 'bun:test';
import { load, save, migrate, parseV2, isFuture, KEY, LEGACY } from '../src/storage.js';
import { hourNow, sleepNudge, zoomNudge, catchUp, tickAppetite, windowGlow, MAX_AWAY_S, RISE_PER_S } from '../src/rhythm.js';
import { isStill, DRAW_MS } from '../src/framerate.js';
import { BASE, scaleGeo, houseGeo } from '../src/housegeo.js';
import { buildSurfaces, project, link, plans, route } from '../src/surfaces.js';

test('rhythm: night and early-afternoon sleep, morning and evening zoomies', () => {
  for (const h of [23, 0, 3, 5.9]) expect(sleepNudge(h)).toBeGreaterThan(sleepNudge(12));
  expect(sleepNudge(13.5)).toBeGreaterThan(sleepNudge(16));
  for (const h of [6.5, 18.5]) expect(zoomNudge(h)).toBeGreaterThan(zoomNudge(12));
  expect(zoomNudge(18.5)).toBeGreaterThan(zoomNudge(21));
  expect(zoomNudge(3)).toBeLessThan(zoomNudge(7));
});
test('hourNow takes an injected hour or clock', () => {
  expect(hourNow({ hourOverride: 7 })).toBe(7);
  expect(hourNow({ clock: () => new Date(2026, 0, 1, 18, 30) })).toBe(18.5);
});
test('appetite: rises over time and is capped', () => {
  const s = { appetite: 99.9 }; tickAppetite(s, 1000); expect(s.appetite).toBe(100);
  const t = { appetite: 0 }; tickAppetite(t, 3600); expect(t.appetite).toBeCloseTo(RISE_PER_S * 3600, 5);
});
test('storage: a corrupt or missing appetite falls back to a safe value', () => {
  const put = (v) => { globalThis.localStorage = { getItem: () => v }; return load('cat').appetite; };
  expect(put(null)).toBe(20);
  expect(put('{not json')).toBe(20);
  expect(put(JSON.stringify({ appetite: 'x' }))).toBe(20);
  expect(put(JSON.stringify({ appetite: -5 }))).toBe(0);
  expect(put(JSON.stringify({ appetite: 1e9 }))).toBe(100);
  expect(put(JSON.stringify({ appetite: 42.5 }))).toBe(42.5);
});
// Per-pet storage (v2) and migration from 'pixel-cat-v1'. A fake localStorage records every setItem.
const fakeLS = (init = {}) => { const d = { ...init }, sets = []; globalThis.localStorage = { getItem: (k) => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = v; sets.push(k); } }; return { d, sets }; };
const OLD = { mood: 11, energy: 22, hunger: 33, appetite: 44, sound: true, t: 123, traits: { playful: 0.1, lazy: 0.2, cuddly: 0.3, curious: 0.4 }, quiet: false, dismissed: '1.9.0' };
test('migrate: no data gives defaults and no pet records', () => {
  const m = migrate(null, null, 'cat');
  expect(m).toEqual({ v: 2, prefs: { sound: null, quiet: true, dismissed: '' }, pets: {} });
  const { d, sets } = fakeLS(); const s = load('cat');
  expect(s.mood).toBe(70); expect(s.traits).toBeNull(); expect(s.sound).toBeNull(); expect(sets).toEqual([]); expect(d[KEY]).toBeUndefined();
});
test('migrate: legacy only gives the cat its stats and traits, the panda starts fresh, and v2 is written once', () => {
  const { d, sets } = fakeLS({ [LEGACY]: JSON.stringify(OLD) });
  const cat = load('cat');
  expect(cat).toMatchObject({ mood: 11, energy: 22, hunger: 33, appetite: 44, sound: true, quiet: false, dismissed: '1.9.0', t: 123, traits: OLD.traits });
  expect(sets).toEqual([KEY]); expect(JSON.parse(d[KEY]).pets.panda).toBeUndefined(); expect(d[LEGACY]).toBe(JSON.stringify(OLD)); // legacy key untouched
  const panda = load('panda');
  expect(panda).toMatchObject({ mood: 70, energy: 80, hunger: 70, t: 0, traits: null, sound: true, quiet: false }); // fresh stats, shared prefs
  expect(sets).toEqual([KEY]); // already v2: no second migration write
});
test('migrate: v2 only is used as is, a missing pet is fresh', () => {
  const v2 = { v: 2, prefs: { sound: false, quiet: true, dismissed: '' }, pets: { cat: { mood: 5, energy: 6, hunger: 7, appetite: 8, t: 9, traits: null }, panda: { mood: 90, energy: 91, hunger: 92, appetite: 93, t: 94, traits: OLD.traits } } };
  fakeLS({ [KEY]: JSON.stringify(v2), [LEGACY]: JSON.stringify(OLD) });
  expect(load('cat')).toMatchObject({ mood: 5, sound: false, t: 9 }); expect(load('panda')).toMatchObject({ mood: 90, traits: OLD.traits });
  expect(load('dragon')).toMatchObject({ mood: 70, t: 0 });
  expect(migrate(JSON.stringify(OLD), JSON.stringify(v2), 'panda').pets.cat.mood).toBe(5); // v2 wins over legacy, whatever the choice
});
test('migrate: corrupt legacy gives defaults; corrupt v2 falls back to legacy; non-v2 json is ignored', () => {
  for (const bad of ['{not json', '[]', '"x"', '123', '']) {
    expect(migrate(bad, null, 'cat')).toEqual({ v: 2, prefs: { sound: null, quiet: true, dismissed: '' }, pets: {} });
    expect(migrate(JSON.stringify(OLD), bad, 'cat').pets.cat.mood).toBe(11);
  }
  expect(parseV2(JSON.stringify({ v: 1, pets: {} }))).toBeNull(); expect(parseV2(JSON.stringify({ v: 2 }))).toBeNull(); expect(parseV2(JSON.stringify({ v: 2, pets: [] }))).toBeNull();
  const junk = migrate(JSON.stringify({ mood: 'x', energy: 1e9, hunger: -4, sound: 'yes', traits: { playful: 1 }, dismissed: 'abc' }), null, 'cat');
  expect(junk.pets.cat).toMatchObject({ mood: 70, energy: 100, hunger: 0, traits: null }); expect(junk.prefs).toEqual({ sound: null, quiet: true, dismissed: '' });
  const v2junk = parseV2(JSON.stringify({ v: 2, prefs: 5, pets: { cat: 'x', panda: { mood: 'q' }, evil: { mood: 1 } } }));
  expect(Object.keys(v2junk.pets)).toEqual(['panda', 'evil']); expect(v2junk.pets.evil).toEqual({ mood: 1 }); expect(v2junk.pets.panda.mood).toBe(70); expect(v2junk.prefs.quiet).toBe(true);
});
test('migrate: the panda active at migration time is seeded with the legacy stats but not the traits', () => {
  const m = migrate(JSON.stringify(OLD), null, 'panda');
  expect(m.pets.panda).toMatchObject({ mood: 11, energy: 22, hunger: 33, appetite: 44, t: 123, traits: null }); expect(m.pets.cat.traits).toEqual(OLD.traits);
  expect(migrate(JSON.stringify(OLD), null, 'cat').pets.panda).toBeUndefined();
});
test('save: one v2 setItem keeps the other pet; the cat record and prefs are mirrored to pixel-cat-v1 in its old shape', () => {
  const { d, sets } = fakeLS({ [LEGACY]: JSON.stringify(OLD) });
  const traits = { playful: 0.5, lazy: 0.5, cuddly: 0.5, curious: 0.5 };
  save('panda', { mood: 1.26, energy: 2, hunger: 3, appetite: 4 }, false, traits, true, '2.0.0');
  expect(sets.filter((k) => k === KEY).length).toBe(1);
  const v2 = JSON.parse(d[KEY]);
  expect(v2.pets.panda).toMatchObject({ mood: 1.3, energy: 2, traits }); expect(v2.pets.cat).toMatchObject({ mood: 11, t: 123 }); expect(v2.prefs).toEqual({ sound: false, quiet: true, dismissed: '2.0.0' });
  expect(JSON.parse(d[LEGACY])).toEqual({ ...v2.pets.cat, sound: false, quiet: true, dismissed: '2.0.0' }); // cat record unchanged, prefs shared
  save('cat', { mood: 50, energy: 51, hunger: 52, appetite: 53 }, true, null, false, '');
  const legacy = JSON.parse(d[LEGACY]);
  expect(legacy).toMatchObject({ mood: 50, energy: 51, hunger: 52, appetite: 53, sound: true, quiet: false, dismissed: '' }); expect(Object.keys(legacy).sort()).toEqual(Object.keys(OLD).sort());
  expect(JSON.parse(d[KEY]).pets.panda.mood).toBe(1.3); // switching saves never mix the pets
  expect(load('cat').mood).toBe(50); expect(load('panda').mood).toBe(1.3);
  save('dragon-x', { mood: 1, energy: 1, hunger: 1, appetite: 1 }, true, null); expect(JSON.parse(d[KEY]).pets['dragon-x']).toBeUndefined();
});
test('save: dragon round-trips and never touches the pixel-cat-v1 mirror', () => {
  const { d } = fakeLS({ [LEGACY]: JSON.stringify(OLD) }), traits = { playful: 0.1, lazy: 0.2, cuddly: 0.3, curious: 0.4 };
  const before = d[LEGACY];
  save('dragon', { mood: 33, energy: 44, hunger: 55, appetite: 66 }, true, traits, true, '2.0.1');
  expect(load('dragon')).toMatchObject({ mood: 33, energy: 44, hunger: 55, appetite: 66, traits });
  expect(JSON.parse(d[KEY]).pets.dragon.mood).toBe(33); expect(load('cat').mood).toBe(11); // the cat record is unchanged
  expect(JSON.parse(d[LEGACY])).toMatchObject({ mood: 11, energy: 22, hunger: 33, appetite: 44, t: 123 }); // mirror keeps the cat stats (only shared prefs follow)
  expect(Object.keys(JSON.parse(d[LEGACY])).sort()).toEqual(Object.keys(JSON.parse(before)).sort());
});
test('save: with no cat record and no legacy key, the legacy key is not created', () => {
  const { d } = fakeLS(); save('panda', { mood: 1, energy: 2, hunger: 3, appetite: 4 }, true, null);
  expect(d[KEY]).toBeDefined(); expect(d[LEGACY]).toBeUndefined();
});
test('save: an unknown pet record is kept; a v3 file is never overwritten; a corrupt v2 is replaced', () => {
  const v2 = { v: 2, prefs: { sound: true, quiet: true, dismissed: '' }, pets: { unicorn: { mood: 1, secret: 'x' }, cat: { mood: 5, energy: 6, hunger: 7, appetite: 8, t: 9, traits: null } } };
  let { d } = fakeLS({ [KEY]: JSON.stringify(v2) });
  save('panda', { mood: 1, energy: 2, hunger: 3, appetite: 4 }, true, null);
  expect(JSON.parse(d[KEY]).pets.unicorn).toEqual({ mood: 1, secret: 'x' }); expect(JSON.parse(d[KEY]).pets.cat.mood).toBe(5);
  const v3 = JSON.stringify({ v: 3, anything: [1, 2], pets: { cat: { mood: 9 } } });
  const f = fakeLS({ [KEY]: v3, [LEGACY]: JSON.stringify(OLD) });
  expect(isFuture(v3)).toBe(true); expect(isFuture(JSON.stringify(v2))).toBe(false); expect(isFuture('{bad')).toBe(false);
  expect(load('cat').mood).toBe(11); // read-only: falls back to the legacy cat in memory
  save('cat', { mood: 50, energy: 51, hunger: 52, appetite: 53 }, true, null); save('panda', { mood: 1, energy: 2, hunger: 3, appetite: 4 }, true, null);
  expect(f.sets).toEqual([]); expect(f.d[KEY]).toBe(v3); expect(f.d[LEGACY]).toBe(JSON.stringify(OLD)); // nothing written at all
  const c = fakeLS({ [KEY]: '{corrupt', [LEGACY]: JSON.stringify(OLD) });
  save('panda', { mood: 1, energy: 2, hunger: 3, appetite: 4 }, true, null);
  expect(JSON.parse(c.d[KEY])).toMatchObject({ v: 2, pets: { cat: { mood: 11 }, panda: { mood: 1 } } });
});
test('appetite catch-up: normal, long absence, clock jumps', () => {
  const now = 1e12;
  expect(catchUp(10, now - 3600e3, now)).toBeCloseTo(10 + 3600 * RISE_PER_S, 5);
  expect(catchUp(10, now - 30 * 24 * 3600e3, now)).toBeCloseTo(10 + MAX_AWAY_S * RISE_PER_S, 5); // a month away: capped
  expect(catchUp(10, now + 5 * 3600e3, now)).toBe(10); // clock moved back: nothing
  expect(catchUp(10, NaN, now)).toBe(10);
  expect(catchUp(95, now - 3600e3, now)).toBe(100);
});
test('house geometry: one scale factor scales every coordinate', () => {
  const G = scaleGeo(BASE, 1.6);
  expect(G.door).toBeCloseTo(43 * 1.6, 6); expect(G.post[1]).toBeCloseTo(70 * 1.6, 6); expect(G.doorBox[3]).toBeCloseTo(80 * 1.6, 6);
  expect(scaleGeo(BASE, 1).wall).toEqual(BASE.wall);
  const H = houseGeo(139, { k: 1.6, door: [44, 85, 95, 137], floor: 134, window: [54, 34, 83, 67] });
  expect(H.k).toBe(1.6); expect(H.door).toBe(70); expect(H.floor).toBe(134); expect(H.window).toEqual([68.5, 48.5]);
  const F = houseGeo(87 * 2, null); // no json: k from the sprite width
  expect(F.k).toBe(2); expect(F.door).toBeCloseTo(86, 6);
});
test('window glow: off by day, on at night, ramps at dusk and dawn', () => {
  expect(windowGlow(12)).toBe(0); expect(windowGlow(23)).toBe(1); expect(windowGlow(3)).toBe(1);
  expect(windowGlow(19)).toBeCloseTo(0.5, 6); expect(windowGlow(6.25)).toBeCloseTo(0.5, 6); expect(windowGlow(7)).toBe(0);
});

// ---- surfaces: the cat walks along one surface and changes it only by a leg (hop / drop / climb) ----
const ic = (id, x, t) => ({ id, l: x, r: x + 24, t, b: t + 24, cx: x + 12 });
const OPT = { W: 400, m: 20, hw: 14, climb: true, hopUp: 56 };
const world = (extra = {}) => buildSurfaces({ W: 400, gy: 500, m: 20, minY: 40, icons: [ic('a', 10, 300), ic('b', 10, 256), ic('c', 200, 470), ic('z', 200, 100)], ...extra });
const by = (S, id) => S.find((s) => s.id === id);

test('surfaces: a target projects to the nearest surface below it (floor as fallback)', () => {
  const S = world();
  expect(project(S, 22, 280).id).toBe('a'); // above icon a: its top is the nearest surface below
  expect(project(S, 22, 250).id).toBe('b');
  expect(project(S, 300, 100).id).toBe('floor');
  expect(project(S, 22, 600).id).toBe('floor'); // below the floor: still the floor
  expect(project(S, 22, 300, { strict: true, tol: 0 }).id).toBe('floor'); // strictly below a's own top
});
test('surfaces: legs - low box climbs its side, no climb art hops, lower surface drops', () => {
  const S = world(), fl = S[0];
  const k = link(fl, by(S, 'c'), 150, OPT); // 30 units up, wall beside it
  expect(k.kind).toBe('climb'); expect(k.side).toBe(1); expect(k.xa).toBeCloseTo(200 + 0.5 - 14, 6); // left of the icon, hands to the right
  const h = link(fl, by(S, 'c'), 150, { ...OPT, climb: false });
  expect(h.kind).toBe('hop'); expect(h.xa).toBeGreaterThanOrEqual(204);
  const d = link(by(S, 'a'), fl, 22, OPT);
  expect(d.kind).toBe('drop'); expect(d.xb).toBeCloseTo(d.xa, 6);
  expect(link(fl, by(S, 'z'), 150, OPT)).toBeNull(); // 400 up in the open: nothing to climb beside
});
test('surfaces: path planning - screen-edge climb to a high icon, then a hop up the ladder', () => {
  const S = world(), P = plans(S, S[0], 150, OPT);
  const r = route(S, S[0], 150, 'a', OPT);
  expect(r.leg.kind).toBe('climb'); expect(r.leg.xa).toBe(20); expect(r.leg.side).toBe(-1); // the left screen edge
  expect(P.has('b')).toBe(true);
  expect(plans(S, by(S, 'a'), 22, OPT).get('b').leg.kind).toBe('hop'); // 44 up in the same column
  expect(route(S, S[0], 150, 'z', OPT)).toBeNull(); // unreachable
  expect(route(S, by(S, 'a'), 22, 'floor', OPT).leg.kind).toBe('drop');
});
test('surfaces: the roof is reached over the eave (wall climb, then a hop up the slope)', () => {
  const G = { ...scaleGeo(BASE, 1.6), k: 1.6 }, H = { x0: 250, y0: 380, by: 500, w: 139, h: 120, geo: G };
  const S = world({ house: H }), r = route(S, S[0], 150, 'house-roof', OPT);
  expect(r.leg.kind).toBe('climb'); expect(r.leg.to.id).toMatch(/^eave/);
  expect(plans(S, by(S, r.leg.to.id), r.leg.xb, OPT).get('house-roof').leg.kind).toBe('hop');
  expect(by(buildSurfaces({ W: 400, gy: 500, m: 20, minY: 440, house: H }), 'house-roof')).toBeUndefined(); // roof off screen: no roof surface
  expect(by(world({ house: { ...H, by: 480 } }), 'home').y).toBe(480); // raised house: its door ground is a surface
});

import { GAITS, LEGS, leg, legs, reach, bodyBob, kindFor, swing, legAngle, footY } from '../src/rigait.js';
test('rig gaits: a planted foot moves back by exactly the distance the body moves (no slide)', () => {
  const W = 204;
  for (const [k, G] of Object.entries(GAITS)) for (const lag of G.lag) {
    const p1 = lag + 0.02, p2 = lag + G.beta - 0.02, d = (p2 - p1) * G.S * W; // body travel between the two cycle phases, rig px
    const dx = (leg(G, p2 - lag).u - leg(G, p1 - lag).u) * reach(G, W); // foot offset change relative to the body
    expect(dx).toBeCloseTo(-d, 6);
    expect(leg(G, 0.5 * G.beta).lift).toBe(0);
  }
});
test('rig gaits: swing is continuous, lifts the paw and returns to the stance start', () => {
  for (const G of Object.values(GAITS)) {
    expect(leg(G, G.beta - 1e-9).u).toBeCloseTo(-1, 5); expect(leg(G, G.beta + 1e-9).u).toBeCloseTo(-1, 5);
    expect(leg(G, 1 - 1e-9).u).toBeCloseTo(1, 5); expect(leg(G, 1e-9).u).toBeCloseTo(1, 5);
    expect(leg(G, G.beta + (1 - G.beta) / 2).lift).toBeCloseTo(1, 5);
    for (let p = 0; p < 1; p += 0.01) expect(Math.abs(leg(G, p).u)).toBeLessThan(1.25);
  }
});
test('rig gaits: walk is a lateral sequence, trot has diagonal pairs, run bounds in pairs', () => {
  const t = (G, i) => G.lag[i], W = GAITS.walk, T = GAITS.trot, R = GAITS.run; // [hlN, flN, hlF, flF]
  expect([0, 1, 2, 3].map((i) => (t(W, i) * 4) % 4)).toEqual([0, 1, 2, 3]); // hind L, fore L, hind R, fore R, a quarter cycle apart
  expect(t(T, 0)).toBe(t(T, 3)); expect(t(T, 1)).toBe(t(T, 2)); expect(t(T, 0)).not.toBe(t(T, 1));
  expect(t(R, 0)).toBe(t(R, 2)); expect(t(R, 1)).toBe(t(R, 3)); expect(R.beta).toBeLessThan(T.beta);
  expect(legs(W, 0.1).length).toBe(LEGS.length);
  expect(bodyBob(W, 0.3)).toBeCloseTo(bodyBob(W, 0.8), 9); // two bobs per walk cycle
});
test('rig: leg angle puts the paw at the wanted offset; gait picks by speed with hysteresis; swing eases in', () => {
  for (const [vx, vy] of [[3, 72], [-15, 77.5], [0, 90]]) for (const d of [-40, -10, 0, 25, 45]) {
    const a = legAngle(vx, vy, d), t = (a * Math.PI) / 180;
    expect(vx * Math.cos(t) - vy * Math.sin(t)).toBeCloseTo(d, 6);
  }
  expect(legAngle(3, 72, 3)).toBeCloseTo(0, 6); expect(footY(3, 72, 0)).toBe(72);
  expect(kindFor(30, 'walk')).toBe('walk'); expect(kindFor(70, 'walk')).toBe('trot'); expect(kindFor(56, 'trot')).toBe('trot'); expect(kindFor(56, 'walk')).toBe('walk');
  expect(kindFor(100, 'trot')).toBe('run'); expect(kindFor(85, 'run')).toBe('run'); expect(kindFor(85, 'trot')).toBe('trot');
  expect(swing(0)).toBe(0); expect(swing(30)).toBe(1); expect(swing(8)).toBeGreaterThan(swing(5));
});
test('rig: per-leg phase offsets move each paw; none = unchanged; surfaces: the floor survives a tiny screen', () => {
  expect(legs(GAITS.walk, 0.3)).toEqual(legs(GAITS.walk, 0.3, null));
  expect(legs(GAITS.walk, 0.3, [0.1, 0, 0, 0])[0]).toEqual(legs(GAITS.walk, 0.4)[0]);
  expect(legs(GAITS.walk, 0.3, [0.1, 0, 0, 0])[1]).toEqual(legs(GAITS.walk, 0.3)[1]);
  expect(buildSurfaces({ W: 30, gy: 100, m: 20 }).map((s) => s.id)).toEqual(['floor']);
});
test('rig art: rig.json describes every part with joints inside the part', async () => {
  const dir = new URL('../assets/sprites/rig/', import.meta.url), m = await Bun.file(new URL('rig.json', dir)).json();
  for (const n of ['head', 'body', 'tail', 'flegN', 'flegF', 'hlegN', 'hlegF']) {
    const p = m[n]; expect(p.w).toBeGreaterThan(10); expect(p.pivot[0]).toBeLessThan(p.w); expect(p.pivot[1]).toBeLessThan(p.h);
    if (n.includes('leg')) { expect(p.foot[1]).toBeGreaterThan(p.h * 0.9); expect(p.attach[0]).toBeGreaterThan(0); }
    expect(await Bun.file(new URL(n + '.png', dir)).exists()).toBe(true);
  }
});

import { PETS, pickPet, meowPool, clipUrl } from '../src/pets.js';
test('pets: unknown or disabled choices give the cat; panda has its own folders', () => {
  expect(pickPet('panda').id).toBe('panda'); expect(pickPet('dragon').id).toBe('dragon'); expect(pickPet('x').id).toBe('cat'); expect(pickPet(null).id).toBe('cat');
  expect(PETS.cat.base).toBe('assets/sprites/'); expect(PETS.panda.base).toBe('assets/sprites/panda/');
});
test('pets: clip urls and meow pools use the same kinds for every pet', () => {
  expect(clipUrl(PETS.cat, 'a')).toBe('assets/sounds/meow_a.wav'); expect(clipUrl(PETS.cat, 'hungry')).toBe('assets/sounds/hungry.wav');
  expect(clipUrl(PETS.panda, 'g')).toBe('assets/sounds/panda/panda_g.wav'); expect(clipUrl(PETS.panda, 'hungry')).toBe('assets/sounds/panda/panda_hungry.wav'); expect(clipUrl(PETS.dragon, 'a')).toBe('assets/sounds/dragon/dragon_a.wav'); expect(clipUrl(PETS.dragon, 'hungry')).toBe('assets/sounds/dragon/dragon_hungry.wav'); expect(PETS.dragon.stalk).toBeUndefined();
  const have = ['a', 'c', 'f', 'hungry'];
  expect(meowPool('click', have)).toEqual(['a', 'c', 'f']); expect(meowPool('soft', have)).toEqual(['f', 'c']); expect(meowPool('hungry', have)).toEqual(['hungry']); expect(meowPool('short', [])).toEqual([]);
});

test('dragon: art folder has the base poses, rig, anims and clips', async () => {
  const root = new URL('../', import.meta.url), man = await Bun.file(new URL('assets/sprites/dragon/manifest.json', root)).json();
  for (const n of ['sit', 'walk', 'sleep', 'stretch', 'groom', 'pounce', 'scared', 'play', 'backsit', 'turn', 'jump', 'eat', 'climb', 'climbreach', 'climbledge', 'jumpdown', 'land']) expect(man[n]?.h).toBeGreaterThan(50);
  for (const f of ['sit.png', 'rig/rig.json', 'anim/climb_3.png', 'anim/backsit_0.png', 'anim/eat_7.png', 'anim/views.json', 'anim/climb.json', 'house.png', 'house.json']) expect(await Bun.file(new URL('assets/sprites/dragon/' + f, root)).exists()).toBe(true);
  for (const k of Object.values(PETS.dragon.sounds.clips)) expect(await Bun.file(new URL('assets/sounds/dragon/' + k + '.wav', root)).exists()).toBe(true);
});

import { stalkPlan, stalkRise, hangX, wallX, STALK } from '../src/stalk.js';
const SM = JSON.parse(await Bun.file(new URL('../assets/sprites/panda/stalk.json', import.meta.url)).text());
test('stalk: tiles reach the screen top, sprigs sit every Nth tile', () => {
  for (const gy of [300, 540.5, 1040]) {
    const p = stalkPlan(gy, SM);
    expect(p.tiles[0]).toBe(SM.baseH + SM.tile); expect(p.tiles.at(-1)).toBeGreaterThanOrEqual(gy); expect(p.tiles.at(-2)).toBeLessThan(gy);
    expect(p.sprigs.length).toBeGreaterThan(1);
    expect(p.sprigs[1].up - p.sprigs[0].up).toBe(SM.tile * SM.sprigEvery);
    expect(p.sprigs.every((s) => gy - s.up > 0)).toBe(true);
  }
  expect(SM.wall).toBeGreaterThan(SM.trunk); expect(SM.w * 2).toBeLessThanOrEqual(28); expect(wallX(SM)).toBe(STALK.x0 + SM.wall);
});
test('stalk: the climb height keeps the head on screen; hang x puts the paws on the trunk', () => {
  expect(stalkRise(540, 49, 0)).toBe(STALK.minRise); expect(stalkRise(540, 49, 1)).toBe(540 - 49 - STALK.margin); expect(stalkRise(540, 49, 9)).toBe(540 - 49 - STALK.margin);
  expect(stalkRise(70, 49, 0.5)).toBeNull();
  expect(hangX(16, 11.7)).toBeCloseTo(26.7); expect(hangX(16, 11.7, 0)).toBeCloseTo(27.7);
});
test('framerate: still means nothing fast moves; sleeping z particles alone stay still', () => {
  const c = { vx: 0, vy: 0, z: 0 }, ball = { speed: 0, drag: false }, laser = { on: false };
  expect(isStill(c, { list: [] }, ball, laser)).toBe(true);
  expect(isStill(c, { list: [{ k: 'z' }, { k: 'z' }] }, ball, laser)).toBe(true);
  expect(isStill(c, { list: [{ k: 'z' }, { k: 'heart' }] }, ball, laser)).toBe(false);
  expect(isStill({ ...c, vx: 2 }, { list: [] }, ball, laser)).toBe(false);
  expect(isStill({ ...c, z: 3 }, { list: [] }, ball, laser)).toBe(false);
  for (const o of [{ state: 'bamboo' }, { state: 'carry' }, { cl: {} }, { bobY: -20 }]) expect(isStill({ ...c, ...o }, { list: [] }, ball, laser)).toBe(false);
  expect(isStill(c, { list: [] }, { speed: 5, drag: false }, laser)).toBe(false);
  expect(isStill(c, { list: [] }, { speed: 0, drag: true }, laser)).toBe(false);
  expect(isStill(c, { list: [] }, ball, { on: true })).toBe(false);
  expect(DRAW_MS.still).toBeGreaterThan(DRAW_MS.moving);
});
