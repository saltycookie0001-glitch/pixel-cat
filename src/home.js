// The doorway (Electron pet only): the cat walks into the house with the back view and out with the front view, the front layer
// (house_front.png) covers it in the door frame. Life inside: glowing window at night, eyes in the dark, clicks, hiding when scared.
// States: enter, leave, hide. Needs house_front.png + house.json + backwalk/frontwalk sprites; without them: the old fade-out in the door.
import { clamp, rand, chance, approach } from './util.js';
import { setState } from './behaviors.js';
import { homeSid } from './legs.js';
import { hourNow, windowGlow } from './rhythm.js';
import { alphaOf } from './cat.js';

const IN_SPEED = 11, OUT_SPEED = 11, DEEP = 7, TURN_T = 0.5, MAX_DARK = 0.88, MIN_SIZE = 0.55; // MIN_SIZE: the cat is this big (of 1) deep in the doorway: the small house only fits a small cat // speeds: world units/s on screen; DEEP: depth walked into the dark (units)
const DEPTH = 0.6, STRIDE = 0.8; // as behaviors.js: up/down the screen is foreshortened
const INSIDE = new Set(['sleep', 'enter', 'leave', 'hide']);
export const staysIn = (name) => INSIDE.has(name); // states that keep a cat in the house (anything else brings it out)

export const layersOk = (g) => !!(g.house && g.houseFrontCv && g.sprites.backwalk?.anim && g.sprites.frontwalk?.anim);
const ready = (g) => g.desktop && !!g.house;

// z's float up out of the door, from the top of the opening
export const zOrigin = (g) => { const d = g.house.dbox; return { x: (d.l + d.r) / 2 - 2, y: d.t + 4 }; };

// Walk cycle by distance, like moveToward (behaviors.js): vx follows the door line, vy is up (-1) or down (+1) the screen.
function depthStep(g, c, dir, speed, dt) {
  c.vx = clamp((g.house.door - c.x) * 4, -8, 8); c.vy = dir * speed;
  c.stride += (Math.hypot(c.vx, c.vy) * dt) / (g.sprites.walk.w * STRIDE * DEPTH * c.ku);
  c.bobY = (-1.5 / g.P) * Math.abs(Math.sin(2 * Math.PI * (c.stride - 0.125)));
}
// 0 = lit (outside the sill), 1 = deep in the dark: how far the cat has walked into the doorway
const depth = (g, c) => clamp((g.house.fy + 4 - c.y) / (DEEP + 4), 0, 1);

export function intoHouse(g, c) {
  const H = g.house;
  Object.assign(c, { inHouse: true, fade: 0, dark: 0, x: H.door, y: H.by, vx: 0, vy: 0, bobY: 0 });
  setState(g, c.hiding ? 'hide' : 'sleep');
}

// Called by setState when the cat leaves the house for any other state. Returns true when it started the walk out (then runs the wanted state).
export function exitHouse(g, c, name, o) {
  const H = g.house;
  c.inHouse = false;
  if (!layersOk(g)) { c.x = H.door; c.y = H.by; return false; } // old way: appear at the door (fade-in)
  Object.assign(c, { x: H.door, y: H.fy - DEEP, fade: 1, zs: MIN_SIZE });
  setState(g, 'leave', { then: () => setState(g, name, o) });
  return true;
}

const ENTER = {}, UPDATE = {};
ENTER.enter = (g, c, o) => {
  c.vx = 0; c.face = 1; c.hiding = !!o.hide; c.in = layersOk(g) ? 0 : -1;
  if (c.in < 0) { c.vy = -14; c.inHouse = true; return; } // old way: steps into the dark doorway and fades
  c.pose = 'backsit'; // turns its back to the viewer
};
UPDATE.enter = (g, c, dt) => {
  if (c.in < 0) { if (c.t > 0.55) setState(g, c.hiding ? 'hide' : 'sleep'); return; }
  c.vx = c.vy = 0;
  if (c.in === 0) { c.x = approach(c.x, g.house.door, 25 * dt); if (c.t > TURN_T) c.in = 1; return; }
  c.pose = 'backwalk'; c.lastBack = c.time;
  depthStep(g, c, -1, IN_SPEED, dt);
  c.dark = depth(g, c) * MAX_DARK; c.zs = 1 - (1 - MIN_SIZE) * depth(g, c);
  if (c.y <= g.house.fy - DEEP) intoHouse(g, c);
};

