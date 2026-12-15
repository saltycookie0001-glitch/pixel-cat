// Cat entity: position, springs (squash & stretch), rendering. AI lives in behaviors.js.
import { clamp } from './util.js';

const DIST_POSES = new Set(['walk', 'run', 'backwalk', 'frontwalk']); // frames follow distance travelled, not time
const SOFT = new Set(['walk', 'backwalk', 'frontwalk', 'land', 'jump', 'turn', 'backsit']); // no pose-swap squash into or out of these

// Animation tuning (12 principles). All values are fractions or seconds; change here only.
export const ANIM = {
  leapStretch: 0.10, // body gets this much taller on take-off (width follows: volume kept)
  landSquash: [0.10, 0.14], // body gets this much shorter on landing (min, max; scales with impact speed)
  breath: { sit: [0.015, 2.4], sleep: [0.02, 1.3], groom: [0.018, 2.4] }, // [amplitude, rad/s]; sleep is slower
  shadowAlpha: 0.26, shadowFade: 0.6, shadowShrink: 0.45, shadowRise: 70, // shadow shrinks/fades fully at z = shadowRise
};
// ponytail: assumes source art faces right (true for current sprites); flip to -1 if art changes.
export const NATIVE_FACING = 1;
// Poses whose art faces LEFT (play: the striking paw is on the left). All other poses face right.
const NATIVE = { stretch: -1, scared: -1, play: -1 };
export const flipped = (pose, face) => face !== (NATIVE[pose] ?? NATIVE_FACING);

import { drawRig, hitRig } from './rig.js';
import { drawFly, hitFly } from './flyrig.js';
import { wearing, hatK, hatPoint, rigHatPoint, drawHat } from './hat.js';

const alphaCache = new WeakMap();
export function alphaOf(img) {
  let a = alphaCache.get(img);
  if (!a) {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0);
    a = x.getImageData(0, 0, c.width, c.height).data;
    alphaCache.set(img, a);
  }
  return a;
}

export class Cat {
  constructor(stats, x) {
    Object.assign(this, {
      stats, x, y: 0, z: 0, vx: 0, vy: 0, vz: 0, perch: null, perchUntil: 0, inHouse: false, dark: 0, fade: 1, face: 1, state: 'sit', pose: 'sit', t: 0, dur: 3, time: 0,
      sx: 1, sy: 1, vsx: 0, vsy: 0, ox: 0, bobY: 0, phase: 0, goal: null, idle: 0, petM: 0, petGap: 0,
      bats: 0, eye: 'open', stride: 0, chaseT: 0, pounces: 0, clicks: [], purring: false, sc: 1, ku: 1, zs: 1, landed: false, tx: 0,
      cd: { sleep: 0, ball: 0, laser: 0, pet: 0, scared: 0, cry: 0, act: 0, zoom: 0, attn: 0, follow: 0, curious: 0, climb: 0, bin: 0, house: 0, home: 0, ride: 240 },
      plays: 0, playLimit: 4, mem: [], lastMeal: -999, lastGroom: -999, lastStretch: -999, ev: [], evNext: [], synth: {}, hold: null, curT: 0, lastP: null, turnWait: 0, animT: 0, sprites: null,
    });
  }

  spd() { return Math.hypot(this.vx, this.vy); }

  // What to draw now: animation frame (time- or distance-driven) > walk-cycle frame > blink variant > base sprite.
  // Eye blinks on animated poses paste the <pose>_half/_closed eye patch at eyeRect (only when the head does not move).
  frame(s) {
    const a = s.anim;
    if (a) {
      const n = a.frames.length;
      let i;
      if (this.pin && this.pin[0] === this.pose) i = this.pin[1]; // held stand frame (gait.js)
      else if (DIST_POSES.has(this.pose)) i = this.spd() < 1 ? 0 : Math.floor((((this.stride % 1) + 1) % 1) * n);
      else {
        let k = Math.floor(this.animT * a.fps);
        const hold = this.hold || (this.state === 'scared' && a.loopRange); // e.g. butt wiggle 1-2, scared tremble 2-3
        if (hold && k > hold[0]) k = hold[0] + ((k - hold[0]) % (hold[1] - hold[0] + 1));
        i = a.loop ? k % n : Math.min(k, n - 1);
      }
      const img = a.frames[i], v = this.eye !== 'open' && s[this.eye] && !a.noBlink.has(i) && (a.eyeRects || a.headOffsets || !a.headMoves) && a.eyeRect;
      let patch = null;
      if (v) { // paste the closed/half eye patch where the eyes are on THIS frame
        const d = a.eyeRects?.[i] || a.eyeRect, o = a.headOffsets?.[i] || [0, 0];
        patch = { img: s[this.eye], src: a.eyeRect, dst: [d[0] + (a.eyeRects ? 0 : o[0]), d[1] + (a.eyeRects ? 0 : o[1]), d[2], d[3]] };
      }
      return { img, w: img.naturalWidth, h: img.naturalHeight, patch, idx: i }; // frames switch crisply: no cross-fade (it drew two cats)
    }
    if (this.pose === 'walk' && s.frames) { // standing on a walk pose shows walk_0, never the old walk.png
      const i = this.spd() < 1 ? 0 : Math.floor((((this.stride % 1) + 1) % 1) * s.frames.length);
      return { img: s.frames[i], w: s.w, h: s.h, idx: i };
    }
    return { img: (this.eye !== 'open' && s[this.eye]) || s.img, w: s.w, h: s.h };
  }

