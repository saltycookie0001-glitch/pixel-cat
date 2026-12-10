// Desktop roaming (Electron pet only): free 2D walking, desktop icons as platforms, Recycle Bin rummaging.
// World units as everywhere else; icons arrive from the main process as CSS-pixel rects (desktop/icons.cjs).
import { clamp, rand, chance, sgn } from './util.js';
import { setState, margin, wander, GRAV } from './behaviors.js';
import { layoutHouse } from './house.js';
import { ANIM } from './cat.js';
import { turnTo } from './turning.js';

const CLIMB = { minRise: 24, speed: 22, edge: 4, ledgeT: 0.4, ledgeDrop: 0.35, reachT: 0.4, ledgeHold: 0.15 }; // climb a box side when it is at least minRise higher (world units); speed in units/s
const HOP = { wind: [0.4, 0.8], crouch: 0.07, wiggle: 0.7 }; // anticipation before a hop: duration range (s), crouch depth, wiggle amplitude (px)

// The cat's head must stay on screen: lowest ground y it may stand on.
export const floorMin = (g) => Math.ceil(g.sprites.sit.h * g.cat.ku * 1.15);
const PERCH_OK = new Set(['sit', 'groom', 'stretch', 'sleep', 'pet', 'grumpy', 'annoyed', 'hop', 'look']); // anything else first hops down
export const canPerch = (name) => PERCH_OK.has(name);
// ponytail: icons in the top row are skipped (the cat would clip off screen); the top surface is the 48 px glyph box.
export const canStand = (g, i) => !i.bin && i.t >= floorMin(g) + 2 && i.t <= g.gy - 20 && i.cx > margin(g) && i.cx < g.W - margin(g);

// Called with every probe result (and on layout). Keeps a perched cat glued to its icon, or drops it when the icon is gone.
export function setIcons(g, list) {
  const k = g.cssU, c = g.cat;
  g.iconRaw = list;
  g.icons = list.map((i) => ({ id: i.id, bin: i.bin, l: i.x * k, t: i.y * k, r: (i.x + i.w) * k, b: (i.y + i.h) * k, cx: (i.x + i.w / 2) * k }));
  layoutHouse(g); // the house keeps clear of icons (and is see-through only if it cannot)
  const p = c.perch;
  if (!p || p.house || p.win || c.state === 'hop') return; // the roof and a window are not icons
  const n = g.icons.find((i) => i.id === p.id);
  if (!n || !canStand(g, n)) return descend(g, c, () => setState(g, 'sit'));
  c.x += n.cx - p.cx; c.y = n.t; c.perch = n;
}

// A random walk target: mostly near the cat, sometimes the taskbar edge. Speed grows with distance.
export function roamPoint(g, c) {
  const m = margin(g), R = Math.max(80, g.W * 0.3);
  let x = g.W / 2, y = g.gy;
  for (let i = 0; i < 8; i++) {
    x = clamp(c.x + rand(-R, R), m, g.W - m);
    y = chance(0.25) ? g.gy : clamp(c.y + rand(-R * 0.6, R * 0.6), floorMin(g), g.gy);
    if (Math.hypot(x - c.x, y - c.y) > 40) break;
  }
  return { x, y, speed: clamp(Math.hypot(x - c.x, y - c.y) / 6, 34, 70), max: 40 };
}

