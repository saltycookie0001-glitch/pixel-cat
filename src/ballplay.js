// Realistic ball play: notice (look pause) -> stalk -> crouch + wiggle -> pounce or paw bat.
// The ball only receives its impulse on the animation event (contact / land), from the paw side.
import { clamp, rand, chance, sgn } from './util.js';
import { setState, moveToward, margin } from './behaviors.js';
import { decide } from './brain.js';
import { animDur } from './anim.js';
import { flipped } from './cat.js';

// Distance from cat centre to ball centre at which a paw reaches it.
export const strikeDist = (g) => g.sprites.sit.w * g.cat.ku * 0.5 + 2;

// Paw tip offset (world units, signed for current facing) from the animation's contactPoint; falls back to strikeDist.
const contact = (g, c) => {
  const s = g.sprites.play, cp = s?.anim?.contactPoint;
  if (!cp) return null;
  const dx = (cp[0] - s.anim.frames[0].naturalWidth / 2) * c.ku;
  return flipped('play', c.face) ? -dx : dx;
};
export const batDist = (g, c) => { const o = contact(g, c); return o === null ? strikeDist(g) : Math.max(8, Math.abs(o)); };

export function startBall(g, c) {
  if (c.plays === 0) c.playLimit = 3 + Math.floor(Math.random() * 4); // loses interest after a few plays
  setState(g, 'look');
}

export function ballNotice(g, c) {
  const b = g.ball;
  if (c.cd.ball > 0 || c.stats.energy <= 12 || !(b.drag || b.speed > 30) || (g.desktop && !c.perch && c.y < g.gy - 3)) return false; // not from a raised house ground: the ball is on the floor
  startBall(g, c);
  return true;
}

// Apply the ball impulse. kind: tap (mostly) | swat (occasional) | pounce. Returns false when the paw misses.
export function strike(g, c, kind) {
  const b = g.ball, dir = c.face, o = kind === 'pounce' ? null : contact(g, c), paw = c.x + (o ?? dir * strikeDist(g));
  if (b.drag || Math.abs(b.x - paw) > 14 || b.y < g.gy + g.groundOff - b.r - 14) return false;
  const v = kind === 'swat' ? rand(110, 200) : kind === 'pounce' ? rand(45, 120) : rand(22, 60);
  b.vx = b.vx * 0.3 + dir * v;
  b.vy = kind === 'swat' ? -rand(30, 90) : 0; // taps roll; swats pop up a little. Spin follows from vx (rot += vx*dt/r).
  g.fx.emit('star', b.x - 1, b.y - 7, { life: 0.35 });
  g.audio.chirp();
  c.stats.mood = Math.min(100, c.stats.mood + 2.5);
  c.stats.energy = Math.max(0, c.stats.energy - 1);
  c.plays++;
  c.cd.ball = 0;
  return true;
}

function lose(g, c) {
  c.plays = 0; c.cd.ball = rand(45, 90);
  setState(g, 'sit');
}

export const BALL_ENTER = {
  look(g, c) { c.vx = 0; c.dur = rand(0.25, 0.35); },
  stalk(g, c) { c.pose = Math.abs(c.vx) > 6 ? 'walk' : 'sit'; }, // never start on a standing walk pose
  crouch(g, c) { // animated pounce frames 0-2 = real crouch + wiggle loop; fallback is a squashed sit
    c.vx = 0; c.dur = rand(0.45, 0.85); c.cd.act = 0;
    if (g.sprites.pounce?.anim) { c.pose = 'pounce'; c.hold = [1, 2]; }
  },
  bat(g, c) { c.vx = 0; c.dur = Math.max(0.75, animDur(g.sprites, 'play') + 0.15); c.batted = false; c.expect('contact', 0.25); },
};

export const BALL_UPDATE = {
  look(g, c) { // head-turn pause: freeze, then stalk
    c.vx = 0;
    if (c.t > c.dur) { c.chaseT = 0; setState(g, 'stalk'); }
  },
  stalk(g, c, dt) {
    const b = g.ball, s = c.stats, D = batDist(g, c);
    c.chaseT += dt;
    if (c.chaseT > 25 || s.energy < 8 || (c.plays >= c.playLimit && !b.drag)) return lose(g, c);
    const dx = b.x - c.x, d = Math.abs(dx), side = sgn(c.x - b.x) || -c.face; // approach from the cat's own side, never across the ball
    const grounded = b.y > g.gy + g.groundOff - b.r - 14;
    let speed = d > 110 || b.speed > 25 ? 78 : 22, stand = D; // slow stalk when close to a resting ball
    if (b.drag) { stand = 40; speed = d > 120 ? 70 : 30; }
    let tx = b.x + side * stand;
    if (tx < margin(g) || tx > g.W - margin(g)) tx = b.x - side * stand; // ball against a wall: stand on the open side (no rattling)
    const arrived = moveToward(g, c, dt, tx, speed, 2); // the ball lives on the floor line (the cat jumped down to it first)
    if (b.drag || !grounded) return;
    if (b.speed > 45 && d < D + 40 && c.cd.act <= 0) { // rolling ball close by: pounce at where it is going
      return setState(g, 'pounce', { tx: b.x + b.vx * 0.3 - sgn(b.vx || dx) * D * 0.9, kind: 'ball', wind: 0.3 });
    }
    if (arrived && b.speed < 14) setState(g, 'crouch');
  },
  crouch(g, c) { // stalking stance: butt wiggle
    c.vx = 0;
    if (c.pose === 'sit') { c.ox = Math.sin(c.t * 38) * 0.9; c.sx = 1.08; c.sy = 0.86; } // fallback low crouch, butt wiggle
    const b = g.ball, dx = b.x - c.x;
    c.face = sgn(dx) || c.face;
    if (c.t < c.dur) return;
    c.ox = 0;
    if (b.speed > 40 || chance(0.4)) setState(g, 'pounce', { tx: b.x + b.vx * 0.3 - c.face * strikeDist(g) * 0.9, kind: 'ball', wind: 0 });
    else setState(g, 'bat');
  },
  bat(g, c) { // sitting paw bat: impulse exactly on the contact event
    c.vx = 0;
    if (!c.batted && c.took('contact')) { c.batted = true; strike(g, c, chance(0.2) ? 'swat' : 'tap'); }
    if (c.t > c.dur) { if (c.plays >= c.playLimit) lose(g, c); else decide(g, c); }
  },
};
