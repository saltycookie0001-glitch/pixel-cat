// The update cloud (Electron pet only): floats above the house and shows the updater phase (available / downloading / ready).
// Clicking it downloads or restarts; the small x hides it until a newer version appears. Text is drawn from a 3x5 bitmap font (no smoothing, crisp).
// ponytail: the font is upper case only; add lower case glyphs if the wording grows. The cloud only clamps to the top of the work area;
// if house + cat on the roof leave no room above, it overlaps the cat instead of moving sideways.
import { clamp } from './util.js';

const FONT = {
  A: '.#. #.# ### #.# #.#', B: '##. #.# ##. #.# ##.', C: '.## #.. #.. #.. .##', D: '##. #.# #.# #.# ##.', E: '### #.. ##. #.. ###',
  F: '### #.. ##. #.. #..', G: '.## #.. #.# #.# .##', H: '#.# #.# ### #.# #.#', I: '### .#. .#. .#. ###', J: '..# ..# ..# #.# .#.',
  K: '#.# #.# ##. #.# #.#', L: '#.. #.. #.. #.. ###', M: '#.# ### ### #.# #.#', N: '##. #.# #.# #.# #.#', O: '.#. #.# #.# #.# .#.',
  P: '##. #.# ##. #.. #..', Q: '.#. #.# #.# ##. .##', R: '##. #.# ##. #.# #.#', S: '.## #.. .#. ..# ##.', T: '### .#. .#. .#. .#.',
  U: '#.# #.# #.# #.# ###', V: '#.# #.# #.# #.# .#.', W: '#.# #.# ### ### #.#', X: '#.# #.# .#. #.# #.#', Y: '#.# #.# .#. .#. .#.',
  Z: '### ..# .#. #.. ###', 0: '### #.# #.# #.# ###', 1: '.#. ##. .#. .#. ###', 2: '##. ..# .#. #.. ###', 3: '##. ..# .#. ..# ##.',
  4: '#.# #.# ### ..# ..#', 5: '### #.. ##. ..# ##.', 6: '.## #.. ### #.# ###', 7: '### ..# .#. .#. .#.', 8: '### #.# ### #.# ###',
  9: '### #.# ### ..# ##.', '!': '.#. .#. .#. ... .#.', '.': '... ... ... ... .#.', '%': '#.# ..# .#. #.. #.#', '-': '... ... ### ... ...',
};
const NAVY = '#1f2d54';
const SHOW = new Set(['available', 'downloading', 'ready']);

// Dotted numeric compare: is a newer than b? (b empty = nothing dismissed.)
export function newer(a, b) {
  const x = String(a).split('.').map(Number), y = String(b || '0').split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

// opts: { dismissed, act(name), onDismiss(version) }
export function initCloud(g, opts) {
  const img = new Image();
  g.cloud = { img: null, upd: { phase: 'idle', version: '', pct: 0, portable: false }, ver: '', seen: '', show: false, x: 0, y: 0, box: null, ...opts };
  img.onload = () => {
    const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0);
    const d = cx.getImageData(0, 0, cv.width, cv.height).data;
    g.cloud.opaque = (x, y) => x >= 0 && y >= 0 && x < cv.width && y < cv.height && d[(y * cv.width + x) * 4 + 3] > 0; // hit test = the cloud's own pixels
    g.cloud.img = img;
  };
  img.src = 'assets/sprites/cloud.png';
}

export function setUpdate(g, u) {
  const c = g.cloud;
  if (u.version) c.ver = u.version;
  if (u.phase === 'checking' && c.upd.phase === 'available') return; // a silent recheck must not blink the cloud
  c.upd = u;
}

function lines(g) {
  const c = g.cloud, u = c.upd, v = u.version;
  if (u.err) return ['TRY AGAIN LATER', '']; // a failed download: shown a few seconds by the updater, then the normal text again
  if (u.phase === 'available') return ['UPDATE AVAILABLE!', u.portable ? 'CLICK TO DOWNLOAD' : 'V' + v + ' - CLICK ME'];
  if (u.phase === 'downloading') return ['DOWNLOADING...', u.pct + '%'];
  if (u.phase === 'ready') return ['CLICK TO RESTART', 'V' + v + ' READY'];
  return null;
}