ENTER.leave = (g, c, o) => { c.zs = MIN_SIZE; c.vx = 0; c.face = 1; c.pose = 'frontwalk'; c.then = o.then; c.dark = MAX_DARK; }; // appears in the dark doorway facing the viewer
UPDATE.leave = (g, c, dt) => {
  const H = g.house;
  c.pose = 'frontwalk';
  depthStep(g, c, 1, OUT_SPEED, dt);
  c.dark = depth(g, c) * MAX_DARK; c.zs = 1 - (1 - MIN_SIZE) * depth(g, c);
  if (c.y >= H.by) { c.zs = 1; c.y = H.by; c.vx = c.vy = c.bobY = 0; c.then?.(); } // then: the state that woke her (stretch, sit, ...)
};

// Hides after a scare: waits quietly in the dark (eyes peek out now and then), then comes out.
ENTER.hide = (g, c) => { c.vx = 0; c.dur = rand(25, 50); c.hiding = false; };
UPDATE.hide = (g, c) => { c.vx = 0; if (c.t > c.dur) setState(g, 'sit'); };

export const HOME = { enter: ENTER, update: UPDATE, pose: { enter: 'walk', leave: 'frontwalk', hide: 'sleep' } };

// After a scare: sometimes run for the house and hide for a while. Returns true when it did.
export function scaredHome(g, c) {
  if (!ready(g) || c.perch || !chance(0.45)) return false;
  const H = g.house;
  setState(g, 'walk', { goal: { kind: 'point', x: H.door, sid: homeSid(g), speed: 110, stop: 2, busy: true, max: 30, next: () => setState(g, 'enter', { hide: true }) } });
  return true;
}

// ---- life inside ----
const px = (ctx, P, x, y, w, h) => ctx.fillRect(Math.round(x) * P, Math.round(y) * P, w * P, h * P);

// Two small eyes in the dark doorway: open for ~3 s every ~19 s (every ~7 s while hiding), one blink, drifting a little towards the cursor.
function eyes(ctx, P, g) {
  const H = g.house, c = g.cat, per = c.state === 'hide' ? 7 : 19, ph = (g.time + 3) % per, open = 3.2;
  if (ph > open || (ph > 1.5 && ph < 1.66)) return;
  const p = g.pointer, k = H.geo.k;
  const dx = p ? clamp((p.x - H.door) / 40, -1, 1) * 2.5 * k : 0, dy = p ? clamp((p.y - H.fy) / 60, -1, 0.5) * k : 0;
  ctx.globalAlpha = Math.min(1, ph / 0.3, (open - ph) / 0.3);
  ctx.fillStyle = '#f2d068';
  const y = H.fy - 16 * k + dy, x = H.door + dx;
  px(ctx, P, x - 4 * k, y, 2 * k, 3 * k); px(ctx, P, x + 2 * k, y, 2 * k, 3 * k);
  ctx.globalAlpha = 1;
}

// Warm window at night (stronger while the cat is inside), drawn only over house pixels (source-atop), then the eyes. Called right after the house.
export function drawLife(ctx, P, g) {
  const H = g.house, G = H.geo, glow = windowGlow(hourNow(g));
  if (glow > 0) {
    const [cx, cy] = G.window, r = (G.windowBox[2] - G.windowBox[0]) / 2, a = glow * (g.cat.inHouse ? 1 : 0.7) * (0.92 + 0.08 * Math.sin(g.time * 2.1));
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    for (const [rr, al] of [[r * 1.9, 0.07], [r * 1.45, 0.1], [r * 0.82, 0.62]]) { // halo, halo, glass
      ctx.fillStyle = 'rgba(255,196,92,' + (al * a).toFixed(3) + ')';
      for (let j = -Math.ceil(rr); j <= Math.ceil(rr); j++) { const hw = Math.round(Math.sqrt(Math.max(0, rr * rr - j * j))); px(ctx, P, H.x0 + cx - hw, H.y0 + cy + j, hw * 2, 1); }
    }
    ctx.restore();
  }
  if (g.cat.inHouse) eyes(ctx, P, g);
}

// ---- clicks (desktop.js lets them through only while the cat is inside) ----
export function houseHit(g, p) {
  const H = g.house, c = g.cat;
  if (!H || !g.houseImg || !c.inHouse || g.boost) return false;
  const x = Math.floor(p.x - H.x0), y = Math.floor(p.y - H.y0);
  return x >= 0 && y >= 0 && x < H.w && y < H.h && alphaOf(g.houseImg)[(y * H.w + x) * 4 + 3] > 24;
}
// One click: a soft meow from inside. A second click within 0.45 s: she comes out.
export function houseClick(g) {
  const c = g.cat, H = g.house;
  if (!c.inHouse) return;
  if (g.time - (g.hc ?? -9) < 0.45) { g.hc = -9; c.cd.sleep = rand(60, 100); setState(g, 'stretch'); c.greet = true; return; }
  g.hc = g.time;
  g.audio.meow({ kind: 'soft' });
  g.fx.emit('heart', zOrigin(g).x, H.dbox.t, { life: 0.9 });
}
