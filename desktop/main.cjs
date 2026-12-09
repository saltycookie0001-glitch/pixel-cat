// Pixel Cat desktop pet: one transparent, click-through strip window sitting on the taskbar.
const { app, BrowserWindow, Tray, Menu, screen, ipcMain, nativeImage, Notification, protocol, session, dialog } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const updater = require('./updater.cjs');

// Packaged: the asar root. Dev (electron desktop/main.cjs): the project folder.
const ROOT = app.isPackaged ? app.getAppPath() : path.resolve(__dirname, '..');
const WIN_H = 260;
const DEBUG = process.env.PIXELCAT_DEBUG === '1';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
let win = null, tray = null, timers = [], lastTip = '';
let state = { mood: 0, energy: 0, hunger: 0, sound: false, laser: false };

// Custom scheme gives a stable origin (pixelcat://app) so localStorage survives restarts (an http port would change).
protocol.registerSchemesAsPrivileged([{ scheme: 'pixelcat', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.setName('Pixel Cat'); // own userData folder, set before the single-instance lock
if (DEBUG) app.commandLine.appendSwitch('remote-debugging-port', '9444');
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.setAppUserModelId('com.pixelcat.desktop');
  app.on('second-instance', () => {});
  app.whenReady().then(start);
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => { timers.forEach(clearInterval); tray?.destroy(); });
}

// Serves index.html, src/ and assets/ only. Rejects NUL bytes and anything resolving outside ROOT.
function registerAppProtocol() {
  const notFound = () => new Response('Not found', { status: 404 });
  protocol.handle('pixelcat', async (req) => {
    try {
      let p = decodeURIComponent(new URL(req.url).pathname);
      if (p.includes('\0')) return notFound();
      if (p === '/') p = '/index.html';
      const low = p.toLowerCase();
      if (!(low === '/index.html' || low.startsWith('/src/') || low.startsWith('/assets/'))) return notFound();
      const f = path.resolve(ROOT, '.' + p);
      if (!f.toLowerCase().startsWith((ROOT + path.sep).toLowerCase())) return notFound();
      const buf = await fs.promises.readFile(f);
      return new Response(buf, { headers: { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' } });
    } catch { return notFound(); }
  });
}

// ponytail: primary display only (the pet does not follow other monitors); upgrade: one window per display.
// ponytail: only a bottom taskbar is detected (workArea shorter than the display, same top). Left/right/top or
// auto-hidden taskbars fall back to the bottom edge of the screen. Upgrade: compare workArea on every edge.
function petBounds() {
  const d = screen.getPrimaryDisplay(), b = d.bounds, w = d.workArea;
  const bottomTaskbar = w.x === b.x && w.width === b.width && w.y === b.y && w.height < b.height;
  const bottom = bottomTaskbar ? w.y + w.height : b.y + b.height;
  return { x: b.x, y: bottom - WIN_H, width: b.width, height: WIN_H };
}

function reposition() { if (win && !win.isDestroyed()) win.setBounds(petBounds()); }

function send(name) { if (win && !win.isDestroyed()) win.webContents.send('command', name); }

function buildMenu() {
  if (!tray || tray.isDestroyed()) return;
  const login = app.getLoginItemSettings(LOGIN).openAtLogin;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Feed', click: () => send('feed') },
    { label: 'Toggle laser', type: 'checkbox', checked: state.laser, click: () => send('laser') },
    { label: 'Reset yarn', click: () => send('yarn') },
    { label: 'Sound', type: 'checkbox', checked: state.sound, click: () => send('sound') },
    { label: 'Show stats', click: showStats },
    { label: 'Start with Windows', type: 'checkbox', checked: login, click: (i) => {
      app.setLoginItemSettings({ openAtLogin: i.checked, ...LOGIN });
    } },
    { label: 'About / Credits', click: showCredits },
    { type: 'separator' },
    ...updater.menuItems(),
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]));
}

// Portable exe unpacks to a temp dir, so process.execPath would break the login item: use the real exe path.
const LOGIN = app.isPackaged ? { path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath, args: [] } : { path: process.execPath, args: [path.join(__dirname, 'main.cjs')] };
const statsText = () => 'Mood ' + Math.round(state.mood) + '  Energy ' + Math.round(state.energy) + '  Fed ' + Math.round(state.hunger);
function showCredits() {
  let text = 'Credits file not found.';
  try { text = fs.readFileSync(path.join(ROOT, 'CREDITS.txt'), 'utf8'); } catch { /* keep fallback */ }
  dialog.showMessageBox({ type: 'info', title: 'Pixel Cat - Credits', message: 'Pixel Cat', detail: text, buttons: ['OK'] });
}
function showStats() { new Notification({ title: 'Pixel Cat', body: statsText(), silent: true }).show(); }

async function start() {
  registerAppProtocol();
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  win = new BrowserWindow({
    ...petBounds(), frame: false, transparent: true, hasShadow: false, resizable: false, movable: false,
    skipTaskbar: true, focusable: false, alwaysOnTop: true, show: false, backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true,
      backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required',
    },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setIgnoreMouseEvents(true, { forward: true });
  const wc = win.webContents;
  const clickThrough = () => { if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(true, { forward: true }); };
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (e) => e.preventDefault());
  wc.on('did-start-loading', clickThrough);
  wc.on('render-process-gone', () => { clickThrough(); setTimeout(() => { if (!win.isDestroyed()) wc.reload(); }, 1000); });
  win.on('unresponsive', clickThrough);
  win.loadURL('pixelcat://app/index.html' + (DEBUG ? '?debug' : ''));
  win.once('ready-to-show', () => win.showInactive());

  // Tray icon: desktop/tray.png (32x32, made from sit.png).
  const iconPath = path.join(__dirname, 'tray.png');
  tray = new Tray(fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : nativeImage.createFromPath(path.join(ROOT, 'assets', 'sprites', 'sit.png')).resize({ height: 32 })); // asar is read-only: never write here
  tray.setToolTip('Pixel Cat');
  buildMenu();
  updater.init(buildMenu);
  tray.on('click', showStats);

  // ponytail: IPC payloads are validated by hand (3 channels); switch to a schema (zod) if the surface grows.
  ipcMain.on('interactive', (_e, v) => {
    if (typeof v !== 'boolean' || !win || win.isDestroyed()) return;
    if (v) win.setIgnoreMouseEvents(false); else win.setIgnoreMouseEvents(true, { forward: true });
  });
  ipcMain.on('state', (_e, s) => {
    if (!s || ![s.mood, s.energy, s.hunger].every(Number.isFinite)) return;
    const changed = state.sound !== !!s.sound || state.laser !== !!s.laser;
    state = { mood: s.mood, energy: s.energy, hunger: s.hunger, sound: !!s.sound, laser: !!s.laser };
    const tip = 'Pixel Cat: ' + statsText();
    if (tip !== lastTip) { lastTip = tip; tray.setToolTip(tip); }
    if (changed) buildMenu();
  });
  ipcMain.on('notify', (_e, m) => {
    if (typeof m === 'string' && m) new Notification({ title: 'Pixel Cat', body: m.slice(0, 120), silent: true }).show();
  });

  // The window is click-through, so poll the cursor here and forward it (laser + hit-testing).
  // Only sent while the cursor is near the strip; one null message when it leaves.
  let last = '', near = false;
  timers.push(setInterval(() => {
    if (!win || win.isDestroyed()) return;
    const p = screen.getCursorScreenPoint(), b = win.getBounds();
    if (p.y >= b.y - 200 && p.y <= b.y + b.height + 60) {
      const msg = { x: p.x - b.x, y: p.y - b.y }, key = msg.x + ',' + msg.y;
      near = true;
      if (key !== last) { last = key; win.webContents.send('cursor', msg); }
    } else if (near) { near = false; last = ''; win.webContents.send('cursor', null); }
  }, 33));
  // Keep above the taskbar even after it gets focus.
  timers.push(setInterval(() => { if (win && !win.isDestroyed()) win.setAlwaysOnTop(true, 'screen-saver'); }, 3000));

  for (const ev of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(ev, reposition);
}
