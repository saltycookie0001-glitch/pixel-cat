// Greeting after time away (life.js greetKind): a fond pet trots to the cursor, a friendly one stretches and meows, a hurt one (low
// affection, over a day away) sits with its back turned for ~15 s ('sulk') until the first stroke, then hearts. It waits for a quiet moment
// (sitting, not calm) and gives up after 2 minutes.
import { rand, clamp } from './util.js';
import { setState, margin } from './behaviors.js';
import { surfacesOf, project } from './legs.js';
import { calm } from './calm.js';
import { greetKind, dayKey } from './life.js';
import { rec, touch } from './liferec.js';

const ENTER = {}, UPDATE = {};
ENTER.sulk = (g, c) => { c.vx = 0; c.pose = 'backsit'; c.dur = 15; };
UPDATE.sulk = (g, c) => {
  c.vx = 0;
  if (g.petting) { hearts(g, 4); g.audio.meow({ kind: 'soft' }); c.stats.mood = Math.min(100, c.stats.mood + 4); setState(g, 'sit'); }
  else if (c.t > c.dur) setState(g, 'sit');
};
export const SULKSTATE = { enter: ENTER, update: UPDATE, pose: { sulk: 'backsit' } };

const hearts = (g, n) => { const c = g.cat, t = c.box(g.sprites, c.y).t; for (let i = 0; i < n; i++) g.fx.emit('heart', c.x + rand(-8, 8), t + 4 - i * 2, { life: 1.1 }); };

// Decide at start: g.greetPlan = { kind, until }.
export function planGreeting(g, awayMs) {
  const r = rec(g), kind = g.life.prefs.surprises ? greetKind(r.aff, awayMs, r.sulkDay, dayKey(g)) : null;
  g.greetPlan = kind && { kind, until: g.time + 120 };
}

export function runGreeting(g, kind) {
  const c = g.cat, p = g.pointer;
  if (kind === 'sulk') { rec(g).sulkDay = dayKey(g); touch(g, true); return setState(g, 'sulk'); }
  if (kind === 'trot' && g.life.prefs.cursor && p && g.time - g.pointerT < 60) {
    const m = margin(g);
    return setState(g, 'walk', { goal: { kind: 'point', x: clamp(p.x, m, g.W - m), sid: g.desktop ? project(surfacesOf(g), p.x, p.y).id : undefined, speed: 70, stop: 30,
      cb: () => { hearts(g, 3); g.audio.meow({ kind: 'soft' }); } } });
  }
  if (kind === 'trot') { hearts(g, 3); g.audio.meow({ kind: 'soft' }); return; } // no cursor to run to
  c.greet = true; setState(g, 'stretch'); // the stretch ends with a soft meow (behaviors.js)
}

export function greetStep(g) {
  const p = g.greetPlan, c = g.cat;
  if (!p) return;
  if (g.time > p.until) { g.greetPlan = null; return; }
  if (g.time < 3 || c.state !== 'sit' || c.t < 0.5 || c.z !== 0 || c.inHouse || c.perch || calm(g)) return;
  g.greetPlan = null; runGreeting(g, p.kind);
}
