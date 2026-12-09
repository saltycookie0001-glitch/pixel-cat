// Drawn props: yarn ball, food bowl, laser dot. All in world units; P = device px per unit.
const rect = (c, P, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x) * P, Math.round(y) * P, w * P, h * P); };

export function drawBall(c, P, b, ground) {
  const lift = Math.max(0, ground - b.r - b.y);
  c.globalAlpha = Math.max(0.1, 0.28 - lift / 220);
  rect(c, P, b.x - b.r * (1 - Math.min(0.4, lift / 150)), ground - 1, Math.round(b.r * 2 * (1 - Math.min(0.4, lift / 150))), 2, '#1a0f0c');
  c.globalAlpha = 1;
  const r = b.r, cx = Math.round(b.x), cy = Math.round(b.y), cs = Math.cos(b.rot), sn = Math.sin(b.rot);
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      const d = i * i + j * j;
      if (d > r * r + 1) continue;
      const u = i * cs + j * sn, stripe = ((Math.floor(u + 20 + b.rot * 0) + Math.floor((j * cs - i * sn) * 0.5 + 20)) & 3) === 0;
      const light = -(i * 0.5 + j * 0.7);
      let col = light > 2.2 ? '#f58a8a' : light < -2.4 ? '#9b2a35' : '#d94a4a';
      if (stripe) col = light < -1 ? '#7e1f2c' : '#b53540';
      if (d > (r - 0.6) * (r - 0.6) + 1) col = '#6d1a26';
      rect(c, P, cx + i, cy + j, 1, 1, col);
    }
  }
}

export function drawBowl(c, P, x, gy, food) {
  x = Math.round(x);
  c.globalAlpha = 0.25; rect(c, P, x - 8, gy, 16, 2, '#1a0f0c'); c.globalAlpha = 1;
  if (food > 0.15) { rect(c, P, x - 4, gy - 8, 8, 2, '#8a5a3a'); rect(c, P, x - 2, gy - 9, 4, 1, '#a8713f'); }
  rect(c, P, x - 7, gy - 6, 14, 2, '#f08a7e');
  rect(c, P, x - 6, gy - 4, 12, 2, '#d9574e');
  rect(c, P, x - 4, gy - 2, 8, 2, '#a83a35');
  rect(c, P, x - 5, gy - 6, 2, 1, '#ffd1c9');
}

export function drawLaser(c, P, l, t) {
  if (!l.on || !l.vis) return;
  const x = Math.round(l.x), y = Math.round(l.y), f = 0.75 + 0.25 * Math.sin(t * 40);
  c.globalAlpha = 0.12 * f; rect(c, P, x - 4, y - 4, 8, 8, '#ff2a2a');
  c.globalAlpha = 0.3 * f; rect(c, P, x - 2, y - 2, 4, 4, '#ff3a3a');
  c.globalAlpha = 1; rect(c, P, x - 1, y - 1, 2, 2, '#ff2020'); rect(c, P, x, y, 1, 1, '#ffd0d0');
}

// Prop pulled out of the Recycle Bin: fish bone or crumpled paper. x, y = ground contact.
export function drawJunk(c, P, j) {
  const x = Math.round(j.x), y = Math.round(j.y);
  c.globalAlpha = Math.min(1, (25 - j.age) / 3); // fades out at the end of its 25 s
  if (j.kind === 'bone') {
    rect(c, P, x - 5, y - 2, 10, 1, '#f2ead3');
    for (const dx of [-3, -1, 1, 3]) rect(c, P, x + dx, y - 4, 1, 3, '#f2ead3');
    rect(c, P, x - 8, y - 4, 3, 3, '#f2ead3'); rect(c, P, x - 7, y - 3, 1, 1, '#2b1d1a'); rect(c, P, x + 5, y - 4, 2, 4, '#d9cfb4');
  } else {
    rect(c, P, x - 3, y - 4, 6, 4, '#e8e4dc'); rect(c, P, x - 2, y - 5, 4, 1, '#f6f2ea'); rect(c, P, x - 3, y - 1, 6, 1, '#a9a396'); rect(c, P, x, y - 3, 2, 1, '#bfb9ab');
  }
  c.globalAlpha = 1;
}
