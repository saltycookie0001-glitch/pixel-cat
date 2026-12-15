// Pixel Pet desktop pet (formerly Pixel Cat): one transparent, click-through window covering the primary work area (the cat roams it).
const { app, BrowserWindow, Tray, Menu, screen, ipcMain, nativeImage, Notification, protocol, session, dialog } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const updater = require('./updater.cjs');
const icons = require('./icons.cjs');
const migrate = require('./migrate.cjs');
const displays = require('./displays.cjs');
const lifestats = require('./lifestats.cjs');
const AUMID = 'com.pixelcat.desktop'; // kept across the rename: it is also the name of the Windows login-item (Run) value

// Packaged: the asar root. Dev (electron desktop/main.cjs): the project folder.
const ROOT = app.isPackaged ? app.getAppPath() : path.resolve(__dirname, '..');
const MAC = process.platform === 'darwin';
const DEBUG = process.env.PIXELCAT_DEBUG === '1';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
let chosenDisplay = null; // saved display id (userData/display.json); null or a missing display = the primary
let win = null, tray = null, timers = [], lastTip = '', helperFailed = false;
let state = { pet: 'cat', mood: 0, energy: 0, hunger: 0, sound: false, quiet: true, laser: false, hat: false, tier: '', gifts: 0, streak: 0, kinds: {} };

