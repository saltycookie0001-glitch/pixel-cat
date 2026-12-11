// Pixel fire for the dragon: breath stream, fireballs, embers. Pure state + canvas draw, no DOM.
// World units; draw(ctx, state, P) multiplies by P and rounds to the pixel grid (no anti-alias).
export const CAP = 160;
const COLS = ['#fffbe0', '#ffe14a', '#ff9a1f', '#e8441b', '#8a1c14', '#5a4a48']; // core, yellow, orange, red, dark red, smoke

function mulberry(a) {
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function createFlames(seed = (Date.now() & 0xffffff) + 1) {
  return { rng: mulberry(seed), list: [], streams: [], time: 0, n: 0 };
}

const rr = (s, a, b) => a + (b - a) * s.rng();

function add(s, p) {
  if (s.list.length >= CAP) { // drop the oldest non-fireball; if none, skip
    const i = s.list.findIndex((q) => q.k !== 'ball');
    if (i < 0 || p.k === 'smoke') return;
    s.list.splice(i, 1);
  }
  p.age = 0; p.id = s.n++;
  s.list.push(p);
}

export function breathe(s, x, y, dir, opts = {}) {
  s.streams.push({ x, y, dir: dir < 0 ? -1 : 1, t: 0, dur: opts.dur ?? 1.2, acc: 0, rate: opts.rate ?? 170 });
}

export function spit(s, x, y, dir, opts = {}) {
  const d = dir < 0 ? -1 : 1;
  add(s, { k: 'ball', x, y, vx: d * (opts.speed ?? rr(s, 180, 260)), vy: -rr(s, 8, 22), life: opts.life ?? rr(s, 1.5, 3), ph: rr(s, 0, 6.28), acc: 0, d });
}

function flameBit(s, st) {
  // cone: lateral offset u*hw(dist) grows with distance; life varies so density is higher near the mouth
  const sp = rr(s, 90, 115);
  add(s, { k: 'f', x: st.x, y: st.y, x0: st.x, y0: st.y, d: st.dir, sp, u: rr(s, -1, 1), vx: 0, vy: 0, life: rr(s, 0.25, 0.52), sz: rr(s, 4, 6.5) });
}

export function update(s, dt, bounds) {
  if (!(dt > 0)) return;
  s.time += dt;
  for (const st of s.streams) {
    const ramp = Math.min(1, st.t / 0.12) * Math.min(1, (st.dur - st.t) / 0.25 + 0.2); // quick start, tail-off
    st.t += dt; st.acc += st.rate * Math.max(0.15, ramp) * dt;
    for (; st.acc >= 1; st.acc--) flameBit(s, st);
  }
  s.streams = s.streams.filter((st) => st.t < st.dur);
  const fresh = [];
  for (const p of s.list) {
    p.age += dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.k === 'f') { const dist = p.sp * p.age; p.x = p.x0 + p.d * dist; p.y = p.y0 + p.u * (1.5 + 6.5 * Math.min(1, dist / 50)) - (p.age / p.life) ** 2 * 3; }
    if (p.k === 'f') { if (p.age > p.life * 0.75 && s.rng() < 0.3 * dt * 60 / 3) fresh.push({ k: 'ember', x: p.x, y: p.y, vx: p.vx * 0.3, vy: rr(s, -26, -8), life: rr(s, 0.4, 0.9) }); }
    else if (p.k === 'ember') { p.vy += 10 * dt; p.vx *= 1 - 1.2 * dt; }
    else if (p.k === 'smoke') p.vy -= 6 * dt;
    else if (p.k === 'ball') {
      p.vy += 26 * dt; p.vy += Math.cos(p.age * 9 + p.ph) * 40 * dt; // slight arc + wobble
      p.acc += dt; for (; p.acc >= 0.02; p.acc -= 0.02) fresh.push({ k: 'ember', x: p.x - p.d * 2, y: p.y + rr(s, -1.5, 1.5), vx: -p.d * rr(s, 4, 20), vy: rr(s, -10, 8), life: rr(s, 0.25, 0.6) });
    }
  }
  const m = 10, w = bounds?.w ?? Infinity, h = bounds?.h ?? Infinity;
  s.list = s.list.filter((p) => p.age < p.life && p.x > -m && p.x < w + m && p.y > -m && p.y < h + m);
  for (const e of fresh) add(s, e);
}

export function active(s) { return s.list.length > 0 || s.streams.length > 0; }

function px(ctx, P, x, y, w, col, a = 1) {
  ctx.globalAlpha = a; ctx.fillStyle = col;
  ctx.fillRect(Math.round(x) * P, Math.round(y) * P, w * P, w * P);
}

export function draw(ctx, s, P) {
  const fr = Math.floor(s.time * 20); // flicker clock, 20 Hz
  const bit = (p, i) => ((Math.imul(p.id + 7, 2654435761) >>> (i + fr * 3 % 17)) & 1);
  const fires = s.list.filter((p) => p.k === 'f' || p.k === 'ember' || p.k === 'smoke');
  for (const p of fires) {
    const f = p.age / p.life;
    if (p.k === 'ember') { px(ctx, P, p.x, p.y, 1, f < 0.5 ? COLS[1 + bit(p, 1)] : COLS[2 + bit(p, 2)], 1 - f * f); continue; }
    if (p.k === 'smoke') { px(ctx, P, p.x, p.y, 2, COLS[5], 0.5 * (1 - f)); continue; }
    const r = Math.abs(p.u), dist = p.sp * p.age;
    let ci = r < 0.3 ? 1 : r < 0.65 ? 2 : 3; // core yellow, orange body, red edge
    if (f > 0.55) ci = Math.min(3, ci + 1);
    if (f > 0.88) ci = 4;
    if (bit(p, 3) && ci < 3 && f > 0.3) ci++;
    const sz = Math.max(1, Math.round(p.sz * Math.sin(Math.PI * Math.min(1, 0.2 + f * 0.8)) * (1.1 - f * 0.4)));
    const x = p.x - sz / 2, y = p.y - sz / 2;
    if (f > 0.8 && p.id % 3 === 0) { px(ctx, P, x, y - 1, Math.max(2, sz), COLS[5], 0.55 * (1 - f) / 0.2 + 0.15); continue; } // grey smoke puff at the tip
    px(ctx, P, x, y, sz, COLS[Math.min(4, ci)]);
    if (sz >= 3 && r < 0.45 && f < 0.6) px(ctx, P, x + 1, y + 1, sz - 2, COLS[r < 0.2 && bit(p, 4) ? 0 : 1]); // white-yellow core
  }
  for (const p of s.list) {
    if (p.k !== 'ball') continue;
    const f = p.age / p.life, a = f > 0.8 ? (1 - f) / 0.2 : 1, x = Math.round(p.x), y = Math.round(p.y);
    for (let i = 1; i <= 8; i++) { // long flickering tail, shrinking and cooling
      if (bit(p, i + 8) && i > 2) continue;
      px(ctx, P, x - p.d * (i * 3 + 2) - (p.d < 0 ? 0 : 3), y - 1 + Math.round(Math.sin(fr + i * 1.7)), i < 3 ? 4 : i < 6 ? 3 : 2, COLS[Math.min(4, 1 + Math.floor(i / 2))], a * (1 - i * 0.09));
    }
    px(ctx, P, x - 3, y - 3, 6, COLS[2], a); // body 6x6: orange rim, yellow, white-hot core
    px(ctx, P, x - 2, y - 2, 4, COLS[1], a);
    px(ctx, P, x - 1, y - 1, 2, COLS[0], a);
  }
  ctx.globalAlpha = 1;
}
