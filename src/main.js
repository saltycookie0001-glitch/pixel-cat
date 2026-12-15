// Pixel Cat: wiring, fixed-timestep loop, rendering.
import { load, save } from './storage.js';
import { makeSprites, loadSprites } from './sprites.js';
import { Scene, DesktopScene } from './scene.js';
import { setupDesktop } from './desktop.js';
import { Cat } from './cat.js';
import { Particles } from './particles.js';
import { Sound } from './audio.js';
import { initCloud, updateCloud, drawCloud, cloudHit, cloudClick } from './cloud.js';
import { makeBall, stepBall } from './physics.js';
import { drawBall, drawBowl, drawLaser, drawJunk } from './props.js';
import { updateCat, driftStats, isActive, setState, addStates } from './behaviors.js';
import { ROAM, setIcons, climb, rummage } from './roam.js';
import { HOUSE, loadHouse, layoutHouse, drawHouse, drawHouseFront, nudgeBall, goHome, goRoof, goBowl, goPost, fillBowl } from './house.js';
import { HOME, houseHit, houseClick } from './home.js';
import { WALK } from './walk.js';
import { CARRY, carryStart, carryEnd } from './carry.js';
import { surfacesOf, curSurf } from './legs.js';
import { onCatClick } from './reactions.js';
import { bindInput } from './input.js';
import { createUI } from './ui.js';
import { Blinker } from './blink.js';
import { loadAnims } from './anim.js';
import { loadRig } from './rig.js';
import { clamp, rand } from './util.js';
import { newTraits } from './brain.js';
import { catchUp, tickAppetite } from './rhythm.js';
import { PET, labelPet, setBeforeReload } from './pets.js';
import { rideStep, goRide, rideOk } from './ride.js';
import { loadStalk, layoutStalk, drawStalk } from './stalk.js';
import { STALKCLIMB, goStalk } from './stalkclimb.js';
import { DRAW_MS, isStill } from './framerate.js';
import { FLYSTATE, goFly } from './fly.js';
import { FIRESTATE, goFire, initFire, stepFire, drawFire, flamesOn } from './dragonfire.js';
import { loadFlyArt } from './flyrig.js';
import { loadHat, toggleHat, wearing } from './hat.js';
import { initLife, lifeStep, flushLife, lifeHooks, SWITCH } from './lifeloop.js';
import { GIFTSTATE, drawGifts, giftHit, giftClick, giftBusy } from './gift.js';
import { SULKSTATE } from './greet.js';
import { moodBias } from './life.js';

const STEP = 1 / 60;
const canvas = document.getElementById('stage');
labelPet(document);
const desktop = !!window.desktopPet; // Electron preload flag: taskbar pet mode
document.documentElement.classList.toggle('desktop', desktop);
const ctx = canvas.getContext('2d', { alpha: desktop });
const saved = load(PET.id);
const stats = { mood: saved.mood, energy: saved.energy, hunger: saved.hunger, appetite: saved.appetite };
let soundPref = saved.sound;
const traits = saved.traits || newTraits(); // personality is rolled once and persisted

// Catch up on time away (capped, at a gentle rate).
if (saved.t) { driftStats(stats, false, false, Math.min((Date.now() - saved.t) / 1000, 3600) * 0.25); stats.appetite = catchUp(stats.appetite, saved.t); }

const sound = new Sound();
sound.quiet = saved.quiet;
const sprites = makeSprites();
addStates(WALK); addStates(ROAM); addStates(HOUSE); addStates(HOME); addStates(CARRY); addStates(STALKCLIMB); addStates(FLYSTATE); addStates(FIRESTATE); addStates(GIFTSTATE); addStates(SULKSTATE); // walk (surfaces), desktop-only states: hop, rummage, enter, chore, carry
const g = {
  W: 0, H: 0, P: 4, gy: 0, time: 0, sprites, audio: sound, fx: new Particles(), scene: desktop ? new DesktopScene() : new Scene(), desktop, groundOff: desktop ? 0 : 3, exactH: 0, icons: [], iconRaw: null, junk: null,
  cat: new Cat(stats, 100), ball: makeBall(60, 20), laser: { on: false, vis: false, x: 0, y: 0, hit: 0 },
  traits, lastTouch: 0, pointerT: -1e9, hourOverride: new URLSearchParams(location.search).has('hour') ? Number(new URLSearchParams(location.search).get('hour')) : undefined, debug: location.search.includes('debug'), bowl: null, pointer: null, overCat: false, stroke: 0, petting: false,
};
g.ball.onBounce = (v) => sound.thud(v);
const blinker = g.blinker = new Blinker();
g.cat.sprites = sprites;
if (location.search.includes('debug')) window.__pixelCat = { g, fill, goRide, rideOk, setState, stats, climb, rummage, step, goHome, goRoof, goBowl, goPost, surfacesOf, curSurf, carryStart, carryEnd, render, goStalk: (rise) => goStalk(g, g.cat, rise), goFly: (plan) => goFly(g, g.cat, plan), goFire: () => goFire(g, g.cat), ...lifeHooks(g) }; // test hook