// Custom scheme gives a stable origin (pixelcat://app) so localStorage survives restarts (an http port would change).
protocol.registerSchemesAsPrivileged([{ scheme: 'pixelcat', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.setName('Pixel Pet');
// userData keeps the OLD folder name ('Pixel Cat'): localStorage (all saves) lives there. Set before the single-instance lock.
app.setPath('userData', migrate.pinnedUserData(app.getPath('appData')));
if (DEBUG) app.commandLine.appendSwitch('remote-debugging-port', '9444');
if (process.env.PIXELCAT_USER_DATA) app.setPath('userData', process.env.PIXELCAT_USER_DATA); // test runs beside an installed copy (own instance lock)
else if (!migrate.userDataOk(app.getPath('userData'))) console.error('[userData] expected a folder named', migrate.OLD_NAME, 'but got', app.getPath('userData'));
console.log('[userData]', app.getPath('userData'));
if (!app.requestSingleInstanceLock()) app.quit();
else {
  if (MAC) app.dock?.hide(); // pet, not an app: no Dock icon (package.json also sets LSUIElement)
  else app.setAppUserModelId(AUMID);
  app.on('second-instance', () => {});
  app.whenReady().then(start);
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => { timers.forEach(clearInterval); icons.stop(); tray?.destroy(); });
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

// ponytail: the pet lives on ONE display (tray > Screen, saved in display.json); upgrade: one window per display.
// The window is that display's work area: the floor is the taskbar's top edge on any side; an auto-hidden taskbar leaves the full screen.
const displayFile = () => path.join(app.getPath('userData'), 'display.json');
const targetDisplay = () => displays.pickDisplay(screen.getAllDisplays(), chosenDisplay, screen.getPrimaryDisplay().id);
function petBounds() { return targetDisplay().workArea; }

function reposition() { if (win && !win.isDestroyed()) { displays.applyBounds(win, petBounds()); icons.refresh(); } }
function chooseDisplay(id) { chosenDisplay = id; displays.saveChoice(displayFile(), id); reposition(); buildMenu(); }

function send(name) { if (win && !win.isDestroyed()) win.webContents.send('command', name); }

// Pet choices: [id, label, enabled, label when disabled]. ponytail: Panda needs its art folder; Dragon too.
const hasArt = (pet) => ['sit.png', 'manifest.json'].every((f) => fs.existsSync(path.join(ROOT, 'assets', 'sprites', pet, f)));
const PETS = [['cat', 'Cat', true], ['panda', 'Panda', hasArt('panda'), 'Panda (art coming soon)'], ['dragon', 'Dragon', hasArt('dragon'), 'Dragon (art coming soon)']];

function buildMenu() {
  if (!tray || tray.isDestroyed()) return;
  const login = app.getLoginItemSettings(LOGIN).openAtLogin;
  tray.setContextMenu(Menu.buildFromTemplate([
    ...(helperFailed ? [{ label: 'Desktop helper failed (cat hidden)', enabled: false }, { type: 'separator' }] : []),
    { label: 'Feed', click: () => send('feed') },
    { label: 'Fill the bowl', click: () => send('fill') },
    { label: 'Toggle laser', type: 'checkbox', checked: state.laser, click: () => send('laser') },
    { label: 'Reset yarn', click: () => send('yarn') },
    { label: 'Sound', type: 'checkbox', checked: state.sound, click: () => send('sound') },
    ...(MAC ? [] : [{ label: 'Quieter during calls', type: 'checkbox', checked: state.quiet, click: () => send('quiet') }]), // ponytail: mac v1 has no mic probe; upgrade: CoreAudio helper
    { label: 'Santa hat', type: 'checkbox', checked: state.hat, click: () => send('hat') },
    { label: 'Pet', submenu: PETS.map(([id, label, ok, dis]) => ({ label: ok ? label : dis, type: 'radio', checked: state.pet === id, enabled: ok, click: () => { send('pet:' + id); setTimeout(buildMenu, 2000); } })) },
    ...[displays.screenMenu(screen.getAllDisplays(), targetDisplay().id, screen.getPrimaryDisplay().id, chooseDisplay)].filter(Boolean), // hidden with one display
    { label: 'Show stats', click: showStats },
    { label: MAC ? 'Start at login' : 'Start with Windows', type: 'checkbox', checked: login, click: (i) => {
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
// macOS: the login item is the app bundle itself, no path/args.
const LOGIN = MAC ? {} : app.isPackaged ? { path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath, args: [] } : { path: process.execPath, args: [path.join(__dirname, 'main.cjs')] };
function showCredits() {
  let text = 'Credits file not found.';
  try { text = fs.readFileSync(path.join(ROOT, 'CREDITS.txt'), 'utf8'); } catch { /* keep fallback */ }
  dialog.showMessageBox({ type: 'info', title: 'Pixel Pet - Credits', message: 'Pixel Pet', detail: text, buttons: ['OK'] });
}
let statsOpen = false;
function showStats() { // a small message box: mood, energy, fed, bond, streak and gifts by kind (one at a time)
  if (statsOpen) return;
  statsOpen = true;
  dialog.showMessageBox({ type: 'info', title: 'Pixel Pet', message: 'Pixel Pet' + (state.pet === 'cat' ? '' : ' (' + PETS.find(([id]) => id === state.pet)[1] + ')'), detail: lifestats.statsDetail(state), buttons: ['OK'] })
    .catch(() => {}).finally(() => { statsOpen = false; });
}

async function start() {
  chosenDisplay = displays.loadChoice(displayFile());
  icons.setDisplay(targetDisplay);
  registerAppProtocol();
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  win = new BrowserWindow({
    ...petBounds(), frame: false, transparent: true, hasShadow: false, resizable: false, movable: false,
    skipTaskbar: true, focusable: false, alwaysOnTop: false, show: false, backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true,
      backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required',
    },
  });
  displays.applyBounds(win, petBounds()); // mixed scale factors: the constructor bounds can come out wrong
  // ponytail: macOS has no level between the desktop icons and normal windows (type 'desktop' sits BEHIND the icons). The window uses the normal level on
  // every Space: above the icons, below an app window once that app is clicked, but above windows that were open before the cat started. Upgrade: native level helper.
  if (MAC) { win.setVisibleOnAllWorkspaces(true); app.dock?.hide(); } // setVisibleOnAllWorkspaces can bring the Dock icon back
  win.setIgnoreMouseEvents(true, { forward: true });
  const wc = win.webContents;
  const clickThrough = () => { if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(true, { forward: true }); };
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  const same = (e, url) => { if (url !== wc.getURL()) e.preventDefault(); }; // only a reload of this page (the pet switch) may navigate
  wc.on('will-navigate', same);
  wc.on('will-frame-navigate', (e) => same(e, e.url));
  wc.on('will-redirect', (e) => e.preventDefault());
  wc.on('did-start-loading', clickThrough);
  wc.on('render-process-gone', () => { clickThrough(); setTimeout(() => { if (!win.isDestroyed()) wc.reload(); }, 1000); });
  win.on('unresponsive', clickThrough);
  win.loadURL('pixelcat://app/index.html' + (DEBUG ? '?debug' : ''));
  // The pet lives on the desktop layer only: never above an app window. ponytail: icons.ps1 keeps the window just above the desktop
  // window (Progman/WorkerW) with SetWindowPos (works on Win10/11 incl. 24H2). Reparenting into Progman/WorkerW was rejected: the 24H2 desktop layout
  // changed and child windows of the desktop lose per-pixel transparency. The window is shown only after the helper confirms the z-order.
  let pageReady = false, zReady = false;
  const tryShow = () => { if (pageReady && zReady && win && !win.isDestroyed() && !win.isVisible()) win.showInactive(); };
  win.once('ready-to-show', () => { pageReady = true; tryShow(); });

  // Tray icon: desktop/tray.png (32x32, made from sit.png).
  const iconPath = path.join(__dirname, 'tray.png');
  let trayImg = fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : nativeImage.createFromPath(path.join(ROOT, 'assets', 'sprites', 'sit.png')).resize({ height: 32 }); // asar is read-only: never write here
  if (MAC) trayImg = nativeImage.createFromBuffer(trayImg.resize({ height: 32 }).toPNG(), { scaleFactor: 2 }); // 16 pt tall, sharp on Retina; not a template image (the cat is colour, a template would turn it into a black blob)
  tray = new Tray(trayImg);
  tray.setToolTip('Pixel Pet');
  buildMenu();
  migrate.loginItem(app, LOGIN, AUMID).then((moved) => { if (moved) buildMenu(); });
  const sendUpd = () => { try { if (win && !win.isDestroyed()) win.webContents.send('update', updater.state()); } catch { /* window closing */ } };
  updater.init(() => { buildMenu(); sendUpd(); });
  tray.on('click', showStats);

  // ponytail: IPC payloads are validated by hand (3 channels); switch to a schema (zod) if the surface grows.
  ipcMain.on('interactive', (_e, v) => {
    if (typeof v !== 'boolean' || !win || win.isDestroyed()) return;
    if (v) win.setIgnoreMouseEvents(false); else win.setIgnoreMouseEvents(true, { forward: true });
  });
  ipcMain.on('state', (_e, s) => {
    if (!s || ![s.mood, s.energy, s.hunger].every(Number.isFinite)) return;
    const pet = PETS.some(([id]) => id === s.pet) ? s.pet : 'cat';
    const changed = state.pet !== pet || state.sound !== !!s.sound || state.quiet !== (s.quiet !== false) || state.laser !== !!s.laser || state.hat !== !!s.hat;
    state = { pet, mood: s.mood, energy: s.energy, hunger: s.hunger, sound: !!s.sound, quiet: s.quiet !== false, laser: !!s.laser, hat: !!s.hat, ...lifestats.cleanLife(s) };
    const tip = lifestats.tooltip(pet === 'cat' ? '' : ' (' + PETS.find(([id]) => id === pet)[1] + ')', state);
    if (tip !== lastTip) { lastTip = tip; tray.setToolTip(tip); }
    if (changed) buildMenu();
  });
  ipcMain.on('notify', (_e, m) => {
    if (typeof m === 'string' && m) new Notification({ title: 'Pixel Pet', body: m.slice(0, 120), silent: true }).show();
  });

  // The window is click-through, so poll the cursor here and forward it (laser + hit-testing).
  // Only sent while the cursor is over the window; one null message when it leaves.
  let last = '', inside = false;
  timers.push(setInterval(() => {
    if (!win || win.isDestroyed()) return;
    const p = screen.getCursorScreenPoint(), b = win.getBounds();
    if (p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height) {
      const msg = { x: p.x - b.x, y: p.y - b.y }, key = msg.x + ',' + msg.y;
      inside = true;
      if (key !== last) { last = key; win.webContents.send('cursor', msg); }
    } else if (inside) { inside = false; last = ''; win.webContents.send('cursor', null); }
  }, 33));

  // Desktop icons (platforms, Recycle Bin): the probe refreshes every few seconds; the page also gets the last list after a (re)load.
  const sendIcons = (list) => { if (win && !win.isDestroyed()) win.webContents.send('icons', list); };
  wc.on('did-finish-load', () => { sendIcons(icons.last()); icons.sendMic(); sendUpd(); sendWin(icons.lastWin()); });
  ipcMain.on('update-action', (e, a) => { if (win && !win.isDestroyed() && e.sender === win.webContents && (a === 'download' || a === 'install')) updater.act(a); });
  const sendWin = (w) => { if (win && !win.isDestroyed()) win.webContents.send('win', w); };
  icons.onWin(sendWin);
  icons.onLost(() => { if (win && !win.isDestroyed()) win.hide(); }); // helper died or hung while riding: hide the pet at once (a new helper shows it again after fixing the z-order)
  ipcMain.on('ride', (e, id) => { if (win && !win.isDestroyed() && e.sender === win.webContents) icons.ride(id); }); // ponytail: validated in icons.cjs (only ids the helper reported)
  icons.onMic((on) => { if (win && !win.isDestroyed()) win.webContents.send('mic', on); });
  icons.start(sendIcons, win.getNativeWindowHandle(), () => { zReady = true; tryShow(); }, (failed) => {
    if (failed === helperFailed) return;
    helperFailed = failed; buildMenu();
    if (failed) new Notification({ title: 'Pixel Pet', body: 'The desktop helper failed, so the pet stays hidden. See icons-helper.log in the app data folder.' }).show();
  });

  for (const ev of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(ev, () => { reposition(); buildMenu(); });
}
