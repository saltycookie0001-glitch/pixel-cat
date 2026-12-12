// Gift items: 7x7 pixel bitmaps (particles.js BM style: '.' = clear, other chars = palette keys), pure data plus one draw function.
// Each pet has four gifts. A shiny one (about 1 in 12) twinkles (drawn from the clock, no particles, so a resting gift stays at the 15 fps still rate).
const I = (pal, rows) => ({ pal, rows });
export const ITEMS = {
  leaf: I({ o: '#2f6b3a', a: '#5fb85a', b: '#9be08a' }, ['.....oo', '...ooab', '..oabao', '.oabaao', '.oaaoo.', 'ooooo..', 'o......']),
  feather: I({ o: '#6a5a8a', a: '#c9b8ee', b: '#ffffff' }, ['....oo.', '...oabo', '..oabao', '.oabao.', 'oabao..', 'oao....', 'o......']),
  yarn: I({ o: '#7a1f2c', a: '#d94a4a', b: '#f58a8a' }, ['..ooo..', '.oabbo.', 'oabaabo', 'obaabao', 'oabaabo', '.oaaao.', '..ooo.o']),
  fish: I({ o: '#2b4a6a', a: '#6fb4e8', b: '#c9ecff' }, ['.......', '..ooo.o', '.oabbao', 'oaboaao', '.oaaaoo', '..ooo.o', '.......']),
  shoot: I({ o: '#6b5a2a', a: '#e8d98a', b: '#c9b25a' }, ['...o...', '..oao..', '..oao..', '.oabao.', '.obbbo.', '.oaaao.', '..ooo..']),
  bleaf: I({ o: '#2f6b3a', a: '#6cc06a', b: '#a8e89a' }, ['....ooo', '..ooabo', '.oaabo.', 'oaabo..', 'oabo...', 'obo....', 'o......']),
  sprig: I({ o: '#5a4a2a', a: '#4fae58', b: '#8ee08a' }, ['..a.a..', '.aaoaa.', '..aoa..', '.aaoaa.', '..aoa..', '...o...', '...o...']),
  bun: I({ o: '#a07a4a', a: '#fff4dc', b: '#ffffff' }, ['..ooo..', '.oabbao', 'oabaaao', 'oaaaaao', 'oaaaaao', '.oaaaoo', '..ooo..']),
  gem: I({ o: '#1a6a7a', a: '#3ad0e0', b: '#bff6ff' }, ['..ooo..', '.oabao.', 'oabbbao', 'oaaaaao', '.oaaao.', '..oao..', '...o...']),
  coin: I({ o: '#8a5a10', a: '#ffcf3a', b: '#fff2a8' }, ['..ooo..', '.oabbao', 'oabaaao', 'oabaoao', 'oaaaaao', '.oaaaoo', '..ooo..']),
  ember: I({ o: '#2a1a1a', a: '#5a3a3a', b: '#ff7a2a', c: '#ffd23a' }, ['..ooo..', '.oaaaoo', 'oaabbao', 'oabcbao', 'oaabbao', '.oaaaoo', '..ooo..']),
  scale: I({ o: '#2a6a3a', a: '#4cc06a', b: '#a6f0b0' }, ['.ooooo.', 'oabbbao', 'oaabaao', 'oaaaaao', '.oaaao.', '..oao..', '...o...']),
};
export const GIFTS_BY_PET = { cat: ['leaf', 'feather', 'yarn', 'fish'], panda: ['shoot', 'bleaf', 'sprig', 'bun'], dragon: ['gem', 'coin', 'ember', 'scale'] };
export const ITEM_SCALE = 2; // world units per bitmap pixel

// Draw one item with its bottom centre at (x, y) world units. o: { k: 0..1 size factor, lift: units above y, shiny, t: seconds (twinkle) }.
export function drawItem(ctx, P, id, x, y, o = {}) {
  const it = ITEMS[id]; if (!it) return;
  const k = o.k ?? 1, s = ITEM_SCALE * k, px = s * P, w = 7 * s, left = x - w / 2, top = y - w - (o.lift || 0);
  ctx.globalAlpha = 0.25; ctx.fillStyle = '#1a0f0c'; ctx.fillRect(Math.round(x - w / 2) * P, Math.round(y - 1) * P, Math.round(w) * P, 2 * P); ctx.globalAlpha = 1; // soft shadow
  for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) {
    const ch = it.rows[r][c]; if (ch === '.') continue;
    ctx.fillStyle = it.pal[ch]; ctx.fillRect(Math.round(left * P + c * px), Math.round(top * P + r * px), Math.ceil(px), Math.ceil(px));
  }
  if (o.shiny && k > 0.6) { // four twinkling sparkles around it
    const t = o.t ?? 0, sp = [[-3, -3], [w + 1, 2], [w - 1, -4], [-4, w - 3]];
    ctx.fillStyle = '#fff7b0';
    sp.forEach(([dx, dy], i) => {
      if (Math.floor(t * 2.5 + i * 0.7) % 3 !== 0) return;
      const sx = Math.round(left + dx), sy = Math.round(top + dy);
      ctx.fillRect(sx * P, (sy - 1) * P, P, 3 * P); ctx.fillRect((sx - 1) * P, sy * P, 3 * P, P);
    });
  }
}