export const goThen = (g, c, x, y, next) => setState(g, 'walk', { goal: { kind: 'point', x, y, speed: clamp(Math.hypot(x - c.x, y - c.y) / 8, 34, 80), stop: 2, busy: true, max: 50, next } });
export const hopTo = (g, c, x, y, o = {}) => setState(g, 'hop', { x, y, ...o });
// Climbing needs the climb + ledge sprites and a big enough rise; returns where to stand beside the box, else null (hop instead).
export const wallStand = (g, c, i) => {
  const S = g.sprites;
  if (!S.climb?.anim || !S.climbledge?.anim || Math.min(g.gy, i.b + 4) - i.t < CLIMB.minRise) return null;
  const hw = (S.climb.w * c.ku) / 2, m = margin(g);
  let side = c.x <= i.cx ? 1 : -1, x = side > 0 ? i.l + CLIMB.edge - hw : i.r - CLIMB.edge + hw; // hands (right of the art) touch the near side
  if (x < m || x > g.W - m) { side = -side; x = side > 0 ? i.l + CLIMB.edge - hw : i.r - CLIMB.edge + hw; }
  return x >= m && x <= g.W - m ? { x, side } : null;
};
export function descend(g, c, then) { // jump from the icon to the ground in front of it
  const p = c.perch, m = margin(g);
  if (p.win) return hopTo(g, c, c.x, Math.min(g.gy, c.y + 70), { drop: true, then }); // off a window: jumpdown, land
  hopTo(g, c, clamp(p.cx + rand(-14, 14), m, g.W - m), Math.min(g.gy, p.b + 4), { then });
}

export function climb(g, c) {
  const list = g.icons.filter((i) => canStand(g, i));
  if (!list.length) return wander(g, c);
  const ic = list[Math.floor(Math.random() * list.length)];
  c.cd.climb = rand(120, 240);
  goTop(g, c, ic, onIcon);
}
// Walk to the foot of a box and scale its side (or hop up when it is too low / has no climb art), then call then(g, c) on top.
export function goTop(g, c, ic, then) {
  const w = wallStand(g, c, ic), box = w && ic.hxFor ? { ...ic, hx: ic.hxFor(w.side) } : ic; // hxFor: where along the top the cat ends up (windows)
  goThen(g, c, w ? w.x : ic.cx, Math.min(g.gy, ic.b + 4), () => (w ? setState(g, 'climb', { ic: box, ...w, then }) : hopTo(g, c, ic.cx, ic.t, { perch: ic, then })));
}
export function onIcon(g, c) {
  c.perchUntil = g.time + rand(40, 100);
  if (c.stats.energy < 85 && c.cd.sleep <= 0 && chance(0.5)) setState(g, 'sleep');
  else { setState(g, 'sit'); c.dur = rand(4, 8); }
}

export function rummage(g, c) {
  const bin = g.icons.find((i) => i.bin);
  if (!bin) return wander(g, c);
  c.cd.bin = rand(150, 300);
  const m = margin(g), side = bin.cx < 40 ? 1 : bin.cx > g.W - 40 ? -1 : chance(0.5) ? 1 : -1;
  const x = clamp(bin.cx + side * 15, m, g.W - m), y = clamp(bin.b + 3, floorMin(g), g.gy);
  goThen(g, c, x, y, () => setState(g, 'rummage', { bin, face: sgn(bin.cx - x) || -side }));
}

// ---- states (registered into behaviors.js by main.js) ----
const ENTER = {}, UPDATE = {};

