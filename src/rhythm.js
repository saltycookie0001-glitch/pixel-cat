// Daily rhythm + slow hunger: pure helpers (no DOM) so they can be unit-tested (tools/pure.test.js). Hours are local clock hours, 0-24 (may be fractional).
import { clamp } from './util.js';

// Time of day nudges the brain's scores a little; it never forces anything.
export const hourNow = (g) => { const d = (g.clock ? g.clock() : new Date()); return g.hourOverride ?? d.getHours() + d.getMinutes() / 60; }; // test hooks: g.hourOverride (hour) or g.clock (() => Date)
export const sleepNudge = (h) => (h >= 23 || h < 6 ? 25 : h >= 13 && h < 15 ? 10 : 0); // night, and the early-afternoon nap
export const zoomNudge = (h) => ((h >= 6 && h < 8) || (h >= 18 && h < 20) ? 1 : (h >= 5 && h < 6) || (h >= 8 && h < 9) || (h >= 20 && h < 22) ? 0.5 : 0.1); // morning and evening "zoomies"

// Warm window glow at night: 0 by day, ramps up 18-20 h, full until 5:30, fades out by 7 h.
export const windowGlow = (h) => (h >= 20 || h < 5.5 ? 1 : h >= 18 ? (h - 18) / 2 : h < 7 ? 1 - (h - 5.5) / 1.5 : 0);

// Appetite: 0 = full, 100 = very hungry (stats.appetite, saved). Rises with play time: 100 in 3 hours. The older stats.hunger is short-term fullness.
// Never harmful: capped, no mood penalty; a hungry cat only meows now and then and waits by the bowl until it is filled.
export const HUNGRY = 60, RISE_PER_S = 100 / (3 * 3600), MAX_AWAY_S = 2 * 3600;
export const tickAppetite = (s, dt) => { s.appetite = clamp(s.appetite + RISE_PER_S * dt, 0, 100); };
// On start: add the time away. A clock that jumped back adds nothing; a long absence (or a clock that jumped far forward) adds at most MAX_AWAY_S.
export function catchUp(appetite, savedAt, now = Date.now()) {
  const away = (now - savedAt) / 1000;
  return clamp(appetite + (Number.isFinite(away) && away > 0 ? Math.min(away, MAX_AWAY_S) * RISE_PER_S : 0), 0, 100);
}
