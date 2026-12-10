// Cat sounds: meows are real recordings (assets/sounds); purr, munch, hiss, blips are synthesized (WebAudio).
// Autoplay rules: the AudioContext is only created inside a user gesture (unlock()).
import { rand } from './util.js';

const VOICE = 0.7; // the cat's own sounds (meows, hiss, purr, chirp) are 30% quieter than the rest; the call factor in _vol() applies on top

export class Sound {
  constructor() { this.ctx = null; this.on = false; this.hidden = false; this.call = false; this.quiet = true; this.callTimer = 0; this.purrWant = false; this.p = null; this.lastThud = 0; this.voice = null; }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this._vol();
      this.master.connect(this.ctx.destination);
      const n = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this._load();
    return true;
  }

  setEnabled(v) {
    this.on = v;
    if (v) this.unlock();
    this._ramp(0.05);
    this._purr(v && this.purrWant);
    if (!v) this._cut(0.03);
  }

  _vol() { return this.on ? (this.call && this.quiet ? 0.12 : 0.6) : 0; } // 20% of 0.6 while the owner is on a call
  _ramp(tc) { if (this.master) this.master.gain.setTargetAtTime(this._vol(), this.ctx.currentTime, tc); this.volTarget = this._vol(); }

  // Microphone in use (a call): fade down at once, fade back 5 s after the mic is free (no flapping).
  setCall(c) {
    clearTimeout(this.callTimer);
    if (c) { this.call = true; this._ramp(0.4); } else if (this.call) this.callTimer = setTimeout(() => { this.call = false; this._ramp(0.8); }, 5000);
  }
  setQuiet(q) { this.quiet = q; this._ramp(0.4); }

  // Window hidden (tray, minimized): silence the purr and any meow at once.
  setHidden(h) {
    this.hidden = h;
    this._purr(this.on && this.purrWant);
    if (h) this._cut(0.03);
  }

  setPurr(want) {
    if (want === this.purrWant) return;
    this.purrWant = want;
    this._purr(this.on && want);
  }

  // One purr graph for the whole session: it only fades in and out, so a quick pet / stop / pet never stacks two purrs.
  _purr(on) {
    const c = this.ctx;
    if (!c) return;
    on = on && !this.hidden;
    if (on && !this.p) {
      const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240;
      const am = c.createGain(); am.gain.value = 0.5;
      const lfo = c.createOscillator(); lfo.frequency.value = 25;
      const lg = c.createGain(); lg.gain.value = 0.5;
      lfo.connect(lg); lg.connect(am.gain); // amplitude flutter = the purr
      const sub = c.createOscillator(); sub.type = 'triangle'; sub.frequency.value = 54;
      const out = c.createGain(); out.gain.value = 0;
      src.connect(lp); lp.connect(am); sub.connect(am); am.connect(out); out.connect(this.master);
      src.start(); lfo.start(); sub.start();
      this.p = { src, lfo, sub, out };
    }
    if (this.p) this.p.out.gain.setTargetAtTime(on ? 1.5 * VOICE : 0, c.currentTime, on ? 0.3 : 0.08);
  }

  // Voice channel: the cat has one voice. A new meow or hiss is dropped while one plays (plus a short gap after it);
  // force=true (hiss, angry meow) cuts the current voice with a 30 ms fade instead.
  _takeVoice(dur, force) {
    const t = this.ctx.currentTime, v = this.voice;
    if (v && t < v.end + 0.12) { if (!force) return false; this._cut(0.03); }
    this.voice = { end: t + dur, gain: null, src: null };
    return true;
  }

  _cut(fade) {
    const v = this.voice, c = this.ctx;
    this.voice = null;
    if (!v || !v.src) return;
    const t = c.currentTime;
    v.gain.gain.cancelScheduledValues(t); v.gain.gain.setValueAtTime(v.gain.gain.value, t); v.gain.gain.linearRampToValueAtTime(0, t + fade);
    try { v.src.stop(t + fade + 0.01); } catch { /* already stopped */ }
  }

  _ok() { return this.on && this.ctx && !this.hidden; }

  // Real cat recordings (assets/sounds, see CREDITS.txt). Decoded once after the first user gesture.
  async _load() {
    if (this.clips) return;
    this.clips = {};
    const names = ['meow_a', 'meow_b', 'meow_c', 'meow_d', 'meow_e', 'meow_f', 'meow_g', 'hungry'];
    await Promise.all(names.map(async (n) => {
      try {
        const r = await fetch('assets/sounds/' + n + '.wav');
        if (r.ok) this.clips[n] = await this.ctx.decodeAudioData(await r.arrayBuffer());
      } catch { /* missing clip: that meow stays silent */ }
    }));
    console.log('[sound] ' + Object.keys(this.clips).length + ' of ' + names.length + ' clips decoded');
  }

  // kind: click (any meow) | short | soft (greeting) | hungry | angry (slowed, lower). Never the same clip twice in a row.
  meow({ kind = 'click' } = {}) {
    if (!this._ok() || !this.clips) return;
    const all = Object.keys(this.clips);
    let pool = kind === 'hungry' ? ['hungry'] : kind === 'short' || kind === 'soft' ? ['meow_f', 'meow_g', 'meow_c'] : all.filter((n) => n !== 'hungry');
    pool = pool.filter((n) => this.clips[n]);
    if (pool.length > 1) pool = pool.filter((n) => n !== this.lastMeow);
    if (!pool.length) return;
    const name = pool[Math.floor(Math.random() * pool.length)];
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain();
    s.buffer = this.clips[name];
    s.playbackRate.value = (kind === 'angry' ? rand(0.78, 0.86) : rand(0.92, 1.08));
    if (!this._takeVoice(s.buffer.duration / s.playbackRate.value, kind === 'angry')) return;
    this.lastMeow = name;
    g.gain.value = rand(0.85, 1) * (kind === 'soft' ? 0.55 : 1) * VOICE;
    s.connect(g); g.connect(this.master); s.start();
    this.voice.src = s; this.voice.gain = g;
  }

  _burst(freq, dur, gain, type = 'highpass', voice = false) {
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t, Math.random()); s.stop(t + dur + 0.02);
    if (voice) { this.voice.src = s; this.voice.gain = g; }
  }

  hiss() { if (this._ok() && this._takeVoice(0.47, true)) this._burst(3500, 0.45, 0.35 * VOICE, 'highpass', true); }
  munch() { if (this._ok()) this._burst(900, 0.08, 0.25, 'bandpass'); }
  tick() { if (this._ok()) this.blip(900, 0.04, 0.12); }

  blip(f, dur = 0.12, gain = 0.2) {
    if (!this._ok()) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.8, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }

  chirp() { this.blip(rand(520, 700), 0.14, 0.22 * VOICE); }

  thud(v) {
    if (!this._ok()) return;
    const c = this.ctx, t = c.currentTime;
    if (t - this.lastThud < 0.06) return;
    this.lastThud = t;
    const o = c.createOscillator(), g = c.createGain(), a = Math.min(0.3, v / 1800);
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.12);
    g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.16);
  }
}
