// Multi-frame animations: loads assets/sprites/anim/{idle,care,play}.json + <pose>_<i>.png (all optional).
// Missing poses fall back to the static sprites. Meta: { pose: { frames, fps, loop, eyeRect, headMoves, events: {name: frameIndex} } }
const BASE = 'assets/sprites/anim/';
const FRAGMENTS = ['idle', 'care', 'play', 'views', 'climb']; // views: backwalk frontwalk backsit turn; climb: climb climbreach climbledge jumpdown land
const loadImg = (src) => new Promise((done) => {
  const img = new Image();
  img.onload = () => done(img);
  img.onerror = () => done(null);
  img.src = src;
});

const rect = (r) => (Array.isArray(r) && r.length === 4 && r.every(Number.isFinite) ? r : null);

function validMeta(m) {
  return m && Number.isInteger(m.frames) && m.frames >= 1 && m.frames <= 64 && Number.isFinite(m.fps) && m.fps > 0 && m.fps <= 60;
}

// Mutates sprites[pose].anim. Returns how many fragment files were found (so the caller can keep polling).
export async function loadAnims(sprites, q = '') {
  const metas = Object.create(null);
  let found = 0;
  await Promise.all(FRAGMENTS.map(async (f) => {
    try {
      const r = await fetch(BASE + f + '.json' + q, { cache: 'no-store' });
      if (r.ok) { Object.assign(metas, await r.json()); found++; }
    } catch { /* fragment not produced yet */ }
  }));
  await Promise.all(Object.entries(metas).map(async ([pose, m]) => {
    if (!/^[a-z]+$/.test(pose) || !validMeta(m) || Object.hasOwn(sprites, pose) && sprites[pose].anim) return;
    const imgs = await Promise.all(Array.from({ length: m.frames }, (_, i) => loadImg(BASE + pose + '_' + i + '.png' + q)));
    if (!imgs.every(Boolean)) return; // incomplete: keep the static pose
    const w = imgs[0].naturalWidth, h = imgs[0].naturalHeight;
    const s = Object.hasOwn(sprites, pose) ? sprites[pose] : (sprites[pose] = { img: imgs[0], real: true, w, h, anchorX: w / 2, anchorY: h - 1 }); // e.g. 'run' has no static sprite
    const ev = {};
    for (const [k, v] of Object.entries(m.events || {})) if (Number.isInteger(v) && v >= 0 && v < m.frames) ev[k] = v;
    s.anim = {
      frames: imgs, fps: m.fps, fade: Number.isFinite(m.fade) ? m.fade : 0, loop: m.loop !== false, headMoves: !!m.headMoves, events: ev,
      eyeRect: rect(m.eyeRect),
      eyeRects: Array.isArray(m.eyeRects) && m.eyeRects.length === m.frames ? m.eyeRects.map(rect) : null, // per-frame eye box when the head translates
      headOffsets: Array.isArray(m.headOffsets) && m.headOffsets.length === m.frames ? m.headOffsets.map((o) => (Array.isArray(o) && o.every(Number.isFinite) ? o : [0, 0])) : null,
      noBlink: new Set(Array.isArray(m.noBlinkFrames) ? m.noBlinkFrames : []),
      loopRange: Array.isArray(m.trembleLoop) && m.trembleLoop.length === 2 ? m.trembleLoop : null,
      contactPoint: Array.isArray(m.contactPoint) && m.contactPoint.every(Number.isFinite) ? m.contactPoint : null,
    };
  }));
  return found;
}

export const animDur = (sprites, pose) => { const a = sprites[pose]?.anim; return a ? a.frames.length / a.fps : 0; };
