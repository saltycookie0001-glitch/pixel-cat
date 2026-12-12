// Persists per-pet stats and shared preferences in localStorage under ONE key (validated on load).
// v2 shape: { v: 2, prefs: { sound, quiet, dismissed }, pets: { cat: {...stats, traits}, panda: {...} } }, written with a single setItem.
// The old key 'pixel-cat-v1' is never deleted. It is only read once (migration) and, in 2.0.x, mirrored on every save so a rollback to 1.x keeps the cat.
// ponytail: the mirror write is rollback safety for 2.0.x; remove it (and the legacy read) in v2.2.
import { LIFE_KEY, parseLife } from './life.js';
export const KEY = 'pixel-pet-v2', LEGACY = 'pixel-cat-v1';
const PET_IDS = ['cat', 'panda', 'dragon'];
const TRAITS = ['playful', 'lazy', 'cuddly', 'curious'];
const trait = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : null);
const num = (v, d) => (Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : d);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const parse = (raw) => { try { return obj(JSON.parse(raw)); } catch { return null; } };

// One pet's saved record, every field validated. Unknown or corrupt fields fall back to defaults (traits null = roll a new personality).
const petRec = (s) => {
  s = obj(s) || {};
  return {
    mood: num(s.mood, 70), energy: num(s.energy, 80), hunger: num(s.hunger, 70), appetite: num(s.appetite, 20),
    t: Number.isFinite(s.t) ? s.t : 0,
    traits: obj(s.traits) && TRAITS.every((k) => trait(s.traits[k]) !== null) ? Object.fromEntries(TRAITS.map((k) => [k, trait(s.traits[k])])) : null,
  };
};
const prefsRec = (s) => {
  s = obj(s) || {};
  return {
    sound: typeof s.sound === 'boolean' ? s.sound : null, // null = not chosen yet
    quiet: typeof s.quiet === 'boolean' ? s.quiet : true, // "Quieter during calls", default on
    dismissed: typeof s.dismissed === 'string' && /^\d+\.\d+\.\d+$/.test(s.dismissed) ? s.dismissed : '', // update cloud hidden up to this version
  };
};

// The v2 object from raw text, or null when it is missing, corrupt or not v2. Pet ids this version does not know are kept untouched.
export function parseV2(raw) {
  const o = parse(raw);
  if (!o || o.v !== 2 || !obj(o.pets)) return null;
  return { v: 2, prefs: prefsRec(o.prefs), pets: Object.fromEntries(Object.keys(o.pets).filter((id) => obj(o.pets[id])).map((id) => [id, PET_IDS.includes(id) ? petRec(o.pets[id]) : o.pets[id]])) };
}
// True when the saved data was written by a NEWER version (v > 2): this version must never overwrite it.
export const isFuture = (raw) => { const o = parse(raw); return !!o && Number.isFinite(o.v) && o.v > 2; };
let warned = false;

// Pure. A valid v2 wins. Otherwise: cat <- legacy stats + traits, prefs <- legacy, panda starts fresh (absent = rolls its own traits),
// except when the panda is the active pet at migration time: it gets the legacy stats (not the traits). Corrupt input gives defaults.
export function migrate(legacyRaw, v2Raw, choice) {
  const v2 = parseV2(v2Raw);
  if (v2) return v2;
  const old = parse(legacyRaw);
  if (!old) return { v: 2, prefs: prefsRec(null), pets: {} };
  const cat = petRec(old);
  return { v: 2, prefs: prefsRec(old), pets: { cat, ...(choice === 'panda' ? { panda: { ...cat, traits: null } } : {}) } };
}

// The old single-record shape that 1.x reads.
export const legacyShape = (cat, prefs) => ({ ...cat, ...prefs });

const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode / quota: ignore */ } };

export function load(petId = 'cat') {
  const v2Raw = get(KEY), legacyRaw = get(LEGACY);
  const future = isFuture(v2Raw);
  const st = migrate(legacyRaw, future ? null : v2Raw, petId);
  if (future) return { ...(st.pets[petId] || petRec(null)), ...st.prefs }; // read only: see save()
  if (!parseV2(v2Raw) && parse(legacyRaw)) put(KEY, st); // migrated now: keep the result (the legacy key stays untouched)
  return { ...(st.pets[petId] || petRec(null)), ...st.prefs };
}

export function save(petId, stats, sound, traits, quiet = true, dismissed = '') {
  if (!PET_IDS.includes(petId)) return;
  const v2Raw = get(KEY);
  if (isFuture(v2Raw)) { if (!warned) { warned = true; console.warn('[storage] saved data is from a newer version: not overwriting'); } return; }
  const st = migrate(get(LEGACY), v2Raw, petId); // keeps the other pets' records, known or not
  st.pets[petId] = { mood: +stats.mood.toFixed(1), energy: +stats.energy.toFixed(1), hunger: +stats.hunger.toFixed(1), appetite: +stats.appetite.toFixed(1), t: Date.now(), traits };
  st.prefs = { sound, quiet, dismissed };
  put(KEY, st);
  if (st.pets.cat) put(LEGACY, legacyShape(st.pets.cat, st.prefs)); // ponytail: 2.0.x rollback mirror, remove in v2.2
}

// Life memory (affection, gifts: life.js) lives under its own key, so the stats keys above stay byte-identical for older builds.
export const loadLife = () => parseLife(get(LIFE_KEY));
export function saveLife(life) { // false when nothing was written (saved data from a newer version is read only)
  if (parseLife(get(LIFE_KEY)).future) return false;
  put(LIFE_KEY, life); return true;
}
