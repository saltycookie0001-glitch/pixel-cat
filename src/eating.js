// Eating animation (assets/sprites/anim/eat.json, 8 frames): 0 sniff 1 eat 2 chew 3 eathappy 4 lifted 5 lick 6 lap 7 content.
// Plan: sniff, a loop of eat/chew beats (random timing, now and then lifted chew or a lap), lick, content. All without sprites: old behaviour.
import { rand, chance } from './util.js';

const SNIFF = 0.4, LICK = 0.5, CONTENT = 1, BEATS = [1, 2, 1, 3];

// Distance (world units) from the cat's x to its nose, null when the eat sprites are missing. Frames share one canvas centred on the feet.
export function noseOff(g, c) {
  const a = g.sprites.eat?.anim;
  return a && a.frames.length === 8 && a.contactPoint ? (a.contactPoint[0] - a.frames[0].naturalWidth / 2) * c.ku : null;
}

// Call from ENTER (c.dur is set): builds the frame plan and puts the nose over the bowl (bx = bowl x, c.face already points at it).
export function startEat(g, c, bx) {
  const off = noseOff(g, c);
  c.plan = null;
  if (off === null) return;
  const plan = [[0, SNIFF]], end = Math.max(SNIFF + 0.6, c.dur - LICK - CONTENT);
  let t = SNIFF, i = 0;
  while (t < end) {
    let k = BEATS[i++ % BEATS.length], d = rand(0.28, 0.55);
    if (i > 2 && chance(0.12)) { k = 4; d = rand(0.5, 0.8); } // lift the head and chew
    else if (k === 1 && chance(0.12)) k = 6; // lap
    plan.push([k, d]); t += d;
  }
  plan.push([5, LICK], [7, CONTENT + 60]);
  c.plan = plan; c.pose = 'eat'; c.x = bx - c.face * off; // mirrored with the facing
}

// Call from UPDATE: show the plan's frame for c.t.
export function eatPose(g, c) {
  if (!c.plan) return;
  let t = c.t, k = 7;
  for (const [f, d] of c.plan) { if (t < d) { k = f; break; } t -= d; }
  c.animT = (k + 0.5) / g.sprites.eat.anim.fps;
}
