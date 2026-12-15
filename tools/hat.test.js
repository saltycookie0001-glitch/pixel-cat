// Run: bun test tools/hat.test.js  (Santa hat: season, saved choice, anchors, integer pixel size)
import { test, expect } from 'bun:test';
import { readFileSync, existsSync } from 'node:fs';
import { inSeason, hatWear, hatPoint, rigHatPoint, hatK } from '../src/hat.js';
import { PETS } from '../src/pets.js';

test('hat season: Dec 1 to Jan 15, local date', () => {
  for (const [y, m, d] of [[2026, 11, 1], [2026, 11, 31], [2027, 0, 1], [2027, 0, 15]]) expect(inSeason(new Date(y, m, d))).toBe(true);
  for (const [y, m, d] of [[2026, 10, 30], [2027, 0, 16], [2027, 6, 4]]) expect(inSeason(new Date(y, m, d))).toBe(false);
});
test('hat choice: a saved on / off beats the calendar, null follows it', () => {
  const xmas = new Date(2026, 11, 25), july = new Date(2027, 6, 4);
  expect([hatWear(null, xmas), hatWear(null, july), hatWear('off', xmas), hatWear('on', july)]).toEqual([true, false, false, true]);
});
test('hat pixel size is a whole number of device px, at least 1', () => {
  for (const sc of [0.2, 0.5, 1, 1.3, 2, 3.7]) expect(Number.isInteger(hatK(sc)) && hatK(sc) >= 1).toBe(true);
});
test('hat anchors: every pet has them, every frame anchor lies inside its image', () => {
  const png = (f) => { const b = readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  for (const p of Object.values(PETS)) {
    const cfg = JSON.parse(readFileSync(p.base + 'hat.json', 'utf8')), poses = Object.keys(cfg.poses);
    expect(poses).toContain('sit'); expect(cfg.sink).toBeGreaterThan(0); expect(cfg.head).toHaveLength(2);
    if (cfg.hat) { const [w, h] = png('assets/sprites/' + cfg.hat.img); expect(cfg.hat.ax < w && cfg.hat.ay < h).toBe(true); }
    for (const [pose, e] of Object.entries(cfg.poses)) {
      const frames = (e.f || []).map((a, i) => [a, [p.base + 'anim/' + pose + '_' + i + '.png', p.base + pose + '_' + i + '.png']]);
      if (e.s) frames.push([e.s, [p.base + pose + '.png']]);
      for (const [a, files] of frames) {
        if (!a) continue; // null: the head is not followed on this frame (no hat)
        const f = files.find(existsSync); expect(f).toBeTruthy();
        const [w, h] = png(f);
        expect(a[0] >= 0 && a[0] < w && a[1] >= 0 && a[1] < h).toBe(true);
      }
    }
  }
});
test('hat lookup: frame anchor, still fallback, rig head anchor turns with the head', () => {
  const h = { cfg: { sink: 9, poses: { sit: { d: 1, s: [5, 6], f: [[1, 2], [3, 4], null] }, eat: { d: 1, k: 20, s: [0, 0] } }, head: [10, 0] } };
  expect(hatPoint(h, 'sit', 1)).toEqual([3, 4, 1, 9]); expect(hatPoint(h, 'sit', null)).toEqual([5, 6, 1, 9]); expect(hatPoint(h, 'sit', 2)).toBeNull(); expect(hatPoint(h, 'eat', 0)[3]).toBe(20); expect(hatPoint(h, 'nope', 0)).toBeNull();
  const rg = { meta: { head: { pivot: [0, 0] } } };
  expect(rigHatPoint(h, rg, { x: 100, y: 50, a: 0 })).toEqual([110, 50]);
  const r = rigHatPoint(h, rg, { x: 0, y: 0, a: 90 }); expect(Math.round(r[0])).toBe(0); expect(Math.round(r[1])).toBe(10);
});
