// Narrow, validated bridge between the transparent pet window and the main process.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopPet', {
  setInteractive: (v) => ipcRenderer.send('interactive', v === true),
  onCommand: (cb) => ipcRenderer.on('command', (_e, name) => cb(String(name))),
  // null = cursor is away from the strip
  onCursor: (cb) => ipcRenderer.on('cursor', (_e, p) => cb(p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null)),
  sendState: (s) => ipcRenderer.send('state', s),
  notify: (msg) => ipcRenderer.send('notify', String(msg)),
});
