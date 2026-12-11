// Desktop roaming (Electron pet only): the cat walks left/right along surfaces (surfaces.js / legs.js), icons are platforms, Recycle Bin rummaging.
// World units as everywhere else; icons arrive from the main process as CSS-pixel rects (desktop/icons.cjs).
import { clamp, rand, chance, sgn, approach } from './util.js';
import { setState, margin, wander, GRAV } from './behaviors.js';
import { layoutHouse } from './house.js';
import { ANIM } from './cat.js';
import { turnTo } from './turning.js';
import { surfacesOf, curSurf, reachable, project, fall, goThen, canStand } from './legs.js';

const CLIMB = { minRise: 24, speed: 22, maxT: 7, ledgeT: 0.4, ledgeDrop: 0.35, reachT: 0.4, ledgeHold: 0.15 }; // speed: units/s on a low wall; tall walls (screen edge) take at most maxT s
const HOP = { wind: [0.4, 0.8], crouch: 0.07, wiggle: 0.7 }; // anticipation before a hop: duration range (s), crouch depth, wiggle amplitude (px)
const FALL = { up: 120 }; // take-off speed (units/s, upwards) of a jump down; it falls from there under gravity

const PERCH_OK = new Set(['sit', 'groom', 'stretch', 'sleep', 'pet', 'grumpy', 'annoyed', 'hop', 'look', 'walk', 'climb', 'pounce', 'fly', 'fire']); // anything else first jumps down to the ground
export const canPerch = (name) => PERCH_OK.has(name);

// Called with every probe result (and on layout). Keeps a perched cat glued to its icon, or drops it when the icon is gone.
export function setIcons(g, list) {
  const k = g.cssU, c = g.cat;
  g.iconRaw = list;
  g.icons = list.map((i) => ({ id: i.id, bin: i.bin, l: i.x * k, t: i.y * k, r: (i.x + i.w) * k, b: (i.y + i.h) * k, cx: (i.x + i.w / 2) * k }));
  layoutHouse(g); // the house keeps clear of icons (and is see-through only if it cannot)
  const p = c.perch;
  if (!p || p.house || p.win || c.state === 'hop' || c.state === 'climb') return; // the roof and a window are not icons
  const n = g.icons.find((i) => i.id === p.id);
  if (!n || !canStand(g, n)) return descend(g, c, () => setState(g, 'sit'));
  c.x += n.cx - p.cx; c.y = n.t; c.perch = n;
}

export const descend = (g, c, then) => fall(g, c, then, true); // off a perch to the ground

// A random walk target: a surface and an x on it. Mostly stays on this surface; sometimes another one the cat can reach (floor, icons, house ground).
export function roamPoint(g, c) {
  const cur = curSurf(g, c), R = reachable(g, c), list = surfacesOf(g).filter((s) => s.id !== cur.id && ['floor', 'icon', 'home'].includes(s.kind) && R.has(s.id));
  const to = list.length && (cur.r - cur.l < 30 || chance(cur.kind === 'floor' ? 0.2 : 0.5)) ? list[Math.floor(Math.random() * list.length)] : cur, span = Math.max(80, g.W * 0.3);
  let x = to.kind === 'icon' ? (to.l + to.r) / 2 : rand(to.l, to.r);
  if (to === cur) for (let i = 0; i < 8; i++) { x = clamp(c.x + rand(-span, span), cur.l, cur.r); if (Math.abs(x - c.x) > 40) break; }
  return { x, sid: to.id, speed: clamp(Math.abs(x - c.x) / 6, 34, 70), max: 70, next: to.kind === 'icon' ? onIcon : undefined };
}

// Visit an icon: walk, jump or climb up to its top (legs planned in legs.js), then sit or nap there.
export function climb(g, c) {
  const cur = curSurf(g, c), R = reachable(g, c), list = surfacesOf(g).filter((s) => s.kind === 'icon' && s.id !== cur.id && R.has(s.id));
  if (!list.length) return wander(g, c);
  const ic = list[Math.floor(Math.random() * list.length)];
  c.cd.climb = rand(120, 240);
  goThen(g, c, (ic.l + ic.r) / 2, ic.id, onIcon);
}
export function onIcon(g, c) {
  c.perchUntil = g.time + rand(40, 100);
  if (c.stats.energy < 85 && c.cd.sleep <= 0 && chance(0.5)) setState(g, 'sleep');
  else { setState(g, 'sit'); c.dur = rand(4, 8); }
}

