// Picking the cat up (desktop): drag her with the pointer; on release she jumps down (jumpdown -> fall -> land) onto the surface below her feet.
import { clamp } from './util.js';
import { setState, margin } from './behaviors.js';
import { floorMin, surfacesOf, project, hopTo } from './legs.js';

export function carryStart(g, p) {
  const c = g.cat;
  if (c.fly) { c.y -= c.z; c.fly = c.fp = null; } // grabbed in the air: the hand holds it where it hangs (y becomes the feet's height, not the floor line)
  c.y = Math.max(floorMin(g), c.y + (c.bobY || 0)); c.bobY = 0; // grabbed on a wall or the stalk: the hand holds her where she hangs, not at the floor line below
  c.hop = c.cl = c.rideTo = c.perch = null; c.z = c.vz = c.vx = c.vy = 0; // whatever she was doing: the hand wins
  setState(g, 'carry', { off: { x: c.x - p.x, y: c.y - p.y } });
}

export function carryEnd(g) {
  const c = g.cat;
  if (c.state !== 'carry') return;
  const s = project(surfacesOf(g), c.x, c.y); // the surface at or just below her feet
  hopTo(g, c, clamp(c.x, s.l, s.r), s.y, { drop: true, perch: s.ref, then: () => setState(g, 'sit') });
}

const ENTER = {}, UPDATE = {};
ENTER.carry = (g, c, o) => { c.cf = o.off; c.pose = g.sprites.jumpdown?.anim ? 'jumpdown' : 'sit'; c.vx = c.vy = 0; };
UPDATE.carry = (g, c) => {
  const p = g.pointer, m = margin(g);
  c.vx = c.vy = 0; c.ox = Math.sin(c.t * 7) * 0.8; // dangles
  if (!p) return;
  c.x = clamp(p.x + c.cf.x, m, g.W - m); c.y = clamp(p.y + c.cf.y, floorMin(g), g.gy);
};
export const CARRY = { enter: ENTER, update: UPDATE, pose: { carry: 'sit' } };