// hop: ballistic jump to (x, y) on the ground plane. z is the arc, x/y move linearly; flight time follows distance.
ENTER.hop = (g, c, o) => { // anticipation first (face target, crouch, wiggle), then launch()
  const pa = g.sprites.pounce?.anim;
  c.hop = { ...o, wind: o.drop ? 0.001 : rand(...HOP.wind), dir: o.drop ? 0 : sgn(o.x - c.x) }; c.hold = null; c.vx = c.vy = 0; c.landed = false; // drop: no crouch, no turn
  if (o.drop && g.sprites.jumpdown?.anim) c.pose = 'jumpdown';
  else if (g.sprites.jump?.anim) { c.pose = 'jump'; c.hold = [0, 0]; } // crouch frame held (+ wiggle)
  else if (pa && pa.events.leap !== undefined) { c.pose = 'pounce'; c.hold = [1, 2]; } // crouch + wiggle loop
  else c.pose = 'sit';
  c.hop.pose = c.pose;
};
function launch(g, c, o) {
  const pa = g.sprites.pounce?.anim, ev = pa?.events, T = clamp(0.32 + Math.hypot(o.x - c.x, o.y - c.y) / 320, 0.32, 0.6);
  const jump = !o.drop && !!g.sprites.jump?.anim; // jump frames: crouch, takeoff, mid-air, landing
  const down = !jump && (o.drop || o.y - c.y >= CLIMB.minRise) && !!g.sprites.jumpdown?.anim; // without them a drop: jumpdown in the air, land crouch on touchdown
  Object.assign(c, { hop: { ...o, T, wind: undefined, down, jump, y0: c.y }, perch: null, pose: jump ? 'jump' : down ? 'jumpdown' : 'pounce', landed: false, hold: null, ox: 0, t: 0 });
  c.vz = (GRAV * T) / 2; c.vx = (o.x - c.x) / T; c.vy = (o.y - c.y) / T;
  c.squashY(1 + ANIM.leapStretch); g.audio.chirp();
  if (!jump && !down && pa && ev.leap !== undefined) c.animT = ev.leap / pa.fps;
  else if (jump) c.animT = 1.5 / g.sprites.jump.anim.fps; // take-off frame at once (the held crouch left animT far ahead: one frame of 'landing' would flash)
};
UPDATE.hop = (g, c, dt) => {
  const h = c.hop, a = g.sprites.pounce?.anim, ev = a?.events;
  if (h.wind !== undefined) { // anticipation phase
    const tn = turnTo(g, c, dt, h.dir); // standing and facing away from the target: turn first
    if (tn) { c.pose = tn === 'turn' ? 'turn' : h.pose; c.t = 0; c.ox = 0; c.vx = c.vy = 0; return; }
    if (c.pose === 'turn') c.pose = h.pose;
    c.vx = c.vy = 0; c.ox = Math.sin(c.t * 60) * HOP.wiggle * Math.min(1, c.t / 0.15);
    c.squashY(1 - HOP.crouch * Math.sin(Math.min(1, c.t / h.wind) * Math.PI / 2));
    if (c.t >= h.wind) launch(g, c, h);
    return;
  }
  if (h.jump) { const ja = g.sprites.jump.anim, p = c.t / h.T; c.animT = ((c.landed || p >= 0.8 ? 3 : p < 0.2 ? 1 : 2) + 0.5) / ja.fps; } // takeoff, mid-air, landing front paws first
  else if (a && ev.leap !== undefined && ev.land !== undefined && c.pose === 'pounce') c.animT = (ev.leap + Math.min(1, c.t / h.T) * (ev.land - ev.leap)) / a.fps; // stretch the leap frames over the flight
  if (!c.landed && c.t < h.T + 0.8) return;
  if (h.jump || (h.down && g.sprites.land?.anim)) { // touchdown: hold the landing pose for a moment before moving on
    if (h.lt === undefined) { h.lt = c.t; Object.assign(c, { x: h.x, y: h.y, z: 0, vx: 0, vy: 0, vz: 0 }); if (!h.jump) c.pose = 'land'; }
    if (c.t < h.lt + (h.jump ? 0.12 : 0.2)) return;
  }
  Object.assign(c, { x: h.x, y: h.y, z: 0, vx: 0, vy: 0, vz: 0, perch: h.perch || null });
  h.done = true;
  if (h.then) h.then(g, c); else setState(g, 'sit');
};

// A hop is cut short (setState from another state) after take-off: nothing may leave her hovering in open space. A jump towards a perch is steered
// straight down to the ground it started from (same arc, landing frames), a jump to the ground or a touchdown just finishes; then `then` runs.
export function abortHop(g, c, then) {
  const h = c.hop;
  h.then = then;
  if (!h.perch || c.landed || h.lt !== undefined) return;
  h.perch = null; h.x = c.x; h.y = Math.min(g.gy, Math.max(c.y, h.y0));
  c.vx = 0; c.vy = (h.y - c.y) / Math.max(0.1, h.T - c.t);
}

