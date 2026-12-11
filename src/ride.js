// Riding a window (Windows only): now and then the cat climbs the side of the foreground window, sits on its top edge and follows it while the user
// moves it. When the window closes, minimises or leaves the screen she drops (jumpdown -> land). Windows arrive from the helper (desktop/icons.ps1) as CSS px rects.
// ponytail: macOS has no window source, so g.win stays null and the feature is off there. Only the foreground window is ever offered (one at a time).
import { clamp, rand, sgn } from './util.js';
import { setState, margin } from './behaviors.js';
import { onIcon } from './roam.js';
import { floorMin, goThen, fall, planStep } from './legs.js';
import { winBox } from './surfaces.js';

const RIDE = { minW: 150, minH: 60, stableS: 8, follow: 10, cool: [480, 900], staleS: 3 }; // widths in world units; stable: the window must rest this long first

// Called with every helper message (a window rect in CSS px, or null).
export function setWindow(g, w) {
  const k = g.cssU, old = g.win;
  g.winRaw = w; g.winAt = g.time; // the helper reports at least once a second (see rideStep: stale data = no window)
  g.win = w && { id: w.id, l: w.x * k, t: w.y * k, r: (w.x + w.w) * k, b: (w.y + w.h) * k };
  if (!g.win || !old || old.id !== g.win.id || Math.abs(old.l - g.win.l) + Math.abs(old.t - g.win.t) > 1) g.winSince = g.time; // moved or new: not "resting"
}

// Is the top edge a place to sit: on screen, wide and tall enough, the cat fits above it?
export const usable = (g, w) => !!w && w.r - w.l >= RIDE.minW && w.b - w.t >= RIDE.minH && w.t >= floorMin(g) + 2 && w.t <= g.gy - 40
  && Math.min(w.r, g.W - margin(g)) - Math.max(w.l, margin(g)) >= RIDE.minW * 0.7;

export function rideOk(g, c) {
  const w = g.win;
  return g.desktop && !!w && c.cd.ride <= 0 && !c.perch && !c.inHouse && !g.bowl && !g.laser.on && c.stats.energy >= 30 && c.stats.mood >= 35
    && g.time - (g.winSince ?? g.time) >= RIDE.stableS && usable(g, w) && g.winOk === w && !!planStep(g, c, w.l, w.id);
}

// Walk, jump or climb (planner in legs.js: usually up the side of the window from the floor) to the top edge, then sit there.
export function goRide(g, c) {
  const w = g.win;
  c.cd.ride = rand(...RIDE.cool);
  if (!w || g.winOk !== w || !planStep(g, c, w.l, w.id)) return;
  c.rideTo = { id: w.id, l: w.l, t: w.t };
  goThen(g, c, winBox(w, margin(g), g.W).hxFor(sgn(w.l + w.r - 2 * c.x)), w.id, () => onWindow(g, c));
}

function onWindow(g, c) { // on the edge: remember where along it she sits, then sit or nap like on an icon
  const w = g.win, p = c.perch;
  c.rideTo = null;
  if (!w || !p?.win || w.id !== p.id) return drop(g, c);
  p.off = c.x - w.l; p.dropped = false;
  onIcon(g, c);
}

// Fall off the window: jumpdown in the air, land crouch on touchdown (roam.js hop with drop).
function drop(g, c) {
  c.perch = null; c.rideTo = null;
  fall(g, c, () => setState(g, 'sit')); // to the surface below (floor or an icon), landing crouch
}

// Every simulation step (before the cat updates): follow the window, drop when it is gone, keep the pet window's z-order and the props hidden while riding.
export function rideStep(g, dt) {
  if (g.win && g.time - (g.winAt ?? g.time) > RIDE.staleS) g.win = null; // helper dead or hung: the window is gone (drops a rider at once, no new ride)
  g.winOk = usable(g, g.win) ? g.win : null; // surfaces.js: a usable foreground window is a surface
  const c = g.cat, p = c.perch, w = g.win;
  if (p?.win) {
    if (c.state === 'walk' && w) p.off = c.x - w.l; // she walks along the top edge: remember where
    if (!w || w.id !== p.id || !usable(g, w)) drop(g, c);
    else {
      const m = margin(g); p.off ??= c.x - w.l; // a perch that never got its offset (landed by flying): sit where she is
      const tx = clamp(w.l + p.off, Math.max(w.l, m) + 14, Math.min(w.r, g.W - m) - 14), a = 1 - Math.exp(-RIDE.follow * dt);
      c.x += (tx - c.x) * a; c.y += (w.t - c.y) * a; // smooth: the window can jump when the user drags it
      p.t = w.t; p.l = w.l; p.r = w.r;
    }
  } else if (c.rideTo) { // on the way: give up if the window moved, went away or is no longer usable (or the cat was interrupted: any other state)
    const t = c.rideTo;
    if (!['walk', 'climb', 'hop'].includes(c.state) || (c.state === 'walk' && !c.goal?.busy)) c.rideTo = null; // any other walk (laser, bowl, wander) is an interruption
    else if (!w || w.id !== t.id || Math.abs(w.l - t.l) + Math.abs(w.t - t.t) > 12 || !usable(g, w)) {
      c.rideTo = null;
      if (c.state === 'climb' || c.state === 'walk' || c.state === 'hop') setState(g, 'sit');
    }
  }
  const id = c.perch?.win ? c.perch.id : c.rideTo?.id ?? null; // pet window just above the ridden window
  g.boost = !!(c.perch?.win || c.rideTo);
  if (id !== g.rideSent) { g.rideSent = id; window.desktopPet?.ride(id); }
}
