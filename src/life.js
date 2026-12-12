// Life memory (pure, no DOM): affection, daily care, streak, gifts and the gift scheduler. Saved under its OWN key (storage.js loadLife/saveLife):
// { v: 1, prefs: { surprises, cursor }, pets: { <id>: { aff, streak, lastDay, tally, gifts: { total, byKind }, ignoredRun, milestones, sulkDay } } }.
// 'pixel-pet-v2' and 'pixel-cat-v1' are never touched, so an older build keeps all its data.
import { clamp } from './util.js';
import { GIFTS_BY_PET } from './items.js';

export const LIFE_KEY = 'pixel-pet-life';
export const AFF = { min: 15, max: 100, start: 40 };
const PET_IDS = ['cat', 'panda', 'dragon'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const num = (v, d, lo, hi) => (Number.isFinite(v) ? clamp(v, lo, hi) : d);
const int = (v, hi = 1e6) => (Number.isFinite(v) ? Math.floor(clamp(v, 0, hi)) : 0);
const parse = (raw) => { try { return obj(JSON.parse(raw)); } catch { return null; } };

export const newTally = () => ({ stroke: 0, feed: 0, play: 0, gift: 0, offered: 0 });
export const defaultPet = () => ({ aff: AFF.start, streak: 0, lastDay: '', tally: newTally(), gifts: { total: 0, byKind: {} }, ignoredRun: 0, milestones: [], sulkDay: '' });

// One pet's record, every field validated. Corrupt fields fall back to defaults.
export function petLife(s) {
  s = obj(s) || {};
  const t = obj(s.tally) || {}, gf = obj(s.gifts) || {}, bk = obj(gf.byKind) || {};
  return {
    aff: num(s.aff, AFF.start, AFF.min, AFF.max), streak: int(s.streak, 9999), lastDay: DAY.test(s.lastDay) ? s.lastDay : '',
    tally: { stroke: num(t.stroke, 0, 0, 1e5), feed: int(t.feed, 1e4), play: num(t.play, 0, 0, 1e5), gift: int(t.gift, 1e4), offered: int(t.offered, 1e4) },
    gifts: { total: int(gf.total), byKind: Object.fromEntries(Object.keys(bk).filter((k) => /^[a-z]{1,12}$/.test(k)).slice(0, 16).map((k) => [k, int(bk[k])])) },
    ignoredRun: int(s.ignoredRun, 99),
    milestones: Array.isArray(s.milestones) ? [...new Set(s.milestones.filter((m) => typeof m === 'string' && /^[a-z0-9]{1,8}$/.test(m)))].slice(0, 16) : [],
    sulkDay: DAY.test(s.sulkDay) ? s.sulkDay : '',
  };
}
export const defaultLife = () => ({ v: 1, prefs: { surprises: true, cursor: true }, pets: {} });

// { life, future } from raw text. Missing, corrupt or a non-v1 shape gives defaults. A NEWER version (v > 1) is read the best we can but flagged:
// storage.js must then never write it back. Pet ids this version does not know are kept untouched.
export function parseLife(raw) {
  const o = parse(raw);
  // a newer or unknown version marker (number > 1, or any string) is flagged first, so EVERY early exit below stays read only
  const future = !!o && ((Number.isFinite(o.v) && o.v > 1) || typeof o.v === 'string');
  if (!o || !Number.isFinite(o.v) || o.v < 1 || !obj(o.pets)) return { life: defaultLife(), future };
  const p = obj(o.prefs) || {};
  return {
    future,
    life: { v: 1, prefs: { surprises: typeof p.surprises === 'boolean' ? p.surprises : true, cursor: typeof p.cursor === 'boolean' ? p.cursor : true },
      pets: Object.fromEntries(Object.keys(o.pets).filter((id) => obj(o.pets[id])).map((id) => [id, PET_IDS.includes(id) ? petLife(o.pets[id]) : o.pets[id]])) },
  };
}

// ---- days and seeded random ----
const p2 = (n) => String(n).padStart(2, '0');
export function dayKey(g) { // local calendar day; g.clock (() => Date) is the test hook
  let d = g?.clock ? g.clock() : new Date();
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) d = new Date();
  return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
}
const utc = (k) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const dayDiff = (a, b) => Math.round((utc(b) - utc(a)) / 864e5); // whole days from day a to day b (negative = b is earlier)
export function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function mulberry32(a) {
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const dayRng = (day, pet) => mulberry32(hash(day + pet));

// ---- affection ----
// Care points of one day: stroking, meals, play and accepted gifts, at most 2 each, at most 6 in all.
export const CARE_MAX = 6;
export const careGain = (t) => +Math.min(CARE_MAX, Math.min(2, t.stroke / 40) + Math.min(2, t.feed * 0.7) + Math.min(2, t.play / 90) + Math.min(2, t.gift)).toFixed(2);

// Once per day (at the start or when the day changes): apply the care of the day that ended, then the absence, then reset the tally.
// A saved day in the future (the clock went back) changes nothing. Returns { rec, changed }.
export function rollDay(rec, today) {
  if (!DAY.test(today)) return { rec, changed: false };
  if (!rec.lastDay) return { rec: { ...rec, lastDay: today, streak: Math.max(1, rec.streak) }, changed: true };
  const d = dayDiff(rec.lastDay, today);
  if (d < 0) return { rec: { ...rec, lastDay: today, tally: newTally() }, changed: true }; // the clock went back: restart from today, affection unchanged
  if (d === 0) return { rec, changed: false };
  const aff = clamp(rec.aff + careGain(rec.tally) - (d >= 2 ? 2 * d : 0), AFF.min, AFF.max);
  return { rec: { ...rec, aff: +aff.toFixed(2), streak: d === 1 ? rec.streak + 1 : 1, lastDay: today, tally: newTally() }, changed: true };
}
export const addAff = (rec, n) => ({ ...rec, aff: +clamp(rec.aff + n, AFF.min, AFF.max).toFixed(2) });

const TIERS = [[80, 'Bonded'], [55, 'Close'], [30, 'Friendly'], [0, 'Shy']];
export const tierOf = (aff) => TIERS.find(([lo]) => aff >= lo)[1];
export const moodBias = (aff) => clamp(((aff - 50) / 50) * 7, -7, 7); // shifts the mood baseline (driftStats bias)
export const cuddlyTerm = (aff) => (aff - 50) / 250; // added to the cuddly trait in the brain's scoring

// How the pet greets after time away (null = nothing). Sulking (back turned) only after a day away with low affection, once per day.
export function greetKind(aff, awayMs, sulkDay, today) {
  if (!(awayMs >= 15 * 60e3)) return null;
  if (aff >= 70) return 'trot';
  if (aff >= 35) return 'stretch';
  return awayMs > 24 * 3600e3 && sulkDay !== today ? 'sulk' : null;
}

// ---- gifts ----
export const GIFT = { firstS: 900, gapMin: 25 * 60, gapMax: 60 * 60, ignoreS: 180, perDay: 3, shinyOdds: 12 };
export const gapScale = (aff) => (aff < 35 ? 1.5 : aff >= 70 ? 0.7 : 1);
// Seconds until the next gift: 25 to 60 min (r = 0..1), scaled by affection; three ignored gifts in a row double it.
export const giftGap = (aff, ignoredRun, r) => (GIFT.gapMin + r * (GIFT.gapMax - GIFT.gapMin)) * gapScale(aff) * (ignoredRun >= 3 ? 2 : 1);
// May a gift appear now? x: { now, at, offered, surprises, calm, sleeping, hungry, energy, mood, floor, busy } (busy: bowl, laser or ball in play).
export const giftReady = (x) => !!x.surprises && x.now >= x.at && x.offered < GIFT.perDay && !x.calm && !x.sleeping && !x.hungry && x.energy >= 40 && x.mood >= 40 && !!x.floor && !x.busy;
// First gift: at least 15 minutes after the start, and never sooner than the normal gap (affection and ignore backoff apply).
export const firstGiftAt = (aff, ignoredRun, r) => Math.max(GIFT.firstS, giftGap(aff, ignoredRun, r));
// Random source for one gift pick: seeded by day, pet and how many gifts were offered today, so a restart does not repeat the same gift.
export const giftRng = (day, pet, offered) => mulberry32(hash(day + ':' + pet + ':gift' + offered));
export function pickGift(pet, r1, r2) {
  const list = GIFTS_BY_PET[pet] || GIFTS_BY_PET.cat;
  return { id: list[Math.min(list.length - 1, Math.floor(r1 * list.length))], shiny: r2 * GIFT.shinyOdds < 1 };
}
