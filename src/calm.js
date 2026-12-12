// Calm: the owner is busy, so surprises (gifts, greetings) wait. True on a call with "Quieter during calls" on, or when the foreground
// window covers at least 85% of the pet's own box. Pure: takes g (audio, win, cat, sprites).
export const COVER = 0.85;
export function calm(g) {
  if (g.audio?.call && g.audio?.quiet) return true;
  const w = g.win, c = g.cat;
  if (!w || !c?.box) return false;
  if (g.winAt !== undefined && g.time - g.winAt > 3) return false; // stale window data (the helper reports at least once a second)
  const b = c.box(g.sprites, c.y), area = (b.r - b.l) * (b.b - b.t);
  if (!(area > 0)) return false;
  const iw = Math.min(w.r, b.r) - Math.max(w.l, b.l), ih = Math.min(w.b, b.b) - Math.max(w.t, b.t);
  return iw > 0 && ih > 0 && (iw * ih) / area >= COVER;
}
