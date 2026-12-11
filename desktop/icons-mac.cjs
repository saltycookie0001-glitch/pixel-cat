// macOS desktop helper: same API as icons.cjs. Reads Finder desktop item positions with osascript (JXA, read-only).
// Fails soft: no Automation permission, Finder error or bad output gives an empty list (logged once) and the cat still roams.
// ponytail: no Recycle Bin (Trash) rummage and no mic probe on mac v1. Upgrade: Dock Trash position via System Events; CoreAudio helper for the mic.
const { app } = require('electron');
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const LOOP_MS = 3000;  // same cadence as the Windows probe
const RUN_MS = 5000;   // osascript timeout
const FIRST_RUN_MS = 120000; // first run may wait on the Automation prompt: killing osascript could dismiss it, so give the user time
const DENIED_SKIP = 20; // after a permission denial retry only every 20th pass (about 1 minute)
const DEFAULT_SIZE = 64; // Finder default icon size in points
// Finder reports each item's position as the icon centre, in points, origin at the top-left of the primary display (same space as Electron DIPs).
const JXA = 'var f=Application("Finder"),it=f.desktop.items,p=it.position(),n=it.name(),s=64;' +
  'try{s=f.desktop.window.iconViewOptions.iconSize()}catch(e){}' +
  'JSON.stringify({size:s,items:p.map(function(q,i){return{n:n[i],x:q[0],y:q[1]}})})';

let getDisplay = () => null; // the display the pet window sits on (set by main.cjs)
let raw = null, emit = () => {}, timer = null, child = null, busy = false, stopped = false, logged = false, first = true, skip = 0;

function log(text) {
  if (logged) return; logged = true; // once only
  try { fs.appendFileSync(path.join(app.getPath('userData'), 'icons-helper.log'), new Date().toISOString() + ' ' + String(text).slice(0, 2000) + '\n'); } catch { /* logging must never break the pet */ }
}

// Finder points (global, same space as Electron DIPs; no scale factor needed) -> DIP rects relative to the pet display's work area (menu bar and Dock are outside it), i.e. to the pet window.
function convert(r) {
  const d = getDisplay();
  if (!d || !r || !Array.isArray(r.items)) return [];
  const wa = d.workArea, size = Number.isFinite(r.size) ? Math.min(256, Math.max(16, r.size)) : DEFAULT_SIZE, out = [];
  for (const i of r.items.slice(0, 300)) {
    if (!i || typeof i.n !== 'string' || !Number.isFinite(i.x) || !Number.isFinite(i.y)) continue;
    const x = i.x - size / 2 - wa.x, y = i.y - size / 2 - wa.y;
    if (x < 0 || y < 0 || x + size > wa.width || y + size > wa.height) continue; // off the work area (other monitor, under the Dock)
    out.push({ id: i.n.slice(0, 260), bin: false, x, y, w: size, h: size });
  }
  return out;
}

function probe() {
  if (busy || stopped) return;
  if (skip > 0) { skip--; return; }
  busy = true;
  child = execFile('/usr/bin/osascript', ['-l', 'JavaScript', '-e', JXA], { timeout: first ? FIRST_RUN_MS : RUN_MS, maxBuffer: 1 << 20 }, (err, out, errOut) => {
    busy = false; child = null; first = false;
    try {
      if (err) throw new Error((errOut || err.message) + (/-1743|not allowed/i.test(errOut || '') ? ' (allow Pixel Pet to control Finder in System Settings > Privacy & Security > Automation)' : ''));
      const j = JSON.parse(out);
      if (!j || !Array.isArray(j.items)) throw new Error('bad output');
      raw = j;
    } catch (e) { raw = null; if (/-1743|not allowed/i.test(e.message)) skip = DENIED_SKIP; log('Finder probe failed: ' + e.message); }
    if (!stopped) emit(convert(raw));
  });
}

module.exports = {
  start(cb, _handle, zReady) { emit = cb; zReady(); probe(); timer = setInterval(probe, LOOP_MS); },
  setDisplay(fn) { getDisplay = fn; },
  onMic() {},
  // ponytail: no window riding on mac v1 (no window list without extra permissions): the renderer never gets a window, so the feature stays off. Upgrade: CGWindowListCopyWindowInfo helper.
  onWin() {}, onLost() {}, lastWin() { return null; }, ride() {},
  sendMic() {}, // mic probe off on mac v1: the renderer keeps its default (no call)
  refresh() { if (raw) emit(convert(raw)); },
  last() { return convert(raw); },
  stop() { stopped = true; clearInterval(timer); try { child?.kill(); } catch { /* already gone */ } },
};
