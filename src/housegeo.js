// House geometry (pure, no DOM; unit-tested in tools/pure.test.js).
// BASE is hand-measured on the original 87x94 sprite (k = 1). Every house position derives from ONE factor k = sprite width / BASE.w
// (tools/make_house.py writes k and the measured door and window boxes to assets/sprites/house.json): resize the art and nothing else changes.
export const BASE = { w: 87, wall: [10, 76], eaveY: 44, eaveX: [14, 72], door: 43, apex: 43, roofTop: 3, window: [43, 30], bowl: 59, post: [74, 70], doorBox: [26, 51, 60, 80], windowBox: [35, 22, 52, 39], floor: 78 };

const mul = (v, k) => (Array.isArray(v) ? v.map((x) => mul(x, k)) : v * k);
export const scaleGeo = (base, k) => Object.fromEntries(Object.entries(base).map(([n, v]) => [n, mul(v, k)]));

// w = sprite width; man = house.json or null (its measured boxes replace the scaled estimates). Units: sprite px (= world units).
export function houseGeo(w, man) {
  const k = man?.k > 0 ? man.k : w / BASE.w, G = scaleGeo(BASE, k);
  G.k = k;
  const d = man?.door, v = man?.window;
  if (d?.length === 4) { G.doorBox = d; G.door = Math.round((d[0] + d[2]) / 2); G.floor = man.floor ?? d[3] - 3; }
  if (v?.length === 4) { G.windowBox = v; G.window = [(v[0] + v[2]) / 2, v[1] + (v[2] - v[0]) / 2]; } // round window: diameter = box width
  return G;
}
