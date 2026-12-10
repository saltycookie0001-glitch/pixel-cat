// Reactions to the player: petting, clicking.
import { setState } from './behaviors.js';
import { rand } from './util.js';

const PETTABLE = new Set(['sit', 'groom', 'stretch']);

export function reactToPet(g, dt) {
  const c = g.cat;
  if (!g.petting) return;
  c.idle = 0;
  if (c.cd.pet > 0) { c.stats.mood = Math.max(0, c.stats.mood - 2 * dt); return; } // over-petted: sulking
  if (c.state === 'sleep') {
    c.stats.mood = Math.min(100, c.stats.mood + 3 * dt);
    c.heartT = (c.heartT || 0) - dt;
    if (c.heartT <= 0) { c.heartT = 0.8; g.fx.emit('heart', c.x + rand(-6, 6), c.box(g.sprites, c.y).t); }
  } else if (PETTABLE.has(c.state) || (c.state === 'walk' && c.goal?.kind === 'point' && !c.goal.then)) setState(g, 'pet');
}

const HOPPY = new Set(['sit', 'groom', 'walk', 'stretch', 'pet', 'eat', 'look', 'stalk']); // clicking never turns the cat

export function onCatClick(g) {
  const c = g.cat, now = g.time;
  c.clicks = c.clicks.filter((t) => now - t < 1.6); c.clicks.push(now);
  c.idle = 0;
  if (c.state === 'sleep') return setState(g, 'grumpy');
  if (c.state === 'scared' || c.state === 'annoyed' || c.state === 'grumpy' || c.state === 'hop' || c.state === 'climb') return;
  if (c.clicks.length >= 4 && c.cd.scared <= 0) { c.clicks.length = 0; return setState(g, 'scared'); }
  if (c.clicks.length >= 2 && now - c.clicks[c.clicks.length - 2] < 0.4 && g.blinker?.slowAt(g)) return; // double-click: slow blink back, then purr
  g.audio.meow();
  c.stats.mood = Math.min(100, c.stats.mood + 1);
  if (HOPPY.has(c.state)) {
    if (c.z === 0) c.vz = 95;
    c.squash(1.12, 0.9);
  }
  g.fx.emit('heart', c.x + rand(-5, 5), c.box(g.sprites, c.y).t + 6, { life: 0.9 });
}
