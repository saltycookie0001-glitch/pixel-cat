// The panda's bamboo stalk at the left screen edge (Electron pet only, pets.js flag `stalk`): art loading, layout, drawing and pure geometry
// (unit-tested in tools/pure.test.js). Art: tools/make_stalk.py -> assets/sprites/panda/stalk_{tile,top,base,sprig0}.png + stalk.json.
// 1 art px = 1 world unit (same scale as the grove, house.json k). Drawn behind the pet, never hit-tested: the window stays click-through there
// (input.js only hits the pet, the ball and a house with the pet inside). Behaviour: stalkclimb.js.
// ponytail: primary work area only, no stalk on other monitors; the stalk is a fixed picture (no wind, no lean); upgrade: per-monitor stalks.
import { PET } from './pets.js';

export const STALK = { x0: 0, grip: 1, margin: 8, minRise: 26 }; // x0: world x of the art's left column (the whole stalk is 14 units = 28 screen px wide at 100% scale; trunk outline at x = 0..7)
const FILES = ['tile', 'top', 'base', 'sprig0'];

// Where the pet's centre hangs so that its paw edge touches the trunk (wallR: world x of the trunk's right edge; hw: half the climb sprite width).
export const hangX = (wallR, hw, grip = STALK.grip) => wallR - grip + hw;
// How far the pet may climb: its head must stay on screen. u in 0..1 picks inside the range. Null when the screen is too low for the climb sprite.
export function stalkRise(gy, headH, u, lo = STALK.minRise) {
  const hi = gy - headH - STALK.margin;
  return hi < lo ? null : lo + Math.min(1, Math.max(0, u)) * (hi - lo);
}
// Layout from the bottom up, in whole world units above the floor line gy: the base, then tiles until the screen top, a sprig on every Nth tile (right side only: the left has no room).
// m = stalk.json. Returns { base: up (top edge of the base), tiles: [up of each tile's top edge], sprigs: [{ up (top edge) }] }
export function stalkPlan(gy, m) {
  const tiles = [], sprigs = [];
  for (let k = 0, up = m.baseH + m.tile; up - m.tile < gy; k++, up += m.tile) {
    tiles.push(up);
    const node = up - m.node; // the node ring row of this tile
    if (k % m.sprigEvery === m.sprigEvery - 1 && gy - node > m.topH) sprigs.push({ up: node + m.sprigAt });
  }
  return { base: m.baseH, tiles, sprigs };
}
export const wallX = (m) => STALK.x0 + m.wall;

const pic = (n) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = PET.base + 'stalk_' + n + '.png'; });
export function loadStalk(g) { // optional art: without it there is no stalk and the pet never climbs one
  Promise.all([fetch(PET.base + 'stalk.json').then((r) => (r.ok ? r.json() : null)).catch(() => null), ...FILES.map(pic)]).then(([m, ...im]) => {
    if (!m || !(m.w > 0) || !(m.tile > 0) || im.some((i) => !i)) return;
    g.stalkArt = { m, im: Object.fromEntries(FILES.map((n, i) => [n, im[i]])) }; layoutStalk(g);
  });
}

// Rebuild the cached stalk layer (call after every layout).
export function layoutStalk(g) {
  const A = g.stalkArt;
  if (!A || !g.gy) return;
  const { m, im } = A, P = g.P, h = Math.round(g.gy * P), cv = g.stalkCv || (g.stalkCv = document.createElement('canvas'));
  cv.width = m.w * P; cv.height = h;
  const c = cv.getContext('2d'), put = (img, up) => c.drawImage(img, 0, h - up * P, img.naturalWidth * P, img.naturalHeight * P);
  c.imageSmoothingEnabled = false;
  const plan = stalkPlan(g.gy, m);
  for (const up of plan.tiles) put(im.tile, up);
  for (const s of plan.sprigs) put(im.sprig0, s.up);
  put(im.top, g.gy); // crown at the top of the screen
  put(im.base, plan.base);
  g.stalkWallR = wallX(m);
}

export function drawStalk(ctx, P, g) {
  if (g.stalkCv && !g.boost) ctx.drawImage(g.stalkCv, Math.round(STALK.x0 * P), 0);
}
