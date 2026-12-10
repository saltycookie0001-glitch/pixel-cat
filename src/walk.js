// The walk state: follow a goal along surfaces. The cat only walks left/right; to reach a goal on another surface it walks to a launch point
// and runs a leg (hop / drop / climb, legs.js), then plans again. Goals: point { x, sid (surface id; omitted = this one), speed, stop, busy, max, next }, bowl, laser.
import { sgn } from './util.js';
import { setState, moveToward, notice } from './behaviors.js';
import { hungerSignal } from './brain.js';
import { noseOff } from './eating.js';
import { surfacesOf, curSurf, planStep, runLeg, project } from './legs.js';

const DWELL = 1; // s: the laser must stay over another surface this long before she jumps there (until then she runs along her own)

const UPDATE = {};
UPDATE.walk = (g, c, dt) => {
  const goal = c.goal || { kind: 'point', x: c.x }, s = c.stats, mood = 0.75 + s.mood / 400;
  goal.t0 ??= g.time;
  if (g.time - goal.t0 > (goal.max ?? 20) && (goal.kind === 'point' || goal.kind === 'bowl')) return setState(g, 'sit'); // never walk forever
  let tx = c.x, sid = goal.sid, speed = 34 * mood, stop = 3, here = true; // here: the target is on the cat's own surface
  if (goal.kind === 'point') {
    tx = goal.x; speed = (goal.speed || 34) * mood; stop = goal.stop ?? 3;
    if (!goal.then && !goal.busy && notice(g, c)) return;
    hungerSignal(g, c);
  } else if (goal.kind === 'bowl') {
    if (!g.bowl || g.bowl.food <= 0) return setState(g, 'sit');
    tx = g.bowl.x - (sgn(g.bowl.x - c.x) || 1) * (noseOff(g, c) ?? 14); sid = 'floor'; speed = 55; stop = 2; // nose over the bowl (on the floor)
  } else if (goal.kind === 'laser') {
    if (!g.laser.on || !g.laser.vis || s.energy < 6) return setState(g, 'sit');
    c.chaseT += dt; tx = g.laser.x;
    const t = g.desktop ? project(surfacesOf(g), tx, g.laser.y + 1) : null, cur = g.desktop ? curSurf(g, c) : null; // the surface below the dot
    if (t && t.id !== goal.pid) { goal.pid = t.id; goal.since = g.time; }
    here = !t || t.id === cur.id;
    sid = here || g.time - goal.since < DWELL ? undefined : t.id;
    const d = here ? Math.abs(tx - c.x) : 1e3;
    speed = d > 60 ? 95 : d > 20 ? 62 : 40; stop = 8;
    if (c.chaseT > 30) { c.cd.laser = 6; return setState(g, 'sit'); }
    if (here && d < 22 && c.cd.act <= 0 && c.t > 0.2) return setState(g, 'pounce', { tx, kind: 'laser' });
  }
  const P = g.desktop ? planStep(g, c, tx, sid) : { tx };
  if (!P) return setState(g, 'sit'); // no way there
  if (moveToward(g, c, dt, P.tx, speed, P.leg ? 2 : stop)) {
    if (P.leg) return runLeg(g, c, P.leg, () => setState(g, 'walk', { goal })); // then plan again from the new surface
    goal.cb?.();
    if (goal.queue?.length) setState(g, 'walk', { goal: { ...goal, x: goal.queue.shift(), t0: undefined } });
    else if (goal.next) goal.next(g, c); // e.g. climb: sit on the icon
    else if (goal.kind === 'point') setState(g, goal.then || 'sit');
    else if (goal.kind === 'bowl') { c.face = sgn(g.bowl.x - c.x) || c.face; setState(g, 'eat'); }
  }
};
export const WALK = { enter: {}, update: UPDATE, pose: {} };
