// Pet registry: which art and sounds the app loads. The choice lives in localStorage ('pixel-pet-choice', default 'cat') and is read once at load;
// changing it reloads the page. Stats are saved per pet id in storage.js (key 'pixel-pet-v2').
export const CHOICE_KEY = 'pixel-pet-choice';
const KINDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
const clips = (pre, hungry) => ({ ...Object.fromEntries(KINDS.map((k) => [k, pre + k])), hungry }); // clip key -> file name (.wav) in the sounds folder

export const PETS = {
  cat: { id: 'cat', title: 'Cat', name: 'cat', enabled: true, base: 'assets/sprites/', sounds: { dir: 'assets/sounds/', clips: clips('meow_', 'hungry') } },
  panda: { id: 'panda', title: 'Panda', name: 'panda', enabled: true, stalk: true, base: 'assets/sprites/panda/', sounds: { dir: 'assets/sounds/panda/', clips: clips('panda_', 'panda_hungry') } },
  dragon: { id: 'dragon', title: 'Dragon', name: 'dragon', enabled: true, fly: true, fire: true, base: 'assets/sprites/dragon/', sounds: { dir: 'assets/sounds/dragon/', clips: clips('dragon_', 'dragon_hungry') } }, // no stalk (climbs the house wall only)
};

// The pet for a saved value: unknown or disabled ids give the cat.
export const pickPet = (raw) => (typeof raw === 'string' && Object.hasOwn(PETS, raw) && PETS[raw].enabled ? PETS[raw] : PETS.cat);

function saved() { try { return localStorage.getItem(CHOICE_KEY); } catch { return null; } }
// A saved pet whose art fails to load (sit.png or manifest.json) falls back to the cat, and the saved choice is cleared.
async function artOk(p) {
  try { return (await Promise.all(['sit.png', 'manifest.json'].map((f) => fetch(p.base + f, { cache: 'no-store' })))).every((r) => r.ok); } catch { return false; }
}
let pick = pickPet(saved());
if (pick.id !== 'cat' && !(await artOk(pick))) { pick = PETS.cat; try { localStorage.removeItem(CHOICE_KEY); } catch { /* ignore */ } }
export const PET = pick;

// Which clip keys a meow kind may play (have = the keys that decoded). Same kinds as the cat's: click = any, short/soft = f g c, hungry.
export function meowPool(kind, have) {
  const pool = kind === 'rawr' ? ['e'] : kind === 'hungry' ? ['hungry'] : kind === 'short' || kind === 'soft' ? ['f', 'g', 'c'] : KINDS;
  return pool.filter((k) => have.includes(k));
}
export const clipUrl = (pet, key) => (pet.sounds.clips[key] ? pet.sounds.dir + pet.sounds.clips[key] + '.wav' : null);

// main.js registers its save function here, so a pet switch saves the current pet before the page reloads.
let beforeReload = null;
export const setBeforeReload = (fn) => { beforeReload = fn; };

// Save a new choice and reload to load its art (the page reads the choice once). Ignores unknown or disabled ids.
export function setPet(id) {
  if (pickPet(id).id !== id || id === PET.id) return;
  try { beforeReload?.(); } catch { /* a failed save must not block the switch */ }
  try { localStorage.setItem(CHOICE_KEY, id); } catch { return; }
  location.reload();
}

// Words for the current pet in the page text (the cat's own text in index.html stays as written).
export function labelPet(doc) {
  if (PET.id === 'cat') return;
  const set = (id, t) => doc.getElementById(id)?.setAttribute('aria-label', t);
  set('hud', PET.title + ' stats');
  set('btn-feed', 'Feed the ' + PET.name + ' (F)');
  set('stage', 'A pixel ' + PET.name + ' living in a cozy room. Pet it, feed it, play with yarn or a laser pointer.');
}