const ui = createUI({
  feed() { sound.tick(); feed(); },
  laser() { toggleLaser(); },
  yarn() { resetYarn(); },
  sound() { gesture(); setSound(!sound.on); },
});

function setSound(on) { soundPref = on; sound.setEnabled(on); ui.setSound(on); persist(); }
function gesture() { g.lastTouch = g.time; sound.unlock(); if (soundPref === null) setSound(true); } // first gesture enables sound unless user chose
let dismissed = saved.dismissed;
function persist() { save(PET.id, stats, soundPref, traits, sound.quiet, dismissed); }
setBeforeReload(() => { persist(); flushLife(g); try { sessionStorage.setItem(SWITCH, '1'); } catch { /* ignore */ } }); // the reload is a pet switch: no greeting after it // a pet switch reloads the page: save first (the 4 s timer may be far from due)

function toast(m, important) { ui.toast(m); if (desktop && important) window.desktopPet.notify(m); }
function feed() {
  const c = g.cat;
  if (g.bowl) return toast('Bowl is already out', true);
  if (stats.hunger >= 95) return toast(`The ${PET.name} is full`, true);
  let x = rand(30, g.W - 30);
  for (let i = 0; i < 8 && Math.abs(x - c.x) < 50; i++) x = rand(30, g.W - 30);
  g.bowl = { x, food: 1 };
  toast('Dinner time');
}
// Tray "Fill the bowl": with the house, a full meal at its bowl; without it, the loose bowl (same as Feed).
function fill() {
  const c = g.cat;
  if (!g.house || g.bowl) return feed();
  if (stats.hunger >= 95 && stats.appetite < 20) return toast(`The ${PET.name} is full`, true);
  toast('Dinner time'); fillBowl(g, c);
}
function toggleLaser() {
  g.laser.on = !g.laser.on;
  g.laser.vis = g.laser.on && !!g.pointer;
  if (g.pointer) { g.laser.x = g.pointer.x; g.laser.y = g.pointer.y; }
  g.cat.cd.laser = 0;
  ui.setLaser(g.laser.on);
  toast(g.laser.on ? 'Laser on: move the pointer' : 'Laser off');
}
function resetYarn() {
  Object.assign(g.ball, { x: rand(30, g.W - 30), y: 20, vx: 0, vy: 0, drag: false });
  g.cat.cd.ball = 0;
}

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === 'l') toggleLaser(); else if (k === 'f') { gesture(); sound.tick(); feed(); }
  else if (k === 'y') resetYarn(); else if (k === 'm') { gesture(); setSound(!sound.on); }
  else gesture();
});

