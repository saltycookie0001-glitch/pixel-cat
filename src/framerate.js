// Frame-rate policy (pure). Desktop pet: draw at ~30 fps while something moves, ~15 fps when nothing does.
export const DRAW_MS = { moving: 32, still: 66 };

// True when nothing fast moves on screen: no cat motion, ball motion, drag or laser, and no particles except the slow sleeping z's
// (they rise 7 units/s: 15 fps shows them the same).
const zOnly = (p) => p.k === 'z';
export const isStill = (c, fx, ball, laser, busy = false) => // busy: something else moves on screen (the dragon's flames)
  !busy && Math.abs(c.vx) + Math.abs(c.vy) < 1 && c.z === 0 && c.state !== 'bamboo' && c.state !== 'carry' && c.state !== 'fly' && c.state !== 'fire' && !c.cl && !c.bobY && // climbs and drags move through bobY / animT / the pointer, not vx
  fx.list.every(zOnly) && ball.speed < 1 && !ball.drag && !laser.on;

