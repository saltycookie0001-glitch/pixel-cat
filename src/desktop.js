// Desktop-pet glue (Electron preload bridge): tray commands, cursor polling, click-through toggling, desktop icons.
import { setIcons } from './roam.js';
import { cloudHit, setUpdate } from './cloud.js';
import { setWindow } from './ride.js';
import { houseHit } from './home.js';
import { PET, setPet } from './pets.js';
import { giftHit } from './gift.js';
import { lifeStat } from './lifeloop.js';
import { wearing } from './hat.js';

export function setupDesktop(g, api) {
  const dp = window.desktopPet;
  let interactive = false, down = false, cur = null;
  const set = (v) => {
    if (v === interactive) return;
    interactive = v; dp.setInteractive(v);
    if (!v) g.overCat = false;
  };
  const hit = (p) => g.cat.hitPixel(g.sprites, g.P, g.cat.y, p.x, p.y) ||
    (!g.boost && (Math.hypot(p.x - g.ball.x, p.y - g.ball.y) <= g.ball.r + 7 ||
    !!cloudHit(g, p) || houseHit(g, p) || giftHit(g, p) || !!(g.bowl && Math.abs(p.x - g.bowl.x) <= 9 && p.y >= g.gy - 11 && p.y <= g.gy + 2))); // props are hidden while the cat rides a window
  const evaluate = () => {
    if (!cur) { if (!down && !g.ball.drag) set(false); return; }
    const inWin = cur.y >= 0 && cur.y <= g.H / g.cssU && cur.x >= 0;
    if (!down && !g.ball.drag) set(inWin && hit({ x: cur.x * g.cssU, y: cur.y * g.cssU }));
  };

  dp.onCursor((c) => {
    if (!c) { cur = null; if (!down && !g.ball.drag) set(false); return; }
    const { x, y } = c;
    cur = { x, y };
    const p = { x: x * g.cssU, y: y * g.cssU };
    g.pointer = p; g.pointerT = g.time;
    if (g.laser.on) { g.laser.x = p.x; g.laser.y = p.y; g.laser.vis = true; }
    evaluate();
  });
  window.addEventListener('pointerdown', () => { down = true; }, true);
  const up = () => { down = false; evaluate(); };
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', up, true);
  window.addEventListener('lostpointercapture', up, true); // pointerup can be missed (released outside, focus loss): never stay stuck interactive
  window.addEventListener('blur', up);
  window.addEventListener('pointermove', (e) => { if (down && e.buttons === 0) up(); }, true);

  dp.onIcons((list) => setIcons(g, list));
  dp.onWindow?.((w) => setWindow(g, w));
  dp.onUpdate((u) => setUpdate(g, u));
  dp.onMic((on) => api.sound.setCall(on));
  dp.onCommand((name) => { if (name.startsWith('pet:')) return setPet(name.slice(4)); if (Object.hasOwn(api.commands, name)) api.commands[name](); });
  setInterval(() => dp.sendState({ ...api.stats, pet: PET.id, sound: api.sound.on, quiet: api.sound.quiet, laser: g.laser.on, hat: wearing() && !!g.sprites.hat, ...lifeStat(g) }), 1500);
  // Re-check hit state while the cat moves under a still cursor.
  setInterval(evaluate, 100);
}
