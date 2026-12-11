// Loads sprite PNGs + manifest.json. Missing sprites stay as placeholders (img: null).
export const NAMES = ['sit', 'walk', 'sleep', 'stretch', 'groom', 'pounce', 'scared', 'play'];
import { PET } from './pets.js';
const BASE = PET.base;

export function makeSprites() {
  const s = {};
  for (const n of NAMES) s[n] = { img: null, real: false, w: 44, h: 36, anchorX: 22, anchorY: 36 };
  return s;
}

// Mutates `sprites` in place. Resolves true when every sprite is a real image.
export async function loadSprites(sprites, bust = false) {
  const q = bust ? '?v=' + Date.now() : '';
  let man = {};
  try {
    const r = await fetch(BASE + 'manifest.json' + q, { cache: 'no-store' });
    if (r.ok) man = await r.json();
  } catch { /* no manifest yet */ }
  const blink = Array.isArray(man.blink) ? man.blink.filter((n) => NAMES.includes(n)) : [];
  await Promise.all(NAMES.map((n) => new Promise((done) => {
    if (bust && sprites[n].real) return done();
    const img = new Image();
    img.onload = () => {
      const m = man[n] || {};
      const w = img.naturalWidth, h = img.naturalHeight;
      sprites[n] = {
        img, real: true, w, h,
        anchorX: w / 2, // bounding-box centre: manifest anchorX is off-centre on some poses (would make the cat slide on pose change)
        anchorY: Number.isFinite(m.anchorY) ? m.anchorY : h,
      };
      done();
    };
    img.onerror = () => done();
    img.src = BASE + n + '.png' + q;
  })));
  // Optional blink variants: <name>_half.png / <name>_closed.png. Missing ones just disable blinking for that pose.
  await Promise.all(blink.flatMap((n) => ['half', 'closed'].map((v) => new Promise((done) => {
    if (sprites[n][v]) return done();
    const img = new Image();
    img.onload = () => { sprites[n][v] = img; done(); };
    img.onerror = () => done();
    img.src = BASE + n + '_' + v + '.png' + q;
  }))));
  // Optional walk cycle: walk_0..walk_{N-1}.png (manifest walkFrames). Missing frames fall back to walk.png.
  const nf = Number.isInteger(man.walkFrames) ? man.walkFrames : 0;
  if (nf > 1 && sprites.walk.real && !sprites.walk.frames) {
    const fr = await Promise.all(Array.from({ length: nf }, (_, i) => new Promise((done) => {
      const img = new Image();
      img.onload = () => done(img);
      img.onerror = () => done(null);
      img.src = BASE + 'walk_' + i + '.png' + q;
    })));
    if (fr.every(Boolean)) { sprites.walk.frames = fr; sprites.walk.img = fr[0]; } // walk.png is never drawn once the cycle exists
  }
  return NAMES.every((n) => sprites[n].real) && blink.every((n) => sprites[n].half && sprites[n].closed) && (nf < 2 || !!sprites.walk.frames);
}