  animTick(dt) { // advance time-driven animation and fire its events (contact / land / leap / ...)
    const a = this.sprites?.[this.pose]?.anim;
    if (!a || DIST_POSES.has(this.pose)) return;
    const k0 = Math.floor(this.animT * a.fps), n = a.frames.length;
    this.animT += dt;
    const k1 = Math.floor(this.animT * a.fps);
    for (let k = k0 + 1; k <= k1; k++) {
      if (!a.loop && k > n - 1) break;
      const idx = a.loop ? k % n : k;
      if (!this.hold) for (const [name, f] of Object.entries(a.events)) if (f === idx) this.emit(name); // held loops fire no events
    }
  }

  squash(sx, sy) { this.sx = sx; this.sy = sy; }
  squashY(sy) { this.squash(1 / sy, sy); } // volume-preserving: feet stay anchored (layer draws from the bottom edge)

  springs(dt) {
    if (this.pose !== this._lp) { // pose swap: hard cut + tiny squash
      this.animT = 0;
      if (this._lp && !SOFT.has(this.pose) && !SOFT.has(this._lp)) this.squash(1.03, 0.96); // land keeps its own impact squash
      this._lp = this.pose;
    }
    this.vsx += ((1 - this.sx) * 260 - this.vsx * 16) * dt; this.sx += this.vsx * dt;
    this.vsy += ((1 - this.sy) * 260 - this.vsy * 16) * dt; this.sy += this.vsy * dt;
    if (!Number.isFinite(this.sx) || !Number.isFinite(this.sy)) { this.sx = this.sy = 1; this.vsx = this.vsy = 0; } // guard
  }

  // Helps events: states read c.took('contact'|'land'|'leap'); expect() = timed fallback when the pose has no animation event.
  emit(n) { this.evNext.push(n); }
  took(n) { return this.ev.includes(n); }
  expect(n, t) { if (this.sprites?.[this.pose]?.anim?.events[n] === undefined) this.synth[n] = t; } // timed fallback only without an animation event
  pollSynth() { for (const k in this.synth) if (this.t >= this.synth[k]) { this.evNext.push(k); delete this.synth[k]; } }
  nextFrame() { this.ev = this.evNext; this.evNext = []; }

  box(sprites, gy) {
    const s = sprites[this.pose] || sprites.sit, k = this.ku, top = gy - this.z;
    return { l: this.x - (s.w * k) / 2, r: this.x + (s.w * k) / 2, t: top - s.anchorY * k, b: top + (s.h - s.anchorY) * k };
  }

  draw(ctx, P, sprites, gy, time) {
    const s = sprites[this.pose] || sprites.sit;
    let sx = Number.isFinite(this.sx) ? this.sx : 1, sy = Number.isFinite(this.sy) ? this.sy : 1;
    const br = ANIM.breath[s.anim?.frames.length > 1 ? '' : this.state === 'sit' || this.state === 'sleep' ? this.state : this.pose]; // animated groom already moves in its frames
    if (br) { const b = 1 + br[0] * Math.sin(time * br[1]); sy *= b; sx /= b; }
    const fd = clamp(this.fade, 0, 1);
    if (fd <= 0.01) return; // inside the house
    sx *= (0.75 + 0.25 * fd) * this.zs; sy *= (0.75 + 0.25 * fd) * this.zs; // shrinks into the doorway (zs: smaller with depth, home.js)
    sx = clamp(sx, 0.4, 1.6); sy = clamp(sy, 0.4, 1.6); // guard: a stuck scale must never hide the cat
    const cx = Math.round((this.x + this.ox) * P), cy = Math.round((gy - this.z + this.bobY) * P);
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;
    const f = this.frame(s);
    if (this.dark > 0) ctx.filter = 'brightness(' + (1 - this.dark).toFixed(2) + ')'; // in the dark doorway (home.js)
    this.shadow(ctx, P, gy, f);
    ctx.globalAlpha = fd;
    const rg = this.rigOf(sprites);
    const hat = wearing() && sprites.hat; // Santa hat (hat.js)
    if (rg) this.rig_(ctx, rg, flipped(this.pose, this.face), cx, cy, sx, sy, hat); else this.layer(ctx, f, flipped(this.pose, this.face), cx, cy, sx, sy, hat);
    ctx.globalAlpha = 1; if (this.dark > 0) ctx.filter = 'none';
  }

