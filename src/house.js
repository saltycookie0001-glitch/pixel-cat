// The cat's house (Electron pet only): bottom-right corner of the work area. The cat sleeps inside, sits on the roof,
// eats from the bowl and scratches the post. Sprite px = world unit (house.png is made by tools/make_house.py, 87x94).
// ponytail: feature positions below are hand-measured on that sprite; the cat is always drawn in front of the house (no depth sorting).
import { clamp, rand, chance, sgn } from './util.js';
import { setState, margin } from './behaviors.js';
import { floorMin, goThen, hopTo } from './roam.js';
import { iconBox, hits, findSpot, spotKey } from './houseplace.js';

const MARGIN = 6, DOOR_X = 43, APEX_X = 43, WINDOW = [43, 30], BOWL_X = 59, POST = [74, 70]; // sprite px (x from the left edge, y from the top)

export function loadHouse(g) {
  const img = new Image();
  img.onload = () => { g.houseImg = img; layoutHouse(g); };
  img.src = 'assets/sprites/house.png';
}

const roofPerch = (H) => ({ id: 'house-roof', house: true, cx: H.x0 + APEX_X, t: H.y0 + 3, b: H.by });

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
    && !(c.inHouse || c.perch?.house || ['walk', 'enter', 'chore', 'hop', 'climb'].includes(c.state))) pick = best; // nearer spot freed up
  if (pick !== old) {
    const x0 = pick.x0, by = pick.by;
    g.house = { x0, y0: by - h, by, w, h, door: x0 + DOOR_X, free: pick.free, W: g.W, gy: g.gy, P: g.P };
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
}

// "Under the folders": the house is drawn in our window, above the desktop icons, so it is made see-through where an icon sits.
export function buildHouse(g) {
  const H = g.house, P = g.P;
  if (!H) return;
  const cv = g.houseCv || (g.houseCv = document.createElement('canvas'));
  cv.width = H.w * P; cv.height = H.h * P;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.drawImage(g.houseImg, 0, 0, cv.width, cv.height);
  c.globalCompositeOperation = 'destination-out';
  c.fillStyle = 'rgba(0,0,0,0.6)';
  for (const i of g.icons) { // only when no icon-free spot exists is there anything to ghost
    const { l, t, r, b } = iconBox(i);
    if (r < H.x0 || l > H.x0 + H.w || b < H.y0 || t > H.y0 + H.h) continue;
    c.fillRect((l - H.x0) * P, (t - H.y0) * P, (r - l) * P, (b - t) * P);
  }
}

export function drawHouse(ctx, P, g) {
  if (g.house && g.houseCv) ctx.drawImage(g.houseCv, g.house.x0 * P, Math.round(g.house.by * P) - g.house.h * P);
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

export const houseWindow = (g) => ({ x: g.house.x0 + WINDOW[0], y: g.house.y0 + WINDOW[1] });
export function exitHouse(g, c) { c.inHouse = false; c.x = g.house.door; c.y = g.house.by; } // come out at the door

// ---- actions (brain.js) ----
const ready = (g) => g.desktop && !!g.house;
export const homeOk = (g) => ready(g);
export const roofOk = (g) => ready(g) && g.house.y0 + 3 >= floorMin(g) + 2; // the cat must fit on screen up there

export function goHome(g, c) {
  c.cd.home = rand(120, 240);
  goThen(g, c, g.house.door, g.house.by, () => setState(g, 'enter'));
}

export function goRoof(g, c) {
  const H = g.house;
  c.cd.house = rand(90, 180);
  const p = roofPerch(H);
  goThen(g, c, H.door, H.by, () => hopTo(g, c, p.cx, p.t, { perch: p, then: () => {
    c.perchUntil = g.time + rand(30, 80);
    if (c.stats.energy < 85 && c.cd.sleep <= 0 && chance(0.4)) setState(g, 'sleep');
    else { setState(g, 'sit'); c.dur = rand(5, 9); }
  } }));
}

const chore = (kind, dx) => (g, c) => {
  const H = g.house;
  c.cd.house = rand(90, 180);
  goThen(g, c, clamp(H.x0 + dx, margin(g), g.W - margin(g)), H.by, () => setState(g, 'chore', { kind }));
};
export const goBowl = chore('eat', BOWL_X - 12);
export const goPost = chore('scratch', POST[0] - 12);

// ---- states ----
const ENTER = {}, UPDATE = {};
ENTER.enter = (g, c) => { c.vx = 0; c.vy = -14; c.inHouse = true; c.face = 1; }; // steps into the dark doorway and fades
UPDATE.enter = (g, c) => { if (c.t > 0.55) setState(g, 'sleep'); }; // sleeps inside (hidden); sleep wake-up brings her out

ENTER.chore = (g, c, o) => {
  c.vx = 0; c.face = 1; c.chore = o.kind; c.dur = rand(4, 6); c.munchT = 0;
  if (o.kind === 'scratch') { c.pose = 'play'; c.expect('contact', 0.3); } // paw swipes at the post
};
UPDATE.chore = (g, c, dt) => {
  c.vx = 0;
  if (c.chore === 'eat') {
    if ((c.munchT -= dt) <= 0) { c.munchT = 0.3; g.audio.munch(); c.squash(1.03, 0.94); }
    c.stats.hunger = Math.min(100, c.stats.hunger + 8 * dt);
  } else if (c.took('contact')) {
    g.fx.emit('star', g.house.x0 + POST[0] - 2, g.house.y0 + POST[1], { life: 0.3 });
    g.audio.blip(240 + rand(0, 60), 0.04, 0.05);
    c.stats.mood = Math.min(100, c.stats.mood + 0.8);
    c.expect('contact', c.t + 0.45);
  }
  if (c.t > c.dur) { c.stats.mood = Math.min(100, c.stats.mood + 2); setState(g, chance(0.5) ? 'groom' : 'sit'); }
};

export const HOUSE = { enter: ENTER, update: UPDATE, pose: { enter: 'walk', chore: 'sit' } };
