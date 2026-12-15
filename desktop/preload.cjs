// Narrow, validated bridge between the transparent pet window and the main process.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopPet', {
  setInteractive: (v) => ipcRenderer.send('interactive', v === true),
  onCommand: (cb) => ipcRenderer.on('command', (_e, name) => cb(String(name))),
  // null = cursor is away from the strip
  onCursor: (cb) => ipcRenderer.on('cursor', (_e, p) => cb(p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null)),
  // desktop icons: [{ id, bin, x, y, w, h }] in CSS px relative to the window
  onIcons: (cb) => ipcRenderer.on('icons', (_e, list) => cb(Array.isArray(list) ? list.slice(0, 300).filter((i) => i && typeof i.id === 'string' && [i.x, i.y, i.w, i.h].every(Number.isFinite))
    .map((i) => ({ id: i.id, bin: i.bin === true, x: i.x, y: i.y, w: i.w, h: i.h })) : [])),
  // the foreground (or ridden) top-level window the cat may sit on: { id, x, y, w, h } in CSS px relative to the window, or null (Windows only)
  onWindow: (cb) => ipcRenderer.on('win', (_e, w) => cb(w && typeof w.id === 'string' && /^\d{1,20}$/.test(w.id) && [w.x, w.y, w.w, w.h].every(Number.isFinite) ? { id: w.id, x: w.x, y: w.y, w: w.w, h: w.h } : null)),
  ride: (id) => ipcRenderer.send('ride', typeof id === 'string' && /^\d{1,20}$/.test(id) ? id : null), // keep the pet window above this window while the cat sits on it
  onMic: (cb) => ipcRenderer.on('mic', (_e, on) => cb(on === true)), // a call is using the microphone
  // updater state for the update cloud; the renderer may only ask for these two actions
  onUpdate: (cb) => ipcRenderer.on('update', (_e, u) => {
    if (!u || !['disabled', 'idle', 'checking', 'latest', 'available', 'downloading', 'ready', 'error'].includes(u.phase)) return;
    cb({ phase: u.phase, version: /^\d+\.\d+\.\d+$/.test(u.version) ? u.version : '', pct: Number.isInteger(u.pct) ? Math.min(100, Math.max(0, u.pct)) : 0, portable: u.portable === true, err: u.err === true });
  }),
  updateAction: (a) => { if (a === 'download' || a === 'install') ipcRenderer.send('update-action', a); },
  // the life fields are checked again in main.cjs (lifestats.cjs); sandboxed preloads cannot require local files
  sendState: (s) => {
    if (!s || typeof s !== 'object') return;
    const int = (v) => (Number.isInteger(v) ? Math.min(1e6, Math.max(0, v)) : 0), k = s.kinds && typeof s.kinds === 'object' ? s.kinds : {};
    ipcRenderer.send('state', {
      pet: String(s.pet).slice(0, 12), mood: +s.mood, energy: +s.energy, hunger: +s.hunger, sound: s.sound === true, quiet: s.quiet !== false, laser: s.laser === true, hat: s.hat === true,
      tier: ['Shy', 'Friendly', 'Close', 'Bonded'].includes(s.tier) ? s.tier : '', gifts: int(s.gifts), streak: int(s.streak),
      kinds: Object.fromEntries(Object.keys(k).filter((n) => /^[a-z]{1,12}$/.test(n)).slice(0, 16).map((n) => [n, int(k[n])])),
    });
  },
  notify: (msg) => ipcRenderer.send('notify', String(msg)),
});
