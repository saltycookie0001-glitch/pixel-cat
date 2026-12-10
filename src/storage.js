// Persists cat stats + sound preference in localStorage (validated on load).
const KEY = 'pixel-cat-v1';
const TRAITS = ['playful', 'lazy', 'cuddly', 'curious'];
const trait = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : null);
const num = (v, d) => (Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : d);

export function load() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* corrupt or blocked: use defaults */ }
  return {
    mood: num(s.mood, 70), energy: num(s.energy, 80), hunger: num(s.hunger, 70), appetite: num(s.appetite, 20),
    sound: typeof s.sound === 'boolean' ? s.sound : null, // null = not chosen yet
    quiet: typeof s.quiet === 'boolean' ? s.quiet : true, // "Quieter during calls", default on
    dismissed: typeof s.dismissed === 'string' && /^\d+\.\d+\.\d+$/.test(s.dismissed) ? s.dismissed : '', // update cloud hidden up to this version
    t: Number.isFinite(s.t) ? s.t : 0,
    traits: s.traits && TRAITS.every((k) => trait(s.traits[k]) !== null) ? Object.fromEntries(TRAITS.map((k) => [k, trait(s.traits[k])])) : null, // null = roll new personality
  };
}

export function save(stats, sound, traits, quiet = true, dismissed = '') {
  try {
    localStorage.setItem(KEY, JSON.stringify({
      mood: +stats.mood.toFixed(1), energy: +stats.energy.toFixed(1), hunger: +stats.hunger.toFixed(1), appetite: +stats.appetite.toFixed(1),
      sound, t: Date.now(), traits, quiet, dismissed,
    }));
  } catch { /* private mode / quota: ignore */ }
}