  rigOf(sprites) { // cut-out walk (rig.js); frame art otherwise. The stand lead (gait.js) is drawn by the rig too: no pop between art and rig
    const stand = this.pin && this.pin[0] === 'turn' && this.pin[1] === 0;
    return (this.pose === 'walk' || stand || (this.pose === 'fly' && sprites.rig?.fly)) && sprites.rig?.ok ? sprites.rig : null; // 'fly': the dragon's flight rig (flyrig.js)
  }

  rig_(ctx, rg, flip, cx, cy, sx, sy, hat) {
    ctx.save(); ctx.translate(cx, cy);
    if (flip) ctx.scale(-1, 1);
    ctx.save(); ctx.scale(sx, sy); const head = (this.pose === 'fly' ? drawFly : drawRig)(ctx, rg, this, this.sc); ctx.restore();
    const hp = hat && rigHatPoint(hat, rg, head); // the hat keeps whole device pixels: it follows the squashed head but is not squashed itself
    if (hp) drawHat(ctx, hat, hp[0] * this.sc * sx, hp[1] * this.sc * sy, hatK(this.sc * this.zs), 1, this.sc * sy);
    ctx.restore();
  }

  layer(ctx, f, flip, cx, cy, sx, sy, hat) {
    const dw = Math.max(1, Math.round(f.w * this.sc * sx)), dh = Math.max(1, Math.round(f.h * this.sc * sy));
    const ax = Math.round(dw / 2), ay = dh; // sprites are cropped tight: the bottom edge is the ground contact
    ctx.save();
    ctx.translate(cx, cy);
    if (flip) ctx.scale(-1, 1);
    if (f.img) {
      ctx.drawImage(f.img, -ax, -ay, dw, dh);
      if (f.patch) {
        const [sx0, sy0, sw, sh] = f.patch.src, [ex, ey, ew, eh] = f.patch.dst, kx = dw / f.w, ky = dh / f.h;
        ctx.drawImage(f.patch.img, sx0, sy0, sw, sh, -ax + ex * kx, -ay + ey * ky, ew * kx, eh * ky);
      }
      const hp = hat && hatPoint(hat, this.pose, f.idx);
      if (hp) drawHat(ctx, hat, -ax + (hp[0] * dw) / f.w, -ay + (hp[1] * dh) / f.h, hatK(this.sc * this.zs), hp[2], dh / f.h, hp[3], hp[4], hp[5]);
    } else { ctx.fillStyle = '#d9a066'; ctx.fillRect(-ax, -ay, dw, dh); ctx.fillStyle = '#8a5a30'; ctx.fillRect(-ax, -ay, dw, Math.max(2, dh * 0.08)); }
    ctx.restore();
  }

  // Desktop mode click-through: is the opaque sprite pixel under world point (wx, wy)?
  hitPixel(sprites, P, gy, wx, wy) {
    const rg = this.fade >= 0.6 && this.rigOf(sprites);
    if (rg) { // the rig is drawn: test its parts, not the frame art
      const k = this.sc * this.sx * this.zs, l = this.sc * this.sy * this.zs, lx = (wx * P - (this.x + this.ox) * P) / k;
      return (this.pose === 'fly' ? hitFly : hitRig)(rg, this, flipped(this.pose, this.face) ? -lx : lx, (wy * P - (gy - this.z + this.bobY) * P) / l, alphaOf);
    }
    const f = this.frame(sprites[this.pose] || sprites.sit), img = f.img;
    if (!img || this.fade < 0.6) return false;
    const dw = Math.round(f.w * this.sc * this.sx), dh = Math.round(f.h * this.sc * this.sy);
    let lx = wx * P - (this.x + this.ox) * P;
    if (flipped(this.pose, this.face)) lx = -lx;
    const u = Math.floor(((lx + Math.round(dw / 2)) / dw) * img.naturalWidth);
    const v = Math.floor(((wy * P - (gy - this.z + this.bobY) * P + dh) / dh) * img.naturalHeight);
    if (u < 0 || v < 0 || u >= img.naturalWidth || v >= img.naturalHeight) return false;
    return alphaOf(img)[(v * img.naturalWidth + u) * 4 + 3] > 24;
  }

  shadow(ctx, P, gy, f) {
    const lift = clamp(this.z / ANIM.shadowRise, 0, 1), w = (f.w * this.ku * 0.5 * this.zs) * (1 - lift * ANIM.shadowShrink);
    ctx.fillStyle = '#1a0f0c';
    ctx.globalAlpha = ANIM.shadowAlpha * (1 - lift * ANIM.shadowFade) * clamp(this.fade, 0, 1);
    for (let j = -2; j <= 2; j++) {
      const hw = Math.round((w / 2) * Math.sqrt(1 - (j / 3) ** 2));
      ctx.fillRect(Math.round(this.x - hw) * P, Math.round(gy + j) * P, hw * 2 * P, P);
    }
    ctx.globalAlpha = 1;
  }
}
