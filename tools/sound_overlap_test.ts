// Bun test of the voice channel: bun tools/sound_overlap_test.ts
// A fake AudioContext counts how many voice sources (meows, hiss) are audible at once, then 3000 events fire in a storm.
let now = 0;
const live = new Set<any>(); let maxAny = 0, maxLive = 0, started = 0, purrGraphs = 0;
const node = (o: any = {}) => ({ connect() {}, ...o });
const param = (v = 0) => ({ value: v, setValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
class Src { buffer: any; playbackRate = param(1); loop = false; end = 0; connect() {}
  start() { started++; this.end = now + (this.buffer ? this.buffer.duration / this.playbackRate.value : 0.45); if (this.buffer?.voice) { live.add(this); } }
  fading = false;
  stop(t = now) { this.end = Math.min(this.end, t); this.fading = true; } }
(globalThis as any).window = globalThis;
(globalThis as any).fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) });
(globalThis as any).AudioContext = class {
  sampleRate = 8000; state = 'running'; destination = {};
  get currentTime() { return now; }
  createGain() { return node({ gain: param(1) }); }
  createBuffer(_c: number, n: number) { return { getChannelData: () => new Float32Array(n), duration: 1 }; }
  createBufferSource() { const s: any = new Src(); const orig = s.start.bind(s); s.start = (...a: any[]) => { orig(...a); if (!s.buffer) { s.buffer = null; } }; return s; }
  createBiquadFilter() { return node({ frequency: param(), type: '' }); }
  createOscillator() { purrGraphs++; return node({ frequency: param(), start() {}, stop() {}, type: '' }); }
  async decodeAudioData() { return { duration: 0.8, voice: true }; }
  resume() {}
};
const { Sound } = await import('../src/audio.js');
const s = new Sound(); s.on = true; s.unlock(); await new Promise((r) => setTimeout(r, 20));
// Count voices: a voice is audible while now < end. The noise-burst hiss is also a voice, so tag it by wrapping _burst.
const origBurst = s._burst.bind(s);
s._burst = (...a: any[]) => { const before = s.ctx.createBufferSource; origBurst(...a); if (a[4]) { const v = s.voice.src; v.buffer = { duration: 0.45, voice: true }; v.end = now + 0.45; live.add(v); } };
const kinds = ['click', 'short', 'soft', 'hungry', 'angry'];
for (let i = 0; i < 3000; i++) {
  now += Math.random() * 0.12;                                   // events 0-120 ms apart
  for (const v of [...live]) if (v.end <= now) live.delete(v);
  const r = Math.random();
  if (r < 0.7) s.meow({ kind: kinds[Math.floor(Math.random() * kinds.length)] }); else if (r < 0.85) s.hiss(); else s.setPurr(Math.random() < 0.5);
  for (const v of [...live]) if (v.end <= now) live.delete(v);
  const full = [...live].filter((v: any) => !v.fading).length; // a cut voice is only in its 30 ms fade-out
  maxLive = Math.max(maxLive, full); maxAny = Math.max(maxAny, live.size);
}
console.log('events=3000 voices started=' + started + ' max concurrent vocals=' + maxLive + ' (incl. 30 ms fade-out of a cut voice: ' + maxAny + ')' + ' purr graphs created=' + purrGraphs / 3);
if (maxLive !== 1 || purrGraphs / 3 > 1) { console.error('FAIL'); process.exit(1); }
console.log('PASS');