// ---- layout: integer pixel unit P (device px per world unit), DPR aware ----
function layout() {
  const dpr = window.devicePixelRatio || 1, oldGy = g.gy;
  const cw = Math.max(1, Math.floor(window.innerWidth * dpr)), ch = Math.max(1, Math.floor(window.innerHeight * dpr));
  canvas.width = cw; canvas.height = ch;
  const P = desktop ? Math.max(2, Math.round(2 * dpr)) : Math.max(2, Math.round(cw / 320)), oldW = g.W || 0;
  const W = Math.floor(cw / P), H = Math.floor(ch / P);
  Object.assign(g, { P, W, H });
  g.exactH = ch / P;
  g.scene.build(W, H, P, g.exactH);
  g.gy = g.scene.gy;
  // ponytail: sprites scale uniformly by one factor (nearest-neighbour); source art is larger than the room's pixel unit.
  // Desktop pet: the cat is 32 units (= 64 CSS px at 100% scale) tall, half of v1.1.
  const k = ((desktop ? 32 : clamp(W * 0.2, 40, 60)) * P) / sprites.sit.h;
  g.cat.sc = k >= 1.5 ? Math.round(k) : k;
  g.cat.ku = g.cat.sc / P;
  g.cssU = dpr / P; // world units per CSS px
  if (oldW) {
    const r = W / oldW;
    g.cat.x *= r; g.ball.x *= r; if (g.bowl) g.bowl.x *= r;
    if (desktop && oldGy) g.cat.y = clamp(g.cat.y * (g.gy / oldGy), 0, g.gy); // resolution change: keep the cat at the same relative spot
  } else { g.cat.x = W * 0.4; g.cat.y = g.gy; }
  if (!desktop) g.cat.y = g.gy;
  if (desktop && g.iconRaw) setIcons(g, g.iconRaw); // cssU may have changed
  if (desktop) { layoutHouse(g); layoutStalk(g); }
  g.ball.x = clamp(g.ball.x, g.ball.r, W - g.ball.r);
  g.cat.x = clamp(g.cat.x, 20, W - 20);
  ctx.imageSmoothingEnabled = false;
}
window.addEventListener('resize', layout);
layout();
resetYarn();
g.ball.x = g.W * 0.75;

initLife(g, saved.t); // affection, gifts and greetings (own storage key)
if (desktop) loadHouse(g);
if (desktop && PET.stalk) loadStalk(g); // the panda's bamboo stalk
initFire(g); // the dragon's flames (flame.js)
if (desktop) initCloud(g, { dismissed, act: (a) => window.desktopPet.updateAction(a), onDismiss: (v) => { dismissed = v; persist(); } });
bindInput(canvas, g, { carryStart: (p) => carryStart(g, p), carryEnd: () => carryEnd(g), gesture, catClick: () => onCatClick(g), houseHit: (p) => houseHit(g, p), giftHit: (p) => giftHit(g, p), giftClick: () => giftClick(g), houseClick: () => houseClick(g), cloudHit: (p) => cloudHit(g, p), cloudClick: (w) => cloudClick(g, w) });
if (desktop) {
  setupDesktop(g, { stats, sound, commands: { fill() { gesture(); fill(); }, quiet() { sound.setQuiet(!sound.quiet); persist(); }, feed() { gesture(); feed(); }, laser: toggleLaser, yarn: resetYarn, hat: toggleHat, sound() { gesture(); setSound(!sound.on); } } });
}

// ---- update ----
let uiT = 0, saveT = 0, phaseT = 0;
function step(dt) {
  g.time += dt;
  g.stroke *= Math.exp(-4 * dt);
  g.petting = g.overCat && g.stroke > 6 && !g.ball.drag && g.cat.state !== 'carry';
  if (g.petting) g.lastTouch = g.time;
  if (desktop) rideStep(g, dt);
  lifeStep(g, dt);
  updateCat(g, dt);
  if (desktop) updateCloud(g, dt);
  blinker.update(g, dt);
  if (desktop) nudgeBall(g);
  stepBall(g.ball, dt, { W: g.W, ground: g.gy + g.groundOff });
  g.fx.update(dt); stepFire(g, dt);
  if (g.junk && (g.junk.age += dt) > 25) g.junk = null;
  g.laser.hit = Math.max(0, g.laser.hit - dt);
  sound.setPurr(g.cat.purring);
  driftStats(stats, isActive(g.cat), g.cat.state === 'sleep', dt, moodBias(g.aff ?? 50)); tickAppetite(stats, dt); // ponytail: sim time only; a suspended laptop adds nothing until the next start (catchUp)
  if (g.bowl && g.cat.state !== 'eat' && g.cat.state !== 'walk') { g.bowl.age = (g.bowl.age || 0) + dt; if (g.bowl.age > 15) { g.bowl = null; } }
  if ((uiT += dt) > 0.12) { uiT = 0; ui.update(stats); }
  if ((saveT += dt) > 4) { saveT = 0; persist(); }
  if ((phaseT += dt) > 30) { phaseT = 0; const p = g.scene.phase; g.scene.build(g.W, g.H, g.P, g.exactH); if (p !== g.scene.phase) { g.gy = g.scene.gy; if (!desktop) g.cat.y = g.gy; } }
}

