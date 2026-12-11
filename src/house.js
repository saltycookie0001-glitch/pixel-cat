// The cat's house (Electron pet only): bottom-right corner of the work area. The cat sleeps inside, sits on the roof,
// eats from the bowl and scratches the post. Sprite px = world unit (house.png, house_front.png, house.json: tools/make_house.py).
// Feature positions come from housegeo.js (one scale factor). Walking in and out of the door: home.js.
// ponytail: the cat is drawn in front of the house, except in the doorway where house_front.png covers it (no other depth sorting).
import { clamp, rand, chance, sgn } from './util.js';
import { setState, margin } from './behaviors.js';
import { floorMin, goThen, homeSid } from './legs.js';
import { roofPerch } from './surfaces.js';
import { noseOff, startEat, eatPose } from './eating.js';
import { iconBox, hits, findSpot, spotKey } from './houseplace.js';
import { houseGeo } from './housegeo.js';
import { drawLife } from './home.js';
import { alphaOf } from './cat.js';
import { PET } from './pets.js';

// Where the walls really are: the typical outermost opaque column per row between the eave overhang and the base slab (median, so the scratch post
// that sticks out low down does not push the climb away from the wall higher up), sprite px.
function wallSpan(im, G) {
  const a = alphaOf(im), w = im.naturalWidth, L = [], R = [];
  for (let j = Math.ceil(G.eaveY + 6); j < Math.floor(G.floor) - 4; j++) {
    let l = -1, r = -1;
    for (let i = 0; i < w; i++) if (a[(j * w + i) * 4 + 3] > 24) { if (l < 0) l = i; r = i + 1; }
    if (l >= 0) { L.push(l); R.push(r); }
  }
  const med = (v) => v.sort((p, q) => p - q)[v.length >> 1];
  return L.length ? [med(L), med(R)] : G.wall;
}
const MARGIN = 6; // screen margin (world units)
const ART = PET.base;

// The back layer is required; house_front.png + house.json (door and window boxes) are optional (without them: old fade-in-the-door, no front layer).
export function loadHouse(g) {
  const pic = (n) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = ART + n; });
  const man = fetch(ART + 'house.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  Promise.all([pic('house.png'), pic('house_front.png'), man]).then(([img, front, m]) => {
    if (!img) return;
    g.houseGeo = houseGeo(img.naturalWidth, m);
    g.houseFrontImg = m?.door && front && front.naturalWidth === img.naturalWidth && front.naturalHeight === img.naturalHeight ? front : null;
    g.houseImg = img; layoutHouse(g);
  });
}

// Place the house (call after every layout and icon update) and rebuild its cached layer.
// It sits on the free spot nearest the bottom-right corner. It moves only when its spot is blocked (or the screen changed),
// or when a nearer spot frees up and the cat is not busy with the house. A cat inside or on the house moves with it.
export function layoutHouse(g) {
  const im = g.houseImg, c = g.cat;
  if (!im || !g.gy) return;
  const w = im.naturalWidth, h = im.naturalHeight, old = g.house;
  const best = findSpot(g.icons, g.W, g.gy, w, h, MARGIN);
  let pick = old;
  if (!old || old.W !== g.W || old.gy !== g.gy || old.P !== g.P || old.w !== w) pick = best; // first layout or screen change
  else if (hits(g.icons.map(iconBox), old.x0, old.by - h, w, h)) { if (best.x0 !== old.x0 || best.by !== old.by) pick = best; } // blocked: move
  else if (spotKey(g.W, best.x0, best.by, g.gy) < spotKey(g.W, old.x0, old.by, g.gy)
    && !(c.inHouse || c.perch?.house || ['walk', 'enter', 'leave', 'chore', 'hop', 'climb'].includes(c.state))) pick = best; // nearer spot freed up
  if (pick !== old) {
    const x0 = pick.x0, by = pick.by;
    const G = g.houseGeo, y0 = by - h, [dl, dt, dr, db] = G.doorBox;
    g.house = { x0, y0, by, w, h, geo: G, door: x0 + G.door, fy: y0 + G.floor, dbox: { l: x0 + dl, t: y0 + dt, r: x0 + dr, b: y0 + db }, wall: wallSpan(im, G), free: pick.free, W: g.W, gy: g.gy, P: g.P }; // fy: where the cat's feet stand inside the doorway
    if (old) carryCat(g);
  }
  buildHouse(g);
}

