// The current pet's life record and its saving (life.js has the rules, storage.js the key). Events save at once; the rest is flushed every 60 s when dirty.
import { saveLife } from './storage.js';
import { PET } from './pets.js';
import { defaultPet } from './life.js';

export const rec = (g) => (g.life.pets[PET.id] ??= defaultPet());
export function touch(g, now = false) { g.lifeDirty = true; if (now) flushLife(g); }
export function flushLife(g) {
  if (!g.life || !g.lifeDirty) return;
  g.lifeDirty = false;
  try { if (!saveLife(g.life) && !g.lifeRO) g.lifeDirty = true; } catch { /* storage full or blocked: ignore */ }
}
