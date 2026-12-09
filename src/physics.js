// Yarn ball physics: gravity, bounce, rolling friction, drag + throw.
import { clamp } from './util.js';

const GRAV = 700, REST = 0.55, ROLL = 1.1, MAXV = 650;

export function makeBall(x, y) {
  return { x, y, vx: 0, vy: 0, r: 5, rot: 0, drag: false, speed: 0, tx: x, ty: y, samples: [], onBounce: null };
}

// t is wall-clock seconds (performance.now()/1000) so throw velocity ignores the fixed step.
export function grab(b, x, y, t) {
  b.drag = true; b.tx = x; b.ty = y; b.vx = b.vy = 0; b.samples = [{ x, y, t }];
}

export function dragTo(b, x, y, t) {
  b.tx = x; b.ty = y;
  b.samples.push({ x, y, t });
  if (b.samples.length > 10) b.samples.shift();
}

export function release(b, t) {
  b.drag = false;
  const s = b.samples, last = s[s.length - 1];
  let first = s[0];
  for (const q of s) if (last.t - q.t <= 0.1) { first = q; break; }
  const dt = Math.max(last.t - first.t, 0.016);
  const stale = t - last.t > 0.12; // pointer paused before letting go: just drop it
  b.vx = stale ? 0 : clamp((last.x - first.x) / dt, -MAXV, MAXV);
  b.vy = stale ? 0 : clamp((last.y - first.y) / dt, -MAXV, MAXV);
}

export function stepBall(b, dt, w) {
  const floor = w.ground - b.r;
  if (b.drag) {
    const k = Math.min(1, 28 * dt);
    b.x = clamp(b.x + (b.tx - b.x) * k, b.r, w.W - b.r);
    b.y = clamp(b.y + (b.ty - b.y) * k, b.r, floor);
    b.speed = 0;
    return;
  }
  b.vy += GRAV * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.7; }
  if (b.x > w.W - b.r) { b.x = w.W - b.r; b.vx = -Math.abs(b.vx) * 0.7; }
  if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * 0.5; }
  if (b.y >= floor) {
    b.y = floor;
    if (b.vy > 60) { if (b.vy > 110) b.onBounce?.(b.vy); b.vy = -b.vy * REST; } else b.vy = 0;
    b.vx *= Math.exp(-ROLL * dt);
    if (Math.abs(b.vx) < 3) b.vx = 0;
  }
  b.rot += (b.vx * dt) / b.r;
  b.speed = Math.hypot(b.vx, b.vy);
}
