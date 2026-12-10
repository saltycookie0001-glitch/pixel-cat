// Riding a window (Windows only): now and then the cat climbs the side of the foreground window, sits on its top edge and follows it while the user
// moves it. When the window closes, minimises or leaves the screen she drops (jumpdown -> land). Windows arrive from the helper (desktop/icons.ps1) as CSS px rects.
// ponytail: macOS has no window source, so g.win stays null and the feature is off there. Only the foreground window is ever offered (one at a time).
import { clamp, rand, sgn } from './util.js';
import { setState, margin } from './behaviors.js';
import { floorMin, wallStand, goTop, goThen, hopTo, onIcon } from './roam.js';

const RIDE = { minW: 150, minH: 60, stableS: 8, climb: 70, follow: 10, cool: [480, 900], staleS: 3 }; // widths in world units; stable: the window must rest this long first; climb: wall height to scale (the cat first walks up the screen beside the window)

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

const boxOf = (g, c, w) => ({ id: w.id, win: true, l: w.l, r: w.r, t: w.t, b: Math.min(w.b, w.t + RIDE.climb), cx: (w.l + w.r) / 2, // b: the cat walks up beside the window and scales only the last stretch
  hxFor: (side) => { const m = margin(g), a = Math.max(w.l, m) + 18, b = Math.min(w.r, g.W - m) - 18; return clamp(side > 0 ? a + rand(0, 30) : b - rand(0, 30), a, b); } });

// Where to stand beside the window: { x, side } (wall to climb) or just a spot beside it for a hop (no climb art / no room for the climb sprite).
function plan(g, c, w) {
  const box = boxOf(g, c, w), m = margin(g), ws = wallStand(g, c, box);
  if (ws) return { box, ws };
  const side = w.l - 16 >= m ? -1 : w.r + 16 <= g.W - m ? 1 : 0;
  return side ? { box, hopX: side < 0 ? w.l - 16 : w.r + 16 } : null;
}

export function rideOk(g, c) {
  const w = g.win;
  return g.desktop && !!w && c.cd.ride <= 0 && !c.perch && !c.inHouse && !g.bowl && !g.laser.on && c.stats.energy >= 30 && c.stats.mood >= 35
    && g.time - (g.winSince ?? g.time) >= RIDE.stableS && usable(g, w) && !!plan(g, c, w);
}

export function goRide(g, c) {
  const w = g.win, p = plan(g, c, w);
  c.cd.ride = rand(...RIDE.cool);
  if (!p) return;
  c.rideTo = { id: w.id, l: w.l, t: w.t };
  if (p.ws) return goTop(g, c, p.box, onWindow);
  const { box } = p;
  goThen(g, c, p.hopX, Math.min(g.gy, box.b + 4), () => hopTo(g, c, box.hxFor(sgn(box.cx - p.hopX)), box.t, { perch: box, then: onWindow }));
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
  hopTo(g, c, c.x, Math.min(g.gy, c.y + 70), { drop: true, then: () => setState(g, 'sit') });
}

// Every simulation step (before the cat updates): follow the window, drop when it is gone, keep the pet window's z-order and the props hidden while riding.
export function rideStep(g, dt) {
  if (g.win && g.time - (g.winAt ?? g.time) > RIDE.staleS) g.win = null; // helper dead or hung: the window is gone (drops a rider at once, no new ride)
  const c = g.cat, p = c.perch, w = g.win;
  if (p?.win) {
    if (!w || w.id !== p.id || !usable(g, w)) drop(g, c);
    else {
      const m = margin(g), tx = clamp(w.l + p.off, Math.max(w.l, m) + 14, Math.min(w.r, g.W - m) - 14), a = 1 - Math.exp(-RIDE.follow * dt);
      c.x += (tx - c.x) * a; c.y += (w.t - c.y) * a; // smooth: the window can jump when the user drags it
      p.t = w.t; p.l = w.l; p.r = w.r;
    }
  } else if (c.rideTo) { // on the way: give up if the window moved, went away or is no longer usable (or the cat was interrupted: any other state)
    const t = c.rideTo;
    if (!['walk', 'climb', 'hop'].includes(c.state) || (c.state === 'walk' && !c.goal?.busy)) c.rideTo = null; // any other walk (laser, bowl, wander) is an interruption
    else if (!w || w.id !== t.id || Math.abs(w.l - t.l) + Math.abs(w.t - t.t) > 12 || !usable(g, w)) {
      c.rideTo = null;
      if (c.state === 'climb') { c.cl = null; c.bobY = 0; }
      if (c.state === 'climb' || c.state === 'walk' || c.state === 'hop') setState(g, 'sit');
    }
  }
  const id = c.perch?.win ? c.perch.id : c.rideTo?.id ?? null; // pet window just above the ridden window
  g.boost = !!(c.perch?.win || c.rideTo);
  if (id !== g.rideSent) { g.rideSent = id; window.desktopPet?.ride(id); }
}
