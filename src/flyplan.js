// Pure helpers for the dragon's flight and fire (no DOM; unit-tested in tools/pure.test.js).
export const WING = { mid: -10, amp: 48, lo: -60, hi: 40 }; // wing angle (deg, clockwise, 0 = the art's rest pose) = mid + amp * sin(2 pi phase), kept inside lo..hi
export const flapAngle = (ph, amp = WING.amp, mid = WING.mid) => Math.max(WING.lo, Math.min(WING.hi, mid + amp * Math.sin(2 * Math.PI * ph)));

const KINDS = { floor: 3, icon: 2, win: 2, roof: 2 }; // landing spots and how much she likes them

// Where to fly. o: { W, gy, m (screen margin), minY (highest ground a standing pet fits under), x (now), S (surfaces) }; rnd: () => [0, 1).
// Returns { pts: cruise waypoints { x, y } (y = feet, screen coordinates; up to 60 % of the screen height above the floor), land: { s, x, y } (surface s, spot on it) }.
export function planFlight(o, rnd = Math.random) {
  const hi = Math.max(o.minY + 12, o.gy * 0.4), lo = Math.max(hi + 12, o.gy * 0.72), a = o.m + 28, b = Math.max(a + 1, o.W - o.m - 28);
  const pts = [], n = 2 + (rnd() < 0.35 ? 1 : 0);
  let x = o.x;
  for (let i = 0; i < n; i++) { // each leg crosses at least a third of the screen
    let nx = a;
    for (let k = 0; k < 8; k++) { nx = a + rnd() * (b - a); if (Math.abs(nx - x) >= o.W * 0.3) break; }
    pts.push({ x: nx, y: hi + rnd() * (lo - hi) }); x = nx;
  }
  const spots = o.S.filter((s) => KINDS[s.kind] && (s.kind === 'floor' || s.kind === 'roof' || s.r - s.l >= 8));
  let tot = 0; for (const s of spots) tot += KINDS[s.kind];
  let r = rnd() * tot, s = spots[0];
  for (const q of spots) { r -= KINDS[q.kind]; if (r <= 0) { s = q; break; } }
  if (!s) s = o.S[0];
  const pad = Math.min(14, (s.r - s.l) / 4);
  let lx = s.l + pad + rnd() * Math.max(0, s.r - s.l - 2 * pad);
  for (let k = 0; k < 6 && Math.abs(lx - x) < 30 && s.r - s.l > 60; k++) lx = s.l + pad + rnd() * (s.r - s.l - 2 * pad);
  return { pts, land: { s, x: lx, y: s.y } };
}

// Fire timeline (seconds): wind-up, breath, then an optional run of fireballs. Head tilt (deg, negative = nose up) for time t.
export const FIRE = { wind: 0.35, breath: 1.2, spitAt: 1.75, gap: 0.4, tilt: -16, ease: 0.3, tail: 0.35, cooldown: [120, 300], first: [60, 150] };
export const fireEnd = (spits) => (spits ? FIRE.spitAt + (spits - 1) * FIRE.gap + FIRE.tail : FIRE.wind + FIRE.breath + FIRE.tail);
export function fireHead(t, spits = 0) {
  const e = FIRE.wind + FIRE.breath + (spits ? FIRE.spitAt - FIRE.wind - FIRE.breath + (spits - 1) * FIRE.gap + 0.15 : 0); // nose stays up until the last fireball
  if (t < FIRE.wind) return FIRE.tilt * (t / FIRE.wind);
  return t < e ? FIRE.tilt : FIRE.tilt * Math.max(0, 1 - (t - e) / FIRE.ease);
}
