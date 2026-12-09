// Pixel particles: hearts, zzz, dust, sparks, anger marks, window motes.
import { rand } from './util.js';

const BM = {
  heart: ['.XX.XX.', 'XHXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'],
  z: ['XXXX', '...X', '..X.', '.X..', 'XXXX'],
  star: ['.X.', 'XXX', '.X.'],
  anger: ['X.X', '.X.', 'X.X'],
  bang: ['XX', 'XX', 'XX', '..', 'XX'],
  q: ['.XX.', 'X..X', '..X.', '....', '..X.'],
};
const COL = { heart: ['#ff5c8a', '#ffc2d4'], z: ['#ffffff'], star: ['#fff2a8'], anger: ['#e8473f'], bang: ['#ffcf3a'], q: ['#9fd3ff'] };

function blit(ctx, rows, x, y, P, cols) {
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      const ch = rows[r][c];
      if (ch === '.') continue;
      ctx.fillStyle = ch === 'H' ? cols[1] : cols[0];
      ctx.fillRect((x + c) * P, (y + r) * P, P, P);
    }
  }
}

export class Particles {
  constructor() { this.list = []; }

  emit(k, x, y, o = {}) {
    if (this.list.length > 160) this.list.shift();
    this.list.push({ k, x, y, vx: o.vx ?? 0, vy: o.vy ?? 0, age: 0, life: o.life ?? 1.2, ph: rand(0, 6.28) });
  }

  dust(x, y, n = 3) {
    for (let i = 0; i < n; i++) {
      this.emit('dust', x + rand(-3, 3), y - 1, { vx: rand(-14, 14) * (i % 2 ? 1 : -1), vy: rand(-8, -2), life: 0.5 });
    }
  }

  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.k === 'heart') { p.vy = -16; p.x += Math.sin(p.age * 5 + p.ph) * 8 * dt; }
      else if (p.k === 'z') { p.vy = -7; p.x += Math.sin(p.age * 3 + p.ph) * 5 * dt; }
      else if (p.k === 'dust') { p.vx *= 0.94; p.vy *= 0.96; }
      else if (p.k === 'junk') p.vy += 160 * dt; // debris thrown out of the bin falls back
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }

  draw(ctx, P) {
    for (const p of this.list) {
      const f = p.age / p.life, a = f < 0.15 ? f / 0.15 : Math.min(1, (1 - f) * 2.2);
      const x = Math.round(p.x), y = Math.round(p.y);
      ctx.globalAlpha = Math.max(0, a);
      if (p.k === 'dust') {
        const s = 1 + Math.floor(f * 3);
        ctx.fillStyle = '#f2e6d0'; ctx.fillRect((x - 1) * P, (y - s) * P, s * P, s * P);
      } else if (p.k === 'junk') {
        ctx.fillStyle = ['#d8d2c4', '#8a7a5a', '#b9b09c'][Math.floor(p.ph) % 3]; ctx.fillRect(x * P, y * P, 2 * P, 2 * P);
      } else if (p.k === 'z') {
        ctx.globalAlpha = Math.max(0, a) * 0.35; blit(ctx, BM.z, x + 1, y + 1, P, ['#2b1d1a']);
        ctx.globalAlpha = Math.max(0, a); blit(ctx, BM.z, x, y, P, COL.z);
      } else if (p.k === 'anger') {
        if (Math.floor(p.age * 6) % 2 === 0) blit(ctx, BM.anger, x, y, P, COL.anger);
      } else if (p.k === 'star') {
        if (Math.floor(p.age * 14) % 2 === 0) blit(ctx, BM.star, x, y, P, COL.star);
      } else blit(ctx, BM[p.k], x, y, P, COL[p.k]);
    }
    ctx.globalAlpha = 1;
  }
}