// The house moved: bring a cat on the roof along, and drop a stale chore.
function carryCat(g) {
  const c = g.cat, H = g.house;
  if (c.hop?.perch?.house && c.state === 'hop') { c.hop.perch = roofPerch(H); c.hop.x = c.hop.perch.cx; c.hop.y = c.hop.perch.t; }
  if (c.perch?.house) { c.perch = roofPerch(H); c.x = c.perch.cx; c.y = c.perch.t; }
  else if (c.state === 'chore') setState(g, 'sit');
  else if (c.state === 'enter' || c.state === 'leave') { c.x = H.door; c.y = H.by; setState(g, 'sit'); } // stale door position: stand at the new door
}

// "Under the folders": the house is drawn in our window, above the desktop icons, so it is made see-through where an icon sits.
export function buildHouse(g) {
  const H = g.house, P = g.P;
  if (!H) return;
  for (const [key, img] of [['houseCv', g.houseImg], ['houseFrontCv', g.houseFrontImg]]) {
    if (!img) { g[key] = null; continue; }
    const cv = g[key] || (g[key] = document.createElement('canvas'));
    cv.width = H.w * P; cv.height = H.h * P;
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.drawImage(img, 0, 0, cv.width, cv.height);
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = 'rgba(0,0,0,0.6)';
    for (const i of g.icons) { // only when no icon-free spot exists is there anything to ghost
      const { l, t, r, b } = iconBox(i);
      if (r < H.x0 || l > H.x0 + H.w || b < H.y0 || t > H.y0 + H.h) continue;
      c.fillRect((l - H.x0) * P, (t - H.y0) * P, (r - l) * P, (b - t) * P);
    }
  }
}

export function drawHouse(ctx, P, g) {
  if (!g.house || !g.houseCv) return;
  ctx.drawImage(g.houseCv, g.house.x0 * P, Math.round(g.house.by * P) - g.house.h * P);
  drawLife(ctx, P, g);
}

// After the cat: the front wall and door frame cover a cat that stands in the doorway (the opening itself is transparent).
export function drawHouseFront(ctx, P, g) {
  const H = g.house, c = g.cat;
  if (H && g.houseFrontCv && (c.state === 'enter' || c.state === 'leave') && c.y <= H.fy + 0.5) ctx.drawImage(g.houseFrontCv, H.x0 * P, Math.round(H.by * P) - H.h * P);
}

// A ball that rests in the house footprint rolls out to the nearer side with room (the house is drawn under it and the roof does not stop it).
export function nudgeBall(g) {
  const H = g.house, b = g.ball;
  if (!H || b.drag || b.y < g.gy + g.groundOff - b.r - 1 || b.x <= H.x0 - b.r || b.x >= H.x0 + H.w + b.r) { b.nudge = 0; return; }
  if (!b.nudge) { // pick the side once per rest (no ping-pong); neither side has room: left, away from the screen edge
    const left = H.x0 - b.r * 2 >= 0, right = H.x0 + H.w + b.r * 2 <= g.W;
    b.nudge = right && (!left || b.x >= H.x0 + H.w / 2) ? 1 : -1;
  }
  b.vx = b.nudge * 45;
}

// ---- actions (brain.js) ----
const ready = (g) => g.desktop && !!g.house;
export const homeOk = (g) => ready(g);
export const roofOk = (g) => ready(g) && g.house.y0 + g.house.geo.roofTop >= floorMin(g) + 2; // the cat must fit on screen up there

