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
// At 100% display scale the shell reports the icon image 11 px below the cell origin; the cell is 28 px wider than the image.
// Both stay constant per display scale (not per icon size), so they are multiplied by the display scale factor (helper reports physical px).
const GLYPH_PAD = 11;
const GLYPH_GAP = 28;
// asar cannot be executed by PowerShell: package.json build.asarUnpack unpacks the script next to app.asar.
const SCRIPT = path.join(__dirname, 'icons.ps1').replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);

let mic = false, onMicCb = () => {};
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

// Physical px (primary monitor) -> DIP rects relative to the work area, i.e. to the pet window.
function convert(r) {
  if (!r || r.error || r.visible === false || !Array.isArray(r.icons) || !Array.isArray(r.cell)) return [];
  const d = screen.getPrimaryDisplay(), wa = d.workArea, sf = d.scaleFactor || 1, pad = GLYPH_PAD * sf, gl = Math.max(24, r.cell[0] - GLYPH_GAP * sf), out = [];
  for (const i of r.icons.slice(0, 300)) {
    if (!Number.isFinite(i.x) || !Number.isFinite(i.y)) continue;
    const a = screen.screenToDipPoint({ x: i.x, y: i.y + pad }), b = screen.screenToDipPoint({ x: i.x + gl, y: i.y + pad + gl });
    const x = a.x - wa.x, y = a.y - wa.y, w = b.x - a.x, h = b.y - a.y;
    if (x < 0 || y < 0 || x + w > wa.width || y + h > wa.height) continue; // off the work area (other monitor, under the taskbar)
    out.push({ id: String(i.id).slice(0, 260), bin: i.bin === true, x, y, w, h });
  }
  return out;
}

function spawnProbe() {
  if (child || stopped) return;
  const exe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  let buf = '';
  try {
    child = spawn(exe, ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, '-Loop', String(LOOP_S), '-ParentPid', String(process.pid), '-Hwnd', String(hwnd)],
      { windowsHide: true, cwd: os.tmpdir(), stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) { log('spawn failed: ' + e.message); child = null; fail(); return; }
  child.on('error', (e) => { log('helper error: ' + e.message); child = null; fail(); });
  child.on('exit', (code) => {
    child = null; log('helper exit ' + code);
    if (mic) { mic = false; onMicCb(false); } // the helper is gone: never stay ducked
    if (stopped) return;
    if (++fails <= 3) setTimeout(spawnProbe, 30000);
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
        const j = JSON.parse(line); fails = 0;
        if (typeof j.mic === 'boolean') { mic = j.mic; onMicCb(mic); }
        else if (j.z) { zSeen = true; clearTimeout(zTimer); onFail(false); onZ(); }
        else { if (j.error) log('probe error: ' + j.error); raw = j; emit(convert(raw)); }
      } catch { /* partial or garbled line: wait for the next pass */ }
    }
  });
}

module.exports = process.platform === 'darwin' ? require('./icons-mac.cjs') : {
  // handle: win.getNativeWindowHandle() (pet window). zReady fires once the window sits at the bottom, so it can be shown without ever flashing over apps.
  // failed(true) when the helper cannot run (never shown above apps instead), failed(false) if it recovers.
  start(cb, handle, zReady, failed) { emit = cb; onZ = zReady; onFail = failed; zTimer = setTimeout(fail, Z_WAIT_MS); hwnd = handle.length >= 8 ? handle.readBigUInt64LE(0) : BigInt(handle.readUInt32LE(0)); spawnProbe(); },
  onMic(cb) { onMicCb = cb; },
  sendMic() { onMicCb(mic); },
  refresh() { if (raw) emit(convert(raw)); }, // display changed: re-convert now, the next pass brings fresh positions
  last() { return convert(raw); },
  stop() { stopped = true; clearTimeout(zTimer); child?.kill(); },
};
