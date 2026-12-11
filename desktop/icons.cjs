// Desktop helper: runs desktop/icons.ps1 (Windows PowerShell + shell COM). It hands icon rects to the renderer and keeps the
// pet window at the bottom of the z-order, directly above the desktop window (no native npm module needed).
// Fails soft: if PowerShell is missing, the script errors or the icons are hidden, the list is empty and the cat still roams.
const { app, screen } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const LOOP_S = 3;      // seconds between probe passes (cheap: a few COM calls); also picks up icon moves and display changes
const Z_WAIT_MS = 20000; // no z-order confirmation by then: report failure (the window stays hidden, never shown above apps)
const LOG_CAP = 64 * 1024;
const STALE_MS = 3000;  // while the cat rides a window the helper must report at least once a second: silent for 3 s = hung, kill it
const RESPAWN_RIDE_MS = 1000; // a helper that died while riding is restarted at once (the pet window is hidden meanwhile)
// At 100% display scale the shell reports the icon image 11 px below the cell origin; the cell is 28 px wider than the image.
// Both stay constant per display scale (not per icon size), so they are multiplied by the display scale factor (helper reports physical px).
const GLYPH_PAD = 11;
const GLYPH_GAP = 28;
// asar cannot be executed by PowerShell: package.json build.asarUnpack unpacks the script next to app.asar.
const SCRIPT = path.join(__dirname, 'icons.ps1').replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);

// The display the pet window sits on (set by main.cjs); icons and windows are converted to it. null: nothing is converted.
let getDisplay = () => null;
let mic = false, onMicCb = () => {}, winCb = () => {}, lostCb = () => {}, win = null, seenIds = new Set(), rideId = null, lastLine = 0, watch = null, raised = false, lowerAt = 0; // raised: the pet window may sit above an app window (set with a ride id, cleared once the helper has had time to lower it)
let child = null, raw = null, emit = () => {}, onZ = () => {}, onFail = () => {}, hwnd = 0n, stopped = false, fails = 0, zSeen = false, zTimer = null;

// Helper stderr and errors go to <userData>/icons-helper.log (truncated at 64 KB).
function log(text) {
  try {
    const f = path.join(app.getPath('userData'), 'icons-helper.log');
    if (fs.existsSync(f) && fs.statSync(f).size > LOG_CAP) fs.writeFileSync(f, '');
    fs.appendFileSync(f, new Date().toISOString() + ' ' + String(text).slice(0, 2000) + '\n');
  } catch { /* logging must never break the pet */ }
}
const fail = () => { if (!zSeen) onFail(true); };

// Physical px (virtual desktop, from icons.ps1) -> DIP rects relative to the work area of the pet's display, i.e. to the pet window.
function convert(r) {
  const d = getDisplay();
  if (!d || !r || r.error || r.visible === false || !Array.isArray(r.icons) || !Array.isArray(r.cell)) return [];
  const wa = d.workArea, sf = d.scaleFactor || 1, pad = GLYPH_PAD * sf, gl = Math.max(24, r.cell[0] - GLYPH_GAP * sf), out = [];
  for (const i of r.icons.slice(0, 300)) {
    if (!Number.isFinite(i.x) || !Number.isFinite(i.y)) continue;
    const a = screen.screenToDipPoint({ x: i.x, y: i.y + pad }), b = screen.screenToDipPoint({ x: i.x + gl, y: i.y + pad + gl });
    const x = a.x - wa.x, y = a.y - wa.y, w = b.x - a.x, h = b.y - a.y;
    if (x < 0 || y < 0 || x + w > wa.width || y + h > wa.height) continue; // off the work area (other monitor, under the taskbar)
    out.push({ id: String(i.id).slice(0, 260), bin: i.bin === true, x, y, w, h });
  }
  return out;
}

