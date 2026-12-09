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
  sendState: (s) => ipcRenderer.send('state', s),
  notify: (msg) => ipcRenderer.send('notify', String(msg)),
});
