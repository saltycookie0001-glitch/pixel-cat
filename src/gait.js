// Short stand-up / sit-down lead between sitting and walking, built from existing frames (no new art):
// side walk -> turn frame 0 (standing, side view), backwalk -> backsit, frontwalk -> turn frame 2 (standing, front view).
const LEAD = 0.12; // seconds
const STAND = { walk: ['turn', 0], backwalk: ['backsit', 0], frontwalk: ['turn', 2] };

// prev = pose drawn last frame, want = pose moveToward chose from the speed. Returns the pose to draw; sets c.pin (frame to hold) while it stands.
export function gaitPose(c, dt, prev, want) {
  const w = want === 'run' ? 'walk' : want, stand = (k) => { c.pin = STAND[k]; return STAND[k][0]; }, g = c.gait;
  c.pin = null;
  const go = () => { c.gmv = w !== 'sit'; if (c.gmv) c.lastKind = w; return want; };
  if (g) {
    g.t -= dt;
    if (g.t > 0 && g.in === (w !== 'sit')) return stand(g.in ? w : g.kind);
    c.gait = null; return go(); // finished, or the cat changed its mind
  }
  if (w !== 'sit' && !c.gmv && prev !== 'turn') { c.gait = { in: true, t: LEAD }; return stand(w); } // a finished turn walks on at once
  if (w === 'sit' && c.gmv) { c.gmv = false; c.gait = { in: false, t: LEAD, kind: c.lastKind }; return stand(c.lastKind); }
  return go();
}
