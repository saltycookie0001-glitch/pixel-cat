// Life memory at run time: loads life.js records, counts the day's care, rolls the day, schedules gifts and greetings, and offers the debug hooks.
import { loadLife } from './storage.js';
import { PET } from './pets.js';
import { isActive } from './behaviors.js';
import { dayKey, dayRng, rollDay, tierOf, petLife, firstGiftAt } from './life.js';
import { rec, touch, flushLife } from './liferec.js';
import { giftStep, goGift } from './gift.js';
import { planGreeting, greetStep, runGreeting } from './greet.js';

export { flushLife };
const FLUSH_S = 60;
export const SWITCH = 'pixel-pet-switch';

function checkDay(g) { // once per day (start, midnight, setDay): the day that ended pays out
  const today = dayKey(g), { rec: r, changed } = rollDay(rec(g), today);
  g.dayNow = today; g.rng = g.rng && g.rngDay === today ? g.rng : dayRng(today, PET.id); g.rngDay = today;
  if (changed) { g.life.pets[PET.id] = r; touch(g, true); }
  g.aff = rec(g).aff;
}

export function initLife(g, savedT) {
  const L = loadLife();
  g.life = L.life; g.lifeRO = L.future; g.lifeDirty = false; g.lifeT = 0; g.prevState = 'sit';
  rec(g); checkDay(g);
  g.giftAt = firstGiftAt(rec(g).aff, rec(g).ignoredRun, g.rng()); // at least 15 minutes after the start, then affection and backoff apply
  let switched = false; // a pet switch reloads the page: no greeting then (main.js marks it); a real app start greets
  try { switched = sessionStorage.getItem(SWITCH) === '1'; sessionStorage.removeItem(SWITCH); } catch { /* no session storage */ }
  if (!switched) planGreeting(g, savedT > 0 ? Date.now() - savedT : 0);
}

export function lifeStep(g, dt) {
  const c = g.cat, r = rec(g), t = r.tally;
  if (g.petting) { t.stroke += dt; g.lifeDirty = true; }
  if (isActive(c)) { t.play += dt; g.lifeDirty = true; }
  if (g.prevState === 'eat' && c.state !== 'eat') { t.feed++; touch(g, true); } // a meal finished
  g.prevState = c.state;
  giftStep(g); greetStep(g);
  if ((g.lifeT += dt) >= FLUSH_S) { g.lifeT = 0; checkDay(g); flushLife(g); }
}

// What the tray needs (desktop.js sendState): tier name, gifts, streak and the gifts by kind.
export function lifeStat(g) {
  const r = rec(g);
  return { tier: tierOf(r.aff), gifts: r.gifts.total, streak: r.streak, kinds: r.gifts.byKind };
}

// Debug hooks (window.__pixelCat): life(), setLife(patch), giftNow(kind), setDay('YYYY-MM-DD'), greet(kind).
export function lifeHooks(g) {
  const life = () => JSON.parse(JSON.stringify({ prefs: g.life.prefs, rec: rec(g), aff: g.aff, tier: tierOf(rec(g).aff), future: g.lifeRO, dirty: g.lifeDirty, day: g.dayNow,
    giftIn: Number.isFinite(g.giftAt) ? Math.round(g.giftAt - g.time) : null, gift: g.gift && { id: g.gift.id, shiny: g.gift.shiny, phase: g.gift.phase, x: g.gift.x }, greetPlan: g.greetPlan, stat: lifeStat(g) }));
  return {
    life,
    setLife(patch = {}) {
      const r = rec(g), { prefs, ...p } = patch;
      g.life.pets[PET.id] = petLife({ ...r, ...p, tally: { ...r.tally, ...p.tally }, gifts: { ...r.gifts, ...p.gifts } });
      if (prefs) Object.assign(g.life.prefs, prefs);
      g.aff = rec(g).aff; touch(g, true); return life();
    },
    giftNow(kind, shiny) { goGift(g, g.cat, { kind, shiny }); return life(); },
    setDay(date) { g.clock = () => new Date(date + 'T12:00:00'); checkDay(g); return life(); },
    greet(kind) { runGreeting(g, kind); return life(); },
  };
}
