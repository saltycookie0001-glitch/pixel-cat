// Run: bun test tools/flame.test.js
import { test, expect } from 'bun:test';
import { createFlames, breathe, spit, update, draw, active, CAP } from '../src/flame.js';

const B = { w: 400, h: 200 };
const run = (s, t, dt = 1 / 60) => { for (let i = 0; i < t / dt; i++) update(s, dt, B); };

test('idle state is inactive', () => { expect(active(createFlames(1))).toBe(false); });
test('breathe creates particles, then goes inactive after stream + fade', () => {
  const s = createFlames(1); breathe(s, 100, 100, 1);
  expect(active(s)).toBe(true);
  run(s, 0.5); expect(s.list.length).toBeGreaterThan(10);
  expect(s.list.some((p) => p.x > 100)).toBe(true);
  run(s, 3); expect(active(s)).toBe(false);
});
test('breathe left goes left', () => {
  const s = createFlames(2); breathe(s, 300, 100, -1); run(s, 0.4);
  expect(s.list.filter((p) => p.k === 'f').every((p) => p.x < 301)).toBe(true);
});
test('spit moves in dir and is culled at the edge', () => {
  const s = createFlames(3); spit(s, 50, 100, 1, { life: 10 });
  const x0 = s.list[0].x; run(s, 0.5);
  const b = s.list.find((p) => p.k === 'ball'); expect(b.x).toBeGreaterThan(x0 + 80);
  run(s, 3); expect(active(s)).toBe(false);
  spit(s, 350, 100, -1); run(s, 4); expect(active(s)).toBe(false);
});
test('spit speed is 180-260', () => {
  const s = createFlames(4); spit(s, 0, 100, 1); const v = Math.abs(s.list[0].vx);
  expect(v).toBeGreaterThanOrEqual(180); expect(v).toBeLessThanOrEqual(260);
});
test('particle cap respected', () => {
  const s = createFlames(5);
  for (let i = 0; i < 12; i++) { breathe(s, 100, 100, 1, { rate: 400 }); spit(s, 100, 100, 1); }
  for (let i = 0; i < 120; i++) { update(s, 1 / 60, B); expect(s.list.length).toBeLessThanOrEqual(CAP); }
});
test('dt=0 is stable', () => {
  const s = createFlames(6); breathe(s, 100, 100, 1); run(s, 0.3);
  const snap = JSON.stringify(s.list); update(s, 0, B); update(s, -1, B);
  expect(JSON.stringify(s.list)).toBe(snap);
});
test('deterministic with seed', () => {
  const a = createFlames(9), b = createFlames(9);
  for (const s of [a, b]) { breathe(s, 10, 10, 1); spit(s, 10, 10, 1); run(s, 0.7); }
  expect(JSON.stringify(a.list)).toBe(JSON.stringify(b.list));
});
test('draw snaps to the pixel grid and restores alpha', () => {
  const s = createFlames(7); breathe(s, 100, 100, 1); spit(s, 100, 100, 1); run(s, 0.4);
  const calls = []; const ctx = { fillRect: (...a) => calls.push(a), fillStyle: '', globalAlpha: 1 };
  draw(ctx, s, 4); expect(calls.length).toBeGreaterThan(5);
  for (const c of calls) for (const v of c) expect(Number.isInteger(v)).toBe(true);
  expect(ctx.globalAlpha).toBe(1);
});