// ---- render ----
// ponytail: renders the latest state without interpolating between fixed steps; add alpha-lerp if 60Hz stepping looks choppy on 144Hz displays.
function render(t) {
  const P = g.P;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  g.scene.draw(ctx);
  g.scene.drawMotes(ctx, t);
  drawStalk(ctx, P, g); // panda only: behind everything else
  if (!g.boost) { // while the pet window sits above a ridden window only the cat is drawn (the house and toys belong on the desktop layer)
    drawHouse(ctx, P, g);
    drawCloud(ctx, P, g);
    if (g.bowl) drawBowl(ctx, P, g.bowl.x, g.gy + (desktop ? 0 : 6), g.bowl.food);
    if (g.junk) drawJunk(ctx, P, g.junk);
    drawGifts(ctx, P, g, t);
  }
  g.cat.draw(ctx, P, sprites, g.cat.y, t);
  drawFire(ctx, g); // flames and fireballs: drawn only, never a hit target
  if (!g.boost) drawHouseFront(ctx, P, g);
  if (!g.boost) drawBall(ctx, P, g.ball, g.gy + g.groundOff);
  if (!(g.laser.hit > 0 && Math.floor(t * 20) % 2)) drawLaser(ctx, P, g.laser, t);
  g.fx.draw(ctx, P);
  g.scene.tint(ctx, canvas.width, canvas.height);
}

// Debug only (?debug&speed=N): run the simulation N times faster to watch long-term behaviour.
const SPEED = g.debug ? Number(new URLSearchParams(location.search).get('speed')) || 1 : 1;
let last = performance.now(), acc = 0, lastDraw = 0;
function frame(now) {
  requestAnimationFrame(frame); // first: an exception below must never stop the loop
  acc += Math.min(0.25, (now - last) / 1000) * SPEED; last = now;
  try {
    let n = 0;
    while (acc >= STEP && n < 6 * SPEED) { step(STEP); acc -= STEP; n++; }
    if (n === 6 * SPEED) acc = 0;
    // Desktop pet idles on the taskbar all day: cap drawing at ~30 fps to save CPU (simulation still steps at 60 Hz).
    // ponytail: ~30 fps while something moves, ~15 fps when the cat sits/sleeps (the full-screen transparent window is costly to repaint); upgrade: draw only dirty rects.
    const idle = isStill(g.cat, g.fx, g.ball, g.laser, flamesOn(g) || giftBusy(g)); // after stepping: the state may have changed
    if (!desktop || now - lastDraw >= (idle ? DRAW_MS.still : DRAW_MS.moving)) { render(now / 1000); lastDraw = now; }
  } catch (e) { if (!frame.failed) { frame.failed = true; console.error('[pixelcat] frame error (logged once)', e); } }
}

ui.update(stats);
ui.setSound(false);
if (soundPref === true) { sound.on = true; ui.setSound(true); } // in browsers the audio context itself waits for a gesture
if (desktop && soundPref === true) sound.unlock(); // Electron runs with autoplay allowed
setState(g, 'sit');
requestAnimationFrame(frame);
canvas.classList.add('ready');

document.addEventListener('visibilitychange', () => { sound.setHidden(document.hidden); if (document.hidden) { persist(); flushLife(g); } });
window.addEventListener('pagehide', () => { persist(); flushLife(g); });

// Load sprites; retry a few times so art that lands late is picked up without a manual reload.
let tries = 0;
(async function loadArt() {
  const ok = await loadSprites(sprites, tries > 0);
  const frags = await loadAnims(sprites, tries > 0 ? '?v=' + Date.now() : ''); // optional multi-frame animations, picked up as they appear
  await loadRig(sprites, tries > 0 ? '?v=' + Date.now() : ''); // cut-out walk parts (optional)
  if (PET.fly) await loadFlyArt(sprites, tries > 0 ? '?v=' + Date.now() : ''); // the dragon's wings (flyrig.js)
  await loadHat(sprites, tries > 0 ? '?v=' + Date.now() : ''); // Santa hat art and head anchors (hat.js)
  layout();
  if ((!ok || frags < 3 || !sprites.hat || sprites.hat.miss) && ++tries < 120) setTimeout(loadArt, ok ? 30000 : 5000);
})();