// The Recycle Bin can be rummaged when a surface lies just below it (the cat stands there beside the bin).
export function rummageSpot(g) {
  const bin = g.icons.find((i) => i.bin);
  if (!bin) return null;
  const s = project(surfacesOf(g), bin.cx, bin.b + 3);
  return s.y - bin.b <= 40 ? { bin, s } : null; // ponytail: a bin far above every surface is not reachable (no wall to climb beside it)
}
export function rummage(g, c) {
  const spot = rummageSpot(g);
  if (!spot) return wander(g, c);
  const { bin, s } = spot, side = bin.cx < 40 ? 1 : bin.cx > g.W - 40 ? -1 : chance(0.5) ? 1 : -1, x = clamp(bin.cx + side * 15, s.l, s.r);
  c.cd.bin = rand(150, 300);
  goThen(g, c, x, s.id, () => setState(g, 'rummage', { bin, face: sgn(bin.cx - x) || -side }));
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
  const pa = g.sprites.pounce?.anim, ev = pa?.events, dn = o.y - c.y;
  const fell = o.drop || dn >= CLIMB.minRise; // a real descent: jumpdown, then a fall under gravity onto the lower surface (y changes at once, z is the height above it)
  const jump = !fell && !!g.sprites.jump?.anim; // jump frames: crouch, takeoff, mid-air, landing
  const down = fell && !!g.sprites.jumpdown?.anim; // without them: pounce frames in the air; land crouch on touchdown
  const z0 = c.z + Math.max(0, dn), T = fell ? (FALL.up + Math.sqrt(FALL.up ** 2 + 2 * GRAV * z0)) / GRAV : clamp(0.32 + Math.hypot(o.x - c.x, dn) / 320, 0.32, 0.6);
  Object.assign(c, { hop: { ...o, T, wind: undefined, down, jump, fell, y0: c.y }, perch: null, pose: jump ? 'jump' : down ? 'jumpdown' : 'pounce', landed: false, hold: null, ox: 0, t: 0 });
  c.vx = (o.x - c.x) / T;
  if (fell) { c.y = o.y; c.z = z0; c.vz = FALL.up; c.vy = 0; } // ponytail: no obstacle test on the way down
  else { c.vz = (GRAV * T) / 2; c.vy = dn / T; } // jump up / across: y moves linearly while z makes the arc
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
  if (h.fell || !h.perch || c.landed || h.lt !== undefined) return;
  h.perch = null; h.x = c.x; h.y = Math.min(g.gy, Math.max(c.y, h.y0));
  c.vx = 0; c.vy = (h.y - c.y) / Math.max(0.1, h.T - c.t);
}

// climb: scale the box's side with the climb cycle (bobY lifts the cat, y stays on the ground so the shadow does too), then pull over the ledge.
ENTER.climb = (g, c, o) => {
  const S = g.sprites, rise = o.rise, drop = Math.min(rise * 0.5, S.climbledge.h * c.ku * CLIMB.ledgeDrop);
  c.cl = { ...o, up: rise - drop, x0: o.x, ph: 0, T: Math.max(0.8, (rise - drop) / Math.max(CLIMB.speed, rise / CLIMB.maxT)) };
  c.vx = c.vy = 0; c.pose = 'sit'; c.cl.ph = -1; // at the foot of the wall: turn to it, reach up (~0.4 s), then climb
};
UPDATE.climb = (g, c, dt) => {
  const k = c.cl, ic = k.ic, hx = ic.hx, ra = g.sprites.climbreach?.anim;
  c.vx = c.vy = 0;
  if (k.ph === -1) { // turn towards the wall (turn frames), then reach up with the climbreach pose
    c.x = approach(c.x, k.x0, 30 * dt); // slide to the exact hanging spot: paws flush with the wall
    const tn = turnTo(g, c, dt, k.side);
    if (tn) { c.pose = tn === 'turn' ? 'turn' : 'sit'; return; }
    if (k.reach === undefined) { k.reach = c.t; c.pose = ra ? 'climbreach' : 'climb'; }
    if (c.t - k.reach >= (ra ? CLIMB.reachT : 0)) { k.ph = 0; c.t = 0; c.x = k.x0; c.pose = 'climb'; g.audio.chirp(); }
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
    Object.assign(c, { x: hx, y: ic.t, z: 0, vx: 0, vy: 0, bobY: 0, perch: ic.ref, cl: null }); c.squashY(0.94); k.then(g, c);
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
