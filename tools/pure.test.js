// Run: bun test tools/pure.test.js  (pure helpers: daily rhythm and real-time appetite; time is injected)
import { test, expect } from 'bun:test';
import { load } from '../src/storage.js';
import { hourNow, sleepNudge, zoomNudge, catchUp, tickAppetite, MAX_AWAY_S, RISE_PER_S } from '../src/rhythm.js';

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
  const put = (v) => { globalThis.localStorage = { getItem: () => v }; return load().appetite; };
  expect(put(null)).toBe(20);
  expect(put('{not json')).toBe(20);
  expect(put(JSON.stringify({ appetite: 'x' }))).toBe(20);
  expect(put(JSON.stringify({ appetite: -5 }))).toBe(0);
  expect(put(JSON.stringify({ appetite: 1e9 }))).toBe(100);
  expect(put(JSON.stringify({ appetite: 42.5 }))).toBe(42.5);
});
test('appetite catch-up: normal, long absence, clock jumps', () => {
  const now = 1e12;
  expect(catchUp(10, now - 3600e3, now)).toBeCloseTo(10 + 3600 * RISE_PER_S, 5);
  expect(catchUp(10, now - 30 * 24 * 3600e3, now)).toBeCloseTo(10 + MAX_AWAY_S * RISE_PER_S, 5); // a month away: capped
  expect(catchUp(10, now + 5 * 3600e3, now)).toBe(10); // clock moved back: nothing
  expect(catchUp(10, NaN, now)).toBe(10);
  expect(catchUp(95, now - 3600e3, now)).toBe(100);
});
