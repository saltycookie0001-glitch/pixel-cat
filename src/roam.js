// Desktop roaming (Electron pet only): free 2D walking, desktop icons as platforms, Recycle Bin rummaging.
// World units as everywhere else; icons arrive from the main process as CSS-pixel rects (desktop/icons.cjs).
import { clamp, rand, chance, sgn } from './util.js';
import { setState, margin, wander, GRAV } from './behaviors.js';
import { layoutHouse } from './house.js';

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
  if (!p || p.house || c.state === 'hop') return; // the roof is not an icon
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
export function descend(g, c, then) { // jump from the icon to the ground in front of it
  const p = c.perch, m = margin(g);
  hopTo(g, c, clamp(p.cx + rand(-14, 14), m, g.W - m), Math.min(g.gy, p.b + 4), { then });
}

export function climb(g, c) {
  const list = g.icons.filter((i) => canStand(g, i));
  if (!list.length) return wander(g, c);
  const ic = list[Math.floor(Math.random() * list.length)];
  c.cd.climb = rand(120, 240);
  goThen(g, c, ic.cx, Math.min(g.gy, ic.b + 4), () => hopTo(g, c, ic.cx, ic.t, { perch: ic, then: () => {
    c.perchUntil = g.time + rand(40, 100);
    if (c.stats.energy < 85 && c.cd.sleep <= 0 && chance(0.5)) setState(g, 'sleep');
    else { setState(g, 'sit'); c.dur = rand(4, 8); }
  } }));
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
ENTER.hop = (g, c, o) => {
  const pa = g.sprites.pounce?.anim, ev = pa?.events, T = clamp(0.32 + Math.hypot(o.x - c.x, o.y - c.y) / 320, 0.32, 0.6);
  Object.assign(c, { hop: { ...o, T }, perch: null, pose: 'pounce', landed: false, hold: null, face: sgn(o.x - c.x) || c.face });
  c.vz = (GRAV * T) / 2; c.vx = (o.x - c.x) / T; c.vy = (o.y - c.y) / T;
  c.squash(0.85, 1.2); g.audio.chirp();
  if (pa && ev.leap !== undefined) c.animT = ev.leap / pa.fps;
};
UPDATE.hop = (g, c) => {
  const h = c.hop, a = g.sprites.pounce?.anim, ev = a?.events;
  if (a && ev.leap !== undefined && ev.land !== undefined && c.pose === 'pounce') c.animT = (ev.leap + Math.min(1, c.t / h.T) * (ev.land - ev.leap)) / a.fps; // stretch the leap frames over the flight
  if (!c.landed && c.t < h.T + 0.8) return;
  Object.assign(c, { x: h.x, y: h.y, z: 0, vx: 0, vy: 0, vz: 0, perch: h.perch || null });
  if (h.then) h.then(g, c); else setState(g, 'sit');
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

export const ROAM = { enter: ENTER, update: UPDATE, pose: { hop: 'pounce', rummage: 'sit' } };