export function goHome(g, c) {
  c.cd.home = rand(120, 240);
  goThen(g, c, g.house.door, homeSid(g), () => setState(g, 'enter'));
}

// Roof: the planner (legs.js) walks to the house, scales a side wall with the climb frames up to the eave, then hops up the slope to the apex.
// No climb art: the planner hops from the door ground when it can reach the eave; if no route exists the cat gives up (sits).
export function goRoof(g, c) {
  const p = roofPerch(g.house);
  c.cd.house = rand(90, 180);
  goThen(g, c, p.cx, p.id, () => {
    c.perchUntil = g.time + rand(30, 80);
    if (c.stats.energy < 85 && c.cd.sleep <= 0 && chance(0.4)) setState(g, 'sleep');
    else { setState(g, 'sit'); c.dur = rand(5, 9); }
  });
}

// Hungry: walk to the bowl and wait there (sits, meows now and then, see brain.js hungerSignal) until the owner fills it.
export function goBowlWait(g, c) {
  const H = g.house, off = noseOff(g, c);
  c.cd.beg = rand(60, 120); c.cd.cry = 0;
  goThen(g, c, clamp(H.x0 + H.geo.bowl - (off ?? 12), margin(g), g.W - margin(g)), homeSid(g), () => { c.face = 1; setState(g, 'sit'); c.dur = rand(12, 20); });
}

const chore = (kind, meal = false) => (g, c) => {
  const H = g.house, G = H.geo;
  c.cd.house = rand(90, 180);
  const off = kind === 'eat' ? noseOff(g, c) : null; // nose over the bowl (the cat faces right here)
  const x = off === null ? (kind === 'eat' ? G.bowl : G.post[0]) - 12 : G.bowl - off; // 12: stand-off of the cat's body (not house-sized)
  goThen(g, c, clamp(H.x0 + x, margin(g), g.W - margin(g)), homeSid(g), () => setState(g, 'chore', { kind, meal }));
};
export const goBowl = chore('eat');
export const fillBowl = chore('eat', true); // tray "Fill the bowl": a full meal at the house bowl
export const goPost = chore('scratch');

// ---- states ----
const ENTER = {}, UPDATE = {}; // 'enter' / 'leave' / 'hide' (the doorway): home.js

ENTER.chore = (g, c, o) => {
  c.vx = 0; c.face = 1; c.chore = o.kind; c.meal = !!o.meal; c.dur = o.meal ? 5.5 : rand(4, 6); c.munchT = 0;
  if (o.kind === 'eat') startEat(g, c, g.house.x0 + g.house.geo.bowl);
  if (o.kind === 'scratch') { c.pose = 'play'; c.expect('contact', 0.3); } // paw swipes at the post
};
UPDATE.chore = (g, c, dt) => {
  c.vx = 0;
  if (c.chore === 'eat') {
    if ((c.munchT -= dt) <= 0) { c.munchT = 0.3; g.audio.munch(); if (!c.plan) c.squash(1.03, 0.94); }
    eatPose(g, c);
    c.stats.hunger = Math.min(100, c.stats.hunger + 8 * dt); c.stats.appetite = Math.max(0, c.stats.appetite - (c.meal ? 22 : 5) * dt); // a snack (about 5 s) takes ~25 off the real-time hunger, a filled bowl (5.5 s) ends it
  } else if (c.took('contact')) {
    g.fx.emit('star', g.house.x0 + g.house.geo.post[0] - 2, g.house.y0 + g.house.geo.post[1], { life: 0.3 });
    g.audio.blip(240 + rand(0, 60), 0.04, 0.05);
    c.stats.mood = Math.min(100, c.stats.mood + 0.8);
    c.expect('contact', c.t + 0.45);
  }
  if (c.t > c.dur) { c.stats.mood = Math.min(100, c.stats.mood + 2); setState(g, chance(0.5) ? 'groom' : 'sit'); }
};

export const HOUSE = { enter: ENTER, update: UPDATE, pose: { chore: 'sit' } };