export function updateCloud(g, dt) {
  const c = g.cloud, im = c.img, H = g.house;
  const ver = SHOW.has(c.upd.phase) ? c.upd.version : c.ver;
  const hidden = c.dismissed && !newer(ver, c.dismissed);
  c.show = !!(im && H && !hidden && lines(g));
  if (!c.show) { c.box = null; c.seen = c.upd.phase === 'latest' || c.upd.phase === 'idle' ? '' : c.seen; return; }
  const cat = g.cat;
  let bottom = H.y0 - 3;
  if (cat.perch?.house && !cat.inHouse) bottom = Math.min(bottom, cat.box(g.sprites, cat.y).t - 3); // cat on the roof: float above her
  const tx = clamp(H.x0 + H.w / 2 - im.naturalWidth / 2, 0, g.W - im.naturalWidth), ty = Math.max(1, bottom - im.naturalHeight);
  if (!c.box) { c.x = tx; c.y = ty; } else { const k = Math.min(1, dt * 4); c.x += (tx - c.x) * k; c.y += (ty - c.y) * k; }
  const bob = Math.round(Math.sin(g.time * 1.6) * 1.5);
  c.box = { x: Math.round(c.x), y: Math.round(c.y) + bob, w: im.naturalWidth, h: im.naturalHeight };
  if (c.upd.phase === 'available' && c.seen !== c.upd.version) { // first appearance of this version: the cat turns and meows once
    c.seen = c.upd.version;
    if (!cat.inHouse && !cat.perch && (cat.state === 'sit' || cat.state === 'groom')) { cat.face = tx + im.naturalWidth / 2 < cat.x ? -1 : 1; cat.squash(0.95, 1.12); }
    g.audio.meow({ kind: 'short' });
  }
}

const XC = (b) => ({ x: b.x + b.w * 0.82, y: b.y + b.h * 0.27 }); // centre of the x button (upper right of the cloud, clear of the text), world units
export function cloudHit(g, p) {
  const b = g.cloud?.box;
  if (!b || !g.cloud.opaque(Math.floor(p.x - b.x), Math.floor(p.y - b.y))) return null;
  const x = XC(b);
  return Math.abs(p.x - x.x) <= 5 && Math.abs(p.y - x.y) <= 5 ? 'x' : 'body';
}

export function cloudClick(g, which) {
  const c = g.cloud, u = c.upd;
  if (which === 'x') { c.dismissed = SHOW.has(u.phase) ? u.version : c.ver; c.onDismiss(c.dismissed); return; }
  if (u.phase === 'available') c.act('download'); else if (u.phase === 'ready') c.act('install');
}

function drawText(ctx, s, cx, y, fs) {
  let x = Math.round(cx - ((s.length * 4 - 1) * fs) / 2);
  for (const ch of s) {
    const gl = FONT[ch];
    if (gl) gl.split(' ').forEach((row, r) => { for (let i = 0; i < 3; i++) if (row[i] === '#') ctx.fillRect(x + i * fs, y + r * fs, fs, fs); });
    x += 4 * fs;
  }
}

export function drawCloud(ctx, P, g) {
  const c = g.cloud;
  if (!c?.show || !c.box) return;
  const b = c.box, L = lines(g), n = 17; // sized for the longest line 1 so the text does not change size between phases
  const fs1 = Math.max(1, Math.min(Math.round(P * 0.75), Math.floor((0.74 * b.w * P) / (n * 4 - 1)))), fs2 = Math.max(1, Math.round(fs1 * 0.6)); // integer pixel size that fits the cloud
  ctx.drawImage(c.img, b.x * P, b.y * P, b.w * P, b.h * P);
  ctx.fillStyle = NAVY;
  const cx = (b.x + b.w / 2) * P;
  drawText(ctx, L[0], cx, Math.round((b.y + b.h * 0.36) * P), fs1);
  if (L[1]) drawText(ctx, L[1], cx, Math.round((b.y + b.h * 0.64) * P), fs2);
  const x = XC(b); // x button: always visible, a 5x5 pixel cross
  const gx = Math.round(x.x * P - 2.5 * fs1), gy = Math.round(x.y * P - 2.5 * fs1);
  for (const [i, j] of [[0, 0], [4, 0], [1, 1], [3, 1], [2, 2], [1, 3], [3, 3], [0, 4], [4, 4]]) ctx.fillRect(gx + i * fs1, gy + j * fs1, fs1, fs1);
}
