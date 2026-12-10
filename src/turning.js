// Turn-around frames (assets/sprites/anim/turn.json: 4 frames, facing right -> facing left; a left-facing cat draws them mirrored).
// One helper for every place where the cat changes facing while it stands or sits (walking, looking at the ball, hop and climb set-up).
const PAUSE = 0.15; // without turn sprites: stop, pause, flip
export const FAST = 100; // at this speed (zoomies, chases) the cat flips at once

// Call every frame while the cat wants to face dir (-1 | 1; 0 = no wish). Returns false when it already faces dir (or flipped at once),
// 'wait' while it is still braking or pausing, 'turn' while the turn frames play: the caller then holds still and shows pose 'turn'.
export function turnTo(g, c, dt, dir, speed = 0) {
  if (!dir || dir === c.face) { c.turnWait = 0; return false; }
  if (Math.max(speed, c.spd()) >= FAST) { c.face = dir; return false; }
  const ta = g.sprites.turn?.anim;
  if (c.spd() >= 20) return 'wait'; // still braking: the turn starts once it stands
  c.turnWait += dt;
  if (c.turnWait >= (ta ? ta.frames.length / ta.fps : PAUSE)) { c.face = dir; c.turnWait = 0; return false; }
  return ta ? 'turn' : 'wait';
}
