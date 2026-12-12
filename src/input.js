// Pointer Events input (mouse + touch): ball drag, cat petting (stroke) and clicks, laser dot.
import { grab, dragTo, release } from './physics.js';

export function bindInput(canvas, g, api) {
  let down = null, last = null;

  const toWorld = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * (canvas.width / r.width)) / g.P, y: ((e.clientY - r.top) * (canvas.height / r.height)) / g.P };
  };
  const hitCat = (p) => {
    if (g.desktop) return g.cat.hitPixel(g.sprites, g.P, g.cat.y, p.x, p.y);
    const b = g.cat.box(g.sprites, g.gy), padX = (b.r - b.l) * 0.12;
    return p.x > b.l + padX && p.x < b.r - padX && p.y > b.t + 2 && p.y < b.b;
  };
  const hitBall = (p, touch) => Math.hypot(p.x - g.ball.x, p.y - g.ball.y) <= g.ball.r + (touch ? 10 : 7);
  const moveLaser = (p) => { if (g.laser.on) { g.laser.x = p.x; g.laser.y = p.y; g.laser.vis = true; } };

  canvas.addEventListener('pointerdown', (e) => {
    api.gesture();
    const p = toWorld(e); g.pointer = p; g.pointerT = g.time; last = p; moveLaser(p);
    const ch = api.cloudHit?.(p);
    if (ch) down = { id: e.pointerId, kind: 'cloud', which: ch };
    else if (hitBall(p, e.pointerType === 'touch')) { down = { id: e.pointerId, kind: 'ball' }; grab(g.ball, p.x, p.y, performance.now() / 1000); canvas.style.cursor = 'grabbing'; }
    else if (hitCat(p)) down = { id: e.pointerId, kind: 'cat', cx: e.clientX, cy: e.clientY, t: performance.now(), moved: 0 };
    else if (api.giftHit?.(p)) down = { id: e.pointerId, kind: 'gift' }; // a gift on the floor: click to accept
    else if (api.houseHit?.(p)) down = { id: e.pointerId, kind: 'house' }; // the cat is inside: knock on the house
    if (down) canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = toWorld(e), d = last ? Math.hypot(p.x - last.x, p.y - last.y) : 0;
    last = p; g.pointer = p; g.pointerT = g.time; moveLaser(p);
    if (down?.kind === 'ball') { dragTo(g.ball, p.x, p.y, performance.now() / 1000); return; }
    if (down?.kind === 'cat') {
      down.moved = Math.max(down.moved, Math.hypot(e.clientX - down.cx, e.clientY - down.cy));
      if (g.desktop && !down.carry && down.moved >= 10) { down.carry = true; api.carryStart(p); } // dragged: pick her up
    }
    g.overCat = hitCat(p);
    if (g.overCat && (e.pointerType !== 'touch' || down)) g.stroke += d;
    canvas.style.cursor = hitBall(p, false) ? 'grab' : g.overCat ? 'pointer' : g.laser.on ? 'crosshair' : 'default';
  });

  const up = (e, cancel) => {
    if (!down || down.id !== e.pointerId) return;
    if (down.kind === 'ball') { release(g.ball, performance.now() / 1000); g.cat.cd.ball = 0; canvas.style.cursor = 'grab'; }
    else if (down.kind === 'cloud') { if (!cancel && api.cloudHit(last)) api.cloudClick(down.which); }
    else if (down.kind === 'gift') { if (!cancel && api.giftHit(last)) api.giftClick(); }
    else if (down.kind === 'house') { if (!cancel && api.houseHit(last)) api.houseClick(); }
    else if (down.carry) api.carryEnd(); // let go (also on cancel): she falls
    else if (!cancel && down.moved < 10 && performance.now() - down.t < 500) api.catClick();
    down = null;
  };
  canvas.addEventListener('pointerup', (e) => up(e, false));
  canvas.addEventListener('pointercancel', (e) => up(e, true));
  const abort = () => { if (down) up({ pointerId: down.id }, true); }; // lost capture / focus loss must not leave ball.drag stuck
  canvas.addEventListener('lostpointercapture', abort);
  window.addEventListener('blur', abort);
  canvas.addEventListener('pointerleave', () => { g.overCat = false; });
}
