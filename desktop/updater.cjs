// In-app updates from GitHub Releases. Installed (NSIS) build: electron-updater. Portable build: version check only.
const { app, net, shell, Notification } = require('electron');
const REPO = 'saltycookie0001-glitch/pixel-cat';
const RELEASES_URL = 'https://github.com/' + REPO + '/releases/latest'; // the only URL ever opened
const API_URL = 'https://api.github.com/repos/' + REPO + '/releases/latest';
const FIRST_CHECK_MS = 10_000, EVERY_MS = 6 * 3600_000, FETCH_MS = 15_000, CHECK_MS = 30_000;
const MAC = process.platform === 'darwin';
// ponytail: portable and macOS builds only check the version and open the release page. An unsigned mac app cannot auto-install with electron-updater;
// upgrade: sign and notarize (paid Apple Developer account), then use the normal path.
const PORTABLE = !!process.env.PORTABLE_EXECUTABLE_FILE || MAC;
// Dev test only: a local feed from dev-app-update.yml. Never active in a packaged build.
const DEV_TEST = !app.isPackaged && process.env.PIXELCAT_DEV_UPDATE === '1';

// phase: disabled | idle | checking | latest | available | downloading | ready | error
let s = { phase: 'idle', version: '', pct: 0 }, onChange = () => {}, au = null, notified = '', avail = ''; // avail: version found by a check, kept across failed silent rechecks
const log = (...a) => console.log('[updater]', ...a);
function set(next) { s = { ...s, err: false, ...next }; log(s.phase, s.version, s.phase === 'downloading' ? s.pct + '%' : ''); onChange(); }

// Dotted numeric compare (1.10.0 > 1.9.0). Prerelease tags are ignored: only stable releases are offered.
const parse = (v) => String(v).replace(/^v/, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
function newer(a, b) { const x = parse(a), y = parse(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; }

function notifyOnce(v) {
  if (notified === v || !Notification.isSupported()) return;
  notified = v;
  new Notification({ title: 'Pixel Cat', body: 'Update ' + v + ' is available. Open the tray menu.', silent: true }).show();
}

async function checkPortable() {
  set({ phase: 'checking' });
  try {
    const res = await net.fetch(API_URL, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(FETCH_MS) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const rel = await res.json();
    const v = typeof rel.tag_name === 'string' ? (/^v?(\d+\.\d+\.\d+)$/.exec(rel.tag_name) || [])[1] || '' : '';
    if (!v) throw new Error('bad tag');
    if (newer(v, app.getVersion())) { avail = v; set({ phase: 'available', version: v }); notifyOnce(v); }
    else { avail = ''; set({ phase: 'latest', version: app.getVersion() }); }
  } catch (e) { fail(e); }
}

// Silent checks fail quietly (keep a known update, else idle); a manual check or a download shows the error.
let manualCheck = false;
function fail(e) {
  log('check failed:', e && e.message ? e.message : e);
  if (s.err) return; // electron-updater reports a failed download twice (event + rejected promise)
  if (s.phase === 'downloading' && avail) { // failed download: back to "available", the cloud says "try again later" for 5 s
    set({ phase: 'available', version: avail, err: true });
    setTimeout(() => { if (s.err) set({}); }, 5000).unref?.();
    return;
  }
  set(manualCheck ? { phase: 'error' } : avail ? { phase: 'available', version: avail } : { phase: 'idle' }); }

function setupInstalled() {
  ({ autoUpdater: au } = require('electron-updater'));
  au.autoDownload = false;
  au.autoInstallOnAppQuit = false;
  au.allowPrerelease = false;
  au.allowDowngrade = false;
  if (DEV_TEST) au.forceDevUpdateConfig = true;
  au.logger = { info: (m) => log(m), warn: (m) => log('warn', m), error: (m) => log('error', m), debug() {} };
  au.on('update-available', (i) => { avail = i.version; set({ phase: 'available', version: i.version }); notifyOnce(i.version); });
  au.on('update-not-available', () => { avail = ''; set({ phase: 'latest', version: app.getVersion() }); });
  au.on('download-progress', (p) => set({ phase: 'downloading', pct: Math.round(p.percent) }));
  au.on('update-downloaded', (i) => set({ phase: 'ready', version: i.version }));
  au.on('error', (e) => fail(e));
}

async function check(manual) {
  if (s.phase === 'disabled' || s.phase === 'checking' || s.phase === 'downloading' || s.phase === 'ready') return;
  manualCheck = manual;
  if (PORTABLE) return checkPortable();
  set({ phase: 'checking' });
  let timer; // electron-updater has no request timeout of its own: a hung feed would stay on "Checking" forever
  const hung = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('check timed out')), CHECK_MS); });
  try { await Promise.race([au.checkForUpdates(), hung]); } catch (e) { fail(e); } finally { clearTimeout(timer); }
}

function init(refresh) {
  onChange = refresh;
  if (!app.isPackaged && !DEV_TEST) { s.phase = 'disabled'; return; }
  try { if (!PORTABLE) setupInstalled(); } catch (e) { log('init failed:', e.message); s.phase = 'disabled'; return; }
  setTimeout(() => check(false), FIRST_CHECK_MS).unref?.();
  setInterval(() => check(false), EVERY_MS).unref?.();
}

function download() {
  if (!au || s.phase !== 'available') return;
  manualCheck = true; // a failed download must be visible
  set({ phase: 'downloading', pct: 0 });
  au.downloadUpdate().catch((e) => fail(e));
}

// Menu items for the tray. Clicking never opens a dialog.
function menuItems() {
  const items = [{ label: 'Version ' + app.getVersion(), enabled: false }];
  if (s.phase === 'disabled') return [...items, { label: 'Updates: disabled in dev', enabled: false }];
  const busy = (label) => ({ label, enabled: false });
  switch (s.phase) {
    case 'checking': items.push(busy('Checking\u2026')); break;
    case 'downloading': items.push(busy('Downloading update\u2026 ' + s.pct + '%')); break;
    case 'ready': items.push({ label: 'Restart to update to v' + s.version, click: () => au.quitAndInstall(true, true) }); break;
    case 'available':
      items.push(PORTABLE
        ? { label: 'Update available: v' + s.version + ' \u2014 ' + (MAC ? 'Download' : 'Open download page'), click: () => shell.openExternal(RELEASES_URL) }
        : { label: 'Update available: v' + s.version + ' \u2014 Download', click: download });
      break;
    default: items.push({
      label: s.phase === 'latest' ? 'You have the latest version (v' + s.version + ')'
        : s.phase === 'error' ? 'Update check failed \u2014 try later' : 'Check for updates',
      click: () => check(true), // clicking a status line checks again
    });
  }
  return items;
}

// Update cloud actions (the only two the renderer can request). Portable: the cloud opens the release page.
function act(name) {
  if (name === 'download' && s.phase === 'available') { if (PORTABLE) shell.openExternal(RELEASES_URL); else download(); }
  else if (name === 'install' && s.phase === 'ready' && au) au.quitAndInstall(true, true);
}

module.exports = { init, menuItems, act, state: () => ({ phase: s.phase, version: s.version, pct: s.pct, portable: PORTABLE, err: s.err === true }), checkNow: () => check(true), newer };