// The foreground (or ridden) window: physical px -> DIP rect relative to the pet display's work area, i.e. to the pet window. null when invalid, off the work area or tiny.
function convertWin(w) {
  if (!w || typeof w !== 'object' || typeof w.id !== 'string' || !/^\d{1,20}$/.test(w.id) || ![w.x, w.y, w.w, w.h].every(Number.isFinite) || w.w < 1 || w.h < 1) return null;
  const d = getDisplay();
  if (!d) return null;
  const wa = d.workArea, a = screen.screenToDipPoint({ x: w.x, y: w.y }), b = screen.screenToDipPoint({ x: w.x + w.w, y: w.y + w.h });
  const x = a.x - wa.x, y = a.y - wa.y, bw = b.x - a.x, bh = b.y - a.y;
  if (bw < 1 || bh < 1 || x + bw <= 0 || y + bh <= 0 || x >= wa.width || y >= wa.height) return null; // not on the pet's work area
  return { id: w.id, x, y, w: bw, h: bh };
}
function setWin(w) {
  win = convertWin(w);
  if (win) { if (seenIds.size > 64) seenIds.clear(); seenIds.add(win.id); }
  winCb(win);
}
// The renderer asks to keep the pet window above this window (id) or at the bottom (null). Only ids the helper reported are accepted.
function ride(id) {
  id = typeof id === 'string' && seenIds.has(id) ? id : null;
  if (id === rideId) return;
  rideId = id;
  if (id) { raised = true; lowerAt = 0; } else lowerAt = Date.now();
  try { child?.stdin.write('ride ' + (id || '0') + '\n'); } catch { /* helper gone: it restarts without a ride */ }
}

function spawnProbe() {
  if (child || stopped) return;
  const exe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  let buf = '';
  try {
    child = spawn(exe, ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, '-Loop', String(LOOP_S), '-ParentPid', String(process.pid), '-Hwnd', String(hwnd)],
      { windowsHide: true, cwd: os.tmpdir(), stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (e) { log('spawn failed: ' + e.message); child = null; fail(); return; }
  child.on('error', (e) => { log('helper error: ' + e.message); child = null; fail(); });
  child.stdin.on('error', () => {}); // EPIPE when the helper exits
  lastLine = Date.now();
  if (rideId) child.stdin.write('ride ' + rideId + '\n');
  child.on('exit', (code) => {
    child = null; log('helper exit ' + code); setWin(null);
    const riding = raised; raised = false; lowerAt = 0; rideId = null;
    if (riding && !stopped) lostCb(); // nothing can put the pet window back at the bottom now: main hides it until the next helper confirms the z-order
    if (mic) { mic = false; onMicCb(false); } // the helper is gone: never stay ducked
    if (stopped) return;
    if (++fails <= 3) setTimeout(spawnProbe, riding ? RESPAWN_RIDE_MS : 30000);
    else onFail(true); // ponytail: gives up after 3 crashes; upgrade: back-off and retry
  });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (d) => log('stderr: ' + d));
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => {
    buf += d;
    for (let i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      try {
        const j = JSON.parse(line); fails = 0; lastLine = Date.now();
        if (raised && lowerAt && lastLine - lowerAt > 400) raised = false; // a line after "ride 0": the helper is alive and has lowered the pet window
        if ('win' in j) setWin(j.win); // every probe pass and the fast window-only lines carry it
        if (typeof j.mic === 'boolean') { mic = j.mic; onMicCb(mic); }
        else if (j.z) { zSeen = true; clearTimeout(zTimer); onFail(false); onZ(); }
        else if (j.error || Array.isArray(j.icons)) { if (j.error) log('probe error: ' + j.error); raw = j; emit(convert(raw)); }
      } catch { /* partial or garbled line: wait for the next pass */ }
    }
  });
}

module.exports = process.platform === 'darwin' ? require('./icons-mac.cjs') : {
  // handle: win.getNativeWindowHandle() (pet window). zReady fires once the window sits at the bottom, so it can be shown without ever flashing over apps.
  // failed(true) when the helper cannot run (never shown above apps instead), failed(false) if it recovers.
  start(cb, handle, zReady, failed) { emit = cb; onZ = zReady; onFail = failed; zTimer = setTimeout(fail, Z_WAIT_MS);
    watch = setInterval(() => { if (child && raised && Date.now() - lastLine > STALE_MS) { log('helper silent while riding: killed'); child.kill(); } }, 1000);
    hwnd = handle.length >= 8 ? handle.readBigUInt64LE(0) : BigInt(handle.readUInt32LE(0)); spawnProbe(); },
  setDisplay(fn) { getDisplay = fn; }, // fn() -> the Electron display the pet window is on
  onMic(cb) { onMicCb = cb; },
  sendMic() { onMicCb(mic); },
  onWin(cb) { winCb = cb; },
  onLost(cb) { lostCb = cb; }, // the helper died or hung while the cat rode a window
  lastWin() { return win; },
  ride,
  refresh() { if (raw) emit(convert(raw)); }, // display changed: re-convert now, the next pass brings fresh positions
  last() { return convert(raw); },
  stop() { stopped = true; clearTimeout(zTimer); clearInterval(watch); child?.kill(); },
};