// climb: scale the box's side with the climb cycle (bobY lifts the cat, y stays on the ground so the shadow does too), then pull over the ledge.
ENTER.climb = (g, c, o) => {
  const S = g.sprites, rise = Math.min(g.gy, o.ic.b + 4) - o.ic.t, drop = Math.min(rise * 0.5, S.climbledge.h * c.ku * CLIMB.ledgeDrop);
  c.cl = { ...o, rise, up: rise - drop, x0: o.x, ph: 0, T: Math.max(0.8, (rise - drop) / CLIMB.speed) };
  c.vx = c.vy = 0; c.x = o.x; c.pose = 'sit'; c.cl.ph = -1; // at the foot of the wall: turn to it, reach up (~0.4 s), then climb
};
UPDATE.climb = (g, c, dt) => {
  const k = c.cl, ic = k.ic, hx = ic.hx ?? ic.cx, ra = g.sprites.climbreach?.anim;
  c.vx = c.vy = 0;
  if (k.ph === -1) { // turn towards the wall (turn frames), then reach up with the climbreach pose
    const tn = turnTo(g, c, dt, k.side);
    if (tn) { c.pose = tn === 'turn' ? 'turn' : 'sit'; return; }
    if (k.reach === undefined) { k.reach = c.t; c.pose = ra ? 'climbreach' : 'climb'; }
    if (c.t - k.reach >= (ra ? CLIMB.reachT : 0)) { k.ph = 0; c.t = 0; c.pose = 'climb'; g.audio.chirp(); }
    return;
  }
  if (k.ph === 0) {
    c.bobY = -k.up * Math.min(1, c.t / k.T);
    if (c.t >= k.T) { k.ph = 1; k.t0 = c.t; c.pose = 'climbledge'; }
  } else if (k.ph === 1) {
    const u = Math.min(1, (c.t - k.t0) / CLIMB.ledgeT);
    c.bobY = -(k.up + (k.rise - k.up) * u); c.x = k.x0 + (hx - k.x0) * u * u; // haul over: forward and up
    if (u >= 1) { k.ph = 2; k.t1 = c.t; } // hold the pulled-up pose a moment before sitting
  } else if (c.t - k.t1 >= CLIMB.ledgeHold) {
    Object.assign(c, { x: hx, y: ic.t, z: 0, vx: 0, vy: 0, bobY: 0, perch: ic, cl: null }); c.squashY(0.94); k.then(g, c);
  }
};

// rummage: peer into the bin (butt wiggle), dig with paw swipes (debris flies), then pull out a prop.
ENTER.rummage = (g, c, o) => {
  c.vx = 0; c.face = o.face; c.dur = rand(6.5, 9);
  c.rum = { bin: o.bin, ph: 0 };
  if (g.sprites.pounce?.anim) { c.pose = 'pounce'; c.hold = [1, 2]; } // crouch + wiggle loop
};
UPDATE.rummage = (g, c) => {
  const r = c.rum, b = r.bin;
  c.vx = 0;
  if (r.ph === 0) {
    if (c.pose === 'sit') { c.ox = Math.sin(c.t * 38) * 0.9; c.sx = 1.08; c.sy = 0.86; } // static fallback
    if (c.t > 2) { r.ph = 1; c.hold = null; c.ox = 0; c.pose = 'play'; c.expect('contact', c.t + 0.3); }
  } else if (r.ph === 1) {
    if (c.took('contact')) {
      for (let i = 0; i < 3; i++) g.fx.emit('junk', b.cx + rand(-7, 7), b.t + 16, { vx: rand(-24, 24), vy: -rand(30, 55), life: 0.7 });
      g.audio.blip(170 + rand(0, 90), 0.05, 0.05);
      c.expect('contact', c.t + 0.45);
    }
    if (c.t > c.dur - 1.5) {
      r.ph = 2; c.pose = 'sit'; c.synth = {};
      g.junk = { x: clamp(c.x + c.face * 11, margin(g), g.W - margin(g)), y: c.y, kind: chance(0.5) ? 'bone' : 'paper', age: 0 };
      g.fx.emit('star', g.junk.x - 1, g.junk.y - 9, { life: 0.5 }); g.audio.chirp();
      c.stats.mood = Math.min(100, c.stats.mood + 3);
    }
  } else if (c.t > c.dur) setState(g, chance(0.5) ? 'groom' : 'sit');
};

export const ROAM = { enter: ENTER, update: UPDATE, pose: { hop: 'pounce', climb: 'climb', rummage: 'sit' } };
