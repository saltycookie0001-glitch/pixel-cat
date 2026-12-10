// Blinking: natural blinks + slow "cat kiss" blink. Drives cat.eye = 'open' | 'half' | 'closed'.
// Variants come from sprites[pose].half / .closed; poses without them simply never blink.
import { rand, chance } from './util.js';

const NATURAL = [['half', 0.05], ['closed', 0.09], ['half', 0.05], ['open', 0.12]];
const SLOW = [['half', 0.25], ['closed', 0.7], ['half', 0.25], ['open', 0.05]];
const KISS = [['half', 0.2], ['closed', 0.4], ['half', 0.2], ['open', 0.05]]; // ~0.85 s: the slow blink back at a double-click, or unprompted at the user
const KISS_EVERY = 60, KISS_COOLDOWN = 150, PURR_S = 3; // unprompted: about once a minute of calm company, never twice within 150 s
const CALM_RADIUS_PX = 180, STILL_PX = 6, STILL_TIME = 1.5, COOLDOWN = 8;

export class Blinker {
  constructor() { this.seq = []; this.slow = false; this.next = rand(2.5, 6); this.still = 0; this.anchor = null; this.cool = 0; this.kissCool = 0; this.purr = false; }

  // Double-click answer: a slow blink back, then a short purr. false when the cat cannot do it now (not sitting, no eye sprites, already blinking).
  slowAt(g) {
    if (g.cat.state !== 'sit' || !this.can(g) || this.seq.length) return false;
    this.start(KISS, true); this.purr = true; this.kissCool = KISS_COOLDOWN;
    return true;
  }

  can(g) {
    const c = g.cat, s = g.sprites[c.pose];
    if (!s || !s.half || !s.closed || c.state === 'sleep' || c.pose === 'sleep') return false;
    if (s.anim) return (!s.anim.headMoves || !!s.anim.eyeRects || !!s.anim.headOffsets) && !!s.anim.eyeRect && c.pose !== 'run'; // eye patch pasted at eyeRect; skipped when the head moves
    return !(c.pose === 'walk' && s.frames);
  }

  start(seq, slow) { this.seq = seq.map((x) => x.slice()); this.slow = slow; }

  stop(c) { this.seq = []; this.slow = false; this.purr = false; c.eye = 'open'; }

  update(g, dt) {
    const c = g.cat;
    this.cool = Math.max(0, this.cool - dt); this.kissCool = Math.max(0, this.kissCool - dt);
    if (!this.can(g) || (this.slow && c.state !== 'sit')) { if (this.seq.length) this.stop(c); this.purr = false; c.eye = 'open'; this.still = 0; return; }
    if (this.seq.length) {
      c.eye = this.seq[0][0];
      this.seq[0][1] -= dt;
      if (this.seq[0][1] <= 0) {
        this.seq.shift();
        if (!this.seq.length) {
          c.eye = 'open';
          if (this.slow) { // reward
            this.slow = false; this.cool = COOLDOWN;
            if (this.purr) { this.purr = false; c.purrUntil = g.time + PURR_S; }
            g.fx.emit('heart', c.x + c.face * 6, c.box(g.sprites, c.y).t + 6, { life: 1.1 });
            c.stats.mood = Math.min(100, c.stats.mood + 3);
          }
          this.next = rand(2.5, 6);
        }
      }
      return;
    }
    // slow blink trigger: pointer near, still, cat calm
    const k = g.cssU, p = g.pointer, calm = c.state === 'sit' && c.t > 0.5 && !g.petting && !g.laser.on && !g.ball.drag;
    if (p && calm && this.cool <= 0 && Math.abs(p.x - c.x) < CALM_RADIUS_PX * k && Math.abs(p.y - (c.box(g.sprites, c.y).t + 10)) < CALM_RADIUS_PX * k) {
      if (!this.anchor || Math.hypot(p.x - this.anchor.x, p.y - this.anchor.y) > STILL_PX * k) { this.anchor = { x: p.x, y: p.y }; this.still = 0; }
      else if ((this.still += dt) >= STILL_TIME) { this.still = 0; this.start(SLOW, true); return; }
    } else { this.anchor = null; this.still = 0; }
    if (calm && this.cool <= 0 && this.kissCool <= 0 && c.stats.mood >= 60 && c.stats.energy >= 30 && g.pointer && g.time - g.pointerT < 90 && chance(dt / KISS_EVERY)) { // content cat, user around
      this.kissCool = KISS_COOLDOWN; this.start(KISS, true); return;
    }
    if ((this.next -= dt) <= 0) {
      const one = NATURAL;
      this.start(chance(0.15) ? one.concat(one) : one, false);
    }
  }
}
