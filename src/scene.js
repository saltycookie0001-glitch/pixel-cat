// Cozy room drawn in code, cached to an offscreen canvas. Units: 1 unit = P device px.
import { clamp } from './util.js';

const phaseNow = () => { const h = new Date().getHours(); return h >= 7 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : 'night'; };
const SKY = { day: ['#8fcdf0', '#cdeaf8'], dusk: ['#7a5a9c', '#f0a36b'], night: ['#141b3c', '#27346b'] };
const TINT = { day: null, dusk: 'rgba(255,140,60,0.10)', night: 'rgba(16,24,70,0.30)' };

// Desktop-pet mode: no room, transparent canvas; the floor is the bottom edge of the window (taskbar top).
export class DesktopScene {
  constructor() { this.phase = 'day'; }
  build(W, H, P, exactH = H) { Object.assign(this, { W, H, P, floorY: H, gy: exactH, spotX: Math.round(W / 2) }); } // gy = exact bottom edge so paws touch the taskbar line
  draw(ctx) { ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height); }
  drawMotes() {}
  tint() {}
}

export class Scene {
  constructor() { this.cv = document.createElement('canvas'); this.phase = ''; this.beam = null; }

  build(W, H, P) {
    Object.assign(this, { W, H, P });
    this.phase = phaseNow();
    const ph = this.phase, cv = this.cv;
    cv.width = W * P; cv.height = H * P;
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x) * P, Math.round(y) * P, Math.round(w) * P, Math.round(h) * P); };
    const ell = (cx, cy, rw, rh, col) => {
      for (let j = -rh; j <= rh; j++) { const hw = Math.round(rw * Math.sqrt(1 - (j / (rh + 0.5)) ** 2)); R(cx - hw, cy + j, hw * 2, 1, col); }
    };
    const floorY = Math.round(clamp(H * 0.5, 90, W * 0.9));
    this.floorY = floorY;
    this.gy = Math.round(floorY + Math.max(26, (H - floorY) * 0.3));
    const night = ph === 'night';

    // wall: stripes + soft top shade
    R(0, 0, W, floorY, night ? '#c9b494' : '#efd9bb');
    for (let x = 0; x < W; x += 10) R(x, 0, 5, floorY, night ? '#c1ab8b' : '#e8cfae');
    for (let i = 0; i < 10; i++) { c.globalAlpha = 0.05 * (10 - i) / 10; R(0, i * 2, W, 2, '#3a2318'); }
    c.globalAlpha = 1;
    // wainscot + baseboard
    R(0, floorY - 28, W, 28, '#b9805f'); R(0, floorY - 28, W, 2, '#d9a37b');
    for (let x = 6; x < W; x += 26) { R(x, floorY - 23, 1, 16, '#9a6649'); R(x + 18, floorY - 23, 1, 16, '#cf966f'); }
    R(0, floorY - 4, W, 4, '#8f5a43'); R(0, floorY - 4, W, 1, '#aa7358');

    // floor planks (rows widen toward the viewer)
    R(0, floorY, W, H - floorY, '#a8724e');
    let y = floorY, step = 6, row = 0;
    while (y < H) {
      R(0, y, W, 1, '#8d5b3d');
      for (let x = (row % 2) * 22 - 40; x < W; x += 56) R(x + ((row * 17) % 30), y, 1, step, '#8d5b3d');
      R(0, y + 1, W, 1, '#b57d58');
      y += step; step = Math.min(30, step * 1.17); row++;
    }
    c.globalAlpha = 0.22; R(0, floorY, W, 3, '#000'); R(0, floorY + 3, W, 3, '#000'); c.globalAlpha = 1;

    // window
    const ww = Math.round(clamp(W * 0.2, 40, 64)), wh = Math.round(ww * 1.15);
    const wx = Math.round(W * 0.22), wy = Math.max(30, Math.round(floorY - 28 - wh - 14));
    R(wx - 3, wy - 3, ww + 6, wh + 6, '#f6efe2');
    const [s0, s1] = SKY[ph];
    for (let i = 0; i < wh; i += 3) R(wx, wy + i, ww, 3, i < wh / 2 ? s0 : s1);
    if (night) {
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 12; i++) R(wx + 2 + Math.floor(rnd() * (ww - 4)), wy + 2 + Math.floor(rnd() * (wh * 0.6)), 1, 1, '#fff6c8');
      R(wx + ww - 14, wy + 6, 6, 6, '#f6efc8'); R(wx + ww - 12, wy + 5, 2, 8, '#f6efc8');
    } else if (ph === 'day') { R(wx + 6, wy + 8, 12, 4, '#fff'); R(wx + 10, wy + 6, 8, 3, '#fff'); R(wx + ww - 20, wy + 18, 14, 4, '#fff'); }
    R(wx + ww / 2 - 1, wy, 2, wh, '#f6efe2'); R(wx, wy + wh / 2 - 1, ww, 2, '#f6efe2');
    R(wx - 6, wy + wh + 3, ww + 12, 3, '#e5d6bd'); R(wx - 6, wy + wh + 6, ww + 12, 1, '#b79f80');
    R(wx - 9, wy - 6, 7, wh + 18, '#c4586a'); R(wx + ww + 2, wy - 6, 7, wh + 18, '#c4586a');
    for (let i = 0; i < wh + 18; i += 4) { R(wx - 6, wy - 6 + i, 1, 3, '#a8434f'); R(wx + ww + 5, wy - 6 + i, 1, 3, '#a8434f'); }
    R(wx - 12, wy - 9, ww + 24, 2, '#6b4a3a');

    // light beam on the floor (stepped rows keep it pixel-aligned)
    const L = Math.min(72, H - floorY);
    this.beam = { x0: wx + 6, w: ww, slope: 0.9, L, floorY };
    this.spotX = Math.round(wx + 6 + ww / 2 + 0.9 * L * 0.45);
    for (let r = 0; r < L; r++) {
      c.globalAlpha = (night ? 0.12 : 0.26) * (1 - r / L);
      R(wx + 6 + r * 0.9, floorY + r, ww + r * 0.2, 1, night ? '#b8c8ff' : '#fff4c4');
    }
    c.globalAlpha = 1;

    // rug
    const cx = Math.round(W * 0.55), cy = this.gy + 8, rw = Math.round(Math.min(W * 0.36, 96)), rh = 12;
    ell(cx, cy + 1, rw, rh, 'rgba(0,0,0,0.2)');
    ell(cx, cy, rw, rh, '#7e3b49'); ell(cx, cy, rw - 5, rh - 3, '#e8c9a0'); ell(cx, cy, rw - 10, rh - 6, '#c4586a'); ell(cx, cy, rw - 18, rh - 9, '#e8c9a0');

    // picture frames
    const frame = (fx, fy, fw, fh, sky, hill) => {
      R(fx - 2, fy - 2, fw + 4, fh + 4, '#6b4a3a'); R(fx, fy, fw, fh, sky); R(fx, fy + fh * 0.6, fw, fh * 0.4, hill);
      R(fx + 3, fy + 3, 4, 4, '#ffe08a');
    };
    const fx = Math.round(W * 0.58), fy = Math.max(34, floorY - 100);
    frame(fx, fy, 26, 20, '#a9d6e8', '#7fa86b');
    if (W > 240) frame(Math.round(W * 0.78), fy + 8, 18, 24, '#f0c8a0', '#c4586a');

    // plant (right corner)
    const px = W - 24, pb = floorY + 12;
    for (const [dx, dy, w, h] of [[-8, -26, 6, 12], [-2, -34, 6, 20], [3, -28, 6, 14], [-5, -20, 12, 8], [6, -22, 6, 8]]) R(px + dx, pb + dy, w, h, '#4e9a58');
    R(px - 3, pb - 30, 2, 18, '#6bb872');
    R(px - 8, pb - 12, 16, 12, '#c9654f'); R(px - 9, pb - 13, 18, 3, '#e0805f'); R(px - 8, pb - 2, 16, 2, '#9a4a3a');
  }

  draw(ctx) { ctx.drawImage(this.cv, 0, 0); }

  drawMotes(ctx, t) {
    const b = this.beam, P = this.P;
    if (!b || this.phase === 'night') return;
    for (let i = 0; i < 14; i++) {
      const r = (i * 53 + t * 3) % b.L, x = b.x0 + r * b.slope + ((i * 37) % b.w) + Math.sin(t * 0.7 + i) * 3;
      ctx.globalAlpha = 0.25 + 0.25 * Math.sin(t * 1.3 + i * 2);
      ctx.fillStyle = '#fff8dc';
      ctx.fillRect(Math.round(x) * P, Math.round(b.floorY - 6 + r) * P, P, P);
    }
    ctx.globalAlpha = 1;
  }

  tint(ctx, cw, ch) {
    const t = TINT[this.phase];
    if (t) { ctx.fillStyle = t; ctx.fillRect(0, 0, cw, ch); }
  }
}
