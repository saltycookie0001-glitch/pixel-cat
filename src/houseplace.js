// House placement (pure, no DOM): the free spot nearest the bottom-right corner that overlaps no desktop icon.
// Order: bottom row first, scanning leftwards; then rows further up. All units are world units.
const STEP_X = 2, STEP_Y = 4;

// An icon's footprint: glyph box widened to the label area (also used to ghost the house when it cannot avoid an icon).
export function iconBox(i) {
  const w = i.r - i.l;
  return { l: i.l - 0.3 * w, t: i.t - 0.1 * w, r: i.r + 0.3 * w, b: i.b + 0.9 * w };
}
export const hits = (boxes, x0, y0, w, h) => boxes.some((b) => !(b.r <= x0 || b.l >= x0 + w || b.b <= y0 || b.t >= y0 + h));
// Smaller key = nearer the corner in scan order.
export const spotKey = (W, x0, by, gy) => (gy - by) * 100000 + (W - x0);

// Returns { x0, by, free }. free=false: no icon-free spot exists, so the corner is returned (the caller ghosts the house).
export function findSpot(icons, W, gy, w, h, margin) {
  const boxes = icons.map(iconBox), xmax = W - margin - w;
  for (let up = 0; gy - up - h >= 0; up += STEP_Y) {
    const by = gy - up, near = boxes.filter((b) => b.b > by - h && b.t < by); // only icons in this row band
    for (let x0 = xmax; x0 >= margin; x0 -= STEP_X) if (!hits(near, x0, by - h, w, h)) return { x0, by, free: true };
  }
  return { x0: xmax, by: gy, free: false };
}

// Is a floor item's box (half width w, height up, bottom at gy) clear of every icon (with its label area) and the house?
export function itemClear(icons, house, x, gy, w, up) {
  const obs = icons.map(iconBox);
  if (house) obs.push({ l: house.x0, r: house.x0 + house.w, t: house.y0, b: house.by });
  return !hits(obs, x - w, gy - up, 2 * w, up + 1);
}
