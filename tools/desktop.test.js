// Run: bun test tools/  (desktop-side pure helpers: login-item migration, version compare, display choice). Electron is never loaded.
import { test, expect } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { newer } from '../desktop/version.cjs';
import { pinnedUserData, userDataOk, parseRunExe, staleLogin, repointable, runCommand, loginItem } from '../desktop/migrate.cjs';
import { pickDisplay, displayLabel, screenMenu, applyBounds, loadChoice, saveChoice } from '../desktop/displays.cjs';

test('migrate.cjs: userData stays Pixel Cat; the Run value parser and stale login check', () => {
  expect(pinnedUserData('C:\\Users\\U\\AppData\\Roaming').endsWith('Pixel Cat')).toBe(true);
  expect(userDataOk('C:\\x\\Pixel Cat')).toBe(true); expect(userDataOk('C:\\x\\Pixel Pet')).toBe(false);
  const q = '\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Run\r\n    com.pixelcat.desktop    REG_SZ    "C:\\Users\\U\\AppData\\Local\\Programs\\pixel-cat\\Pixel Cat.exe" --x\r\n';
  expect(parseRunExe(q, 'com.pixelcat.desktop')).toBe('C:\\Users\\U\\AppData\\Local\\Programs\\pixel-cat\\Pixel Cat.exe');
  expect(parseRunExe('    com.pixelcat.desktop    REG_SZ    C:\\a b\\Pixel-Cat-1.8.1-portable.exe\r\n', 'com.pixelcat.desktop')).toBe('C:\\a b\\Pixel-Cat-1.8.1-portable.exe');
  expect(parseRunExe('    Other    REG_SZ    C:\\x.exe', 'com.pixelcat.desktop')).toBe(''); expect(parseRunExe('', 'a.b')).toBe('');
  const cur = 'C:\\Users\\U\\AppData\\Local\\Programs\\pixel-cat\\Pixel Pet.exe';
  expect(staleLogin('C:\\p\\Pixel Cat.exe', cur)).toBe(true); expect(staleLogin('C:\\p\\Pixel-Cat-1.8.1-portable.exe', cur)).toBe(true);
  expect(staleLogin(cur, cur)).toBe(false); expect(staleLogin('C:\\p\\Other.exe', cur)).toBe(false); expect(staleLogin('', cur)).toBe(false); expect(staleLogin('C:\\p\\Pixel Pet.exe', cur)).toBe(false);
});
test('version: a prerelease is older than the release with the same numbers; beta.N orders', () => {
  expect(newer('2.0.0', '2.0.0-beta.1')).toBe(true); expect(newer('2.0.0-beta.1', '2.0.0')).toBe(false); expect(newer('2.0.0', '2.0.0')).toBe(false);
  expect(newer('2.0.0-beta.2', '2.0.0-beta.1')).toBe(true); expect(newer('2.0.0-beta.1', '2.0.0-beta.2')).toBe(false); expect(newer('2.0.0-beta.10', '2.0.0-beta.9')).toBe(true);
  expect(newer('2.0.0-beta.1', '2.0.0-beta.1')).toBe(false); expect(newer('2.0.0-rc.1', '2.0.0-beta.9')).toBe(true); expect(newer('2.0.0-beta', '2.0.0-beta.1')).toBe(false);
  expect(newer('1.10.0', '1.9.0')).toBe(true); expect(newer('1.8.1', '2.0.0-beta.1')).toBe(false); expect(newer('2.0.1', '2.0.0-beta.1')).toBe(true); expect(newer('v2.0.0', '2.0.0-beta.1')).toBe(true);
});
// loginItem with a mocked reg.exe: records every call, answers the query with the given output (or an error).
const mockExec = (out, err = null) => { const calls = []; return { calls, exec: (exe, args, opt, cb) => { calls.push([exe, args]); cb(args[0] === 'query' ? err : null, args[0] === 'query' ? out : ''); } }; };
const runOut = (data, kind = 'REG_SZ') => '\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Run\r\n    com.pixelcat.desktop    ' + kind + '    ' + data + '\r\n';
const NEWX = 'C:\\Users\\U\\AppData\\Local\\Programs\\pixel-cat\\Pixel Pet.exe', OLDX = 'C:\\Users\\U\\AppData\\Local\\Programs\\pixel-cat\\Pixel Cat.exe';
const LG = { path: NEWX, args: [] }, APP = { isPackaged: true };
const li = (app, login, m, extra = {}) => loginItem(app, login, 'com.pixelcat.desktop', { platform: 'win32', reg: 'C:\\Windows\\System32\\reg.exe', portable: false, exec: m.exec, ...extra });
test('loginItem: not win32, not packaged or a failed query do nothing', async () => {
  let m = mockExec(runOut('"' + OLDX + '"')); expect(await li(APP, LG, m, { platform: 'darwin' })).toBe(false); expect(m.calls).toEqual([]);
  m = mockExec(runOut('"' + OLDX + '"')); expect(await li({ isPackaged: false }, LG, m)).toBe(false); expect(m.calls).toEqual([]);
  m = mockExec('', new Error('not found')); expect(await li(APP, LG, m)).toBe(false); expect(m.calls.length).toBe(1);
});
test('loginItem: an installed value in the same folder is repointed with reg add (Run value only, absolute reg.exe)', async () => {
  for (const kind of ['REG_SZ', 'REG_EXPAND_SZ']) {
    const m = mockExec(runOut('"' + OLDX + '"', kind)); expect(await li(APP, LG, m)).toBe(true);
    expect(m.calls.length).toBe(2); expect(m.calls.every(([exe]) => exe === 'C:\\Windows\\System32\\reg.exe')).toBe(true);
    expect(m.calls[0][1]).toEqual(['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'com.pixelcat.desktop']);
    expect(m.calls[1][1]).toEqual(['add', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'com.pixelcat.desktop', '/t', 'REG_SZ', '/d', '"' + NEWX + '"', '/f']);
    expect(JSON.stringify(m.calls)).not.toContain('StartupApproved');
  }
  expect(runCommand({ path: NEWX, args: ['--a', '"b c"'] })).toBe('"' + NEWX + '" --a "b c"');
});
test('loginItem: a portable old value is repointed only for a portable run; cross kinds, other folders and current values are left alone', async () => {
  const PORT = 'C:\\Users\\U\\Downloads\\Pixel-Pet-2.0.0-portable.exe', OLDP = 'C:\\Users\\U\\Downloads\\Pixel-Cat-1.8.1-portable.exe';
  let m = mockExec(runOut(OLDP)); expect(await li(APP, { path: PORT, args: [] }, m, { portable: true })).toBe(true); expect(m.calls[1][1][7]).toBe('"' + PORT + '"');
  m = mockExec(runOut(OLDP)); expect(await li(APP, LG, m)).toBe(false); expect(m.calls.length).toBe(1); // installed run, old portable value: no write
  m = mockExec(runOut('"' + OLDX + '"')); expect(await li(APP, { path: PORT, args: [] }, m, { portable: true })).toBe(false); expect(m.calls.length).toBe(1); // portable run, old installed value: no write
  m = mockExec(runOut('"C:\\Other\\Pixel Cat.exe"')); expect(await li(APP, LG, m)).toBe(false); expect(m.calls.length).toBe(1); // another folder
  m = mockExec(runOut('"' + NEWX + '"')); expect(await li(APP, LG, m)).toBe(false); expect(m.calls.length).toBe(1); // already current
  expect(repointable(OLDX, NEWX, false)).toBe(true); expect(repointable(OLDX, NEWX, true)).toBe(false); expect(repointable(OLDP, PORT, true)).toBe(true);
});

// Two displays: a 1920x1080 primary at 100% and a 2560x1440 monitor at 125% to its right (DIP size 2048x1152 at x=1920).
const D1 = { id: 11, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 }, scaleFactor: 1 };
const D2 = { id: 22, bounds: { x: 1920, y: 0, width: 2048, height: 1152 }, workArea: { x: 1920, y: 0, width: 2048, height: 1112 }, scaleFactor: 1.25 };
test('pickDisplay: the saved display wins, a missing or invalid one falls back to the primary, then the first', () => {
  expect(pickDisplay([D1, D2], 22, 11)).toBe(D2); expect(pickDisplay([D1, D2], 11, 11)).toBe(D1);
  expect(pickDisplay([D1], 22, 11)).toBe(D1); // the saved monitor was unplugged
  expect(pickDisplay([D2, D1], null, 11)).toBe(D1); expect(pickDisplay([D1, D2], 'x', 11)).toBe(D1); expect(pickDisplay([D1, D2], 1.5, 11)).toBe(D1);
  expect(pickDisplay([D2], null, 11)).toBe(D2); expect(pickDisplay([], 11, 11)).toBeNull(); expect(pickDisplay(null, 11, 11)).toBeNull();
});
test('pet bounds follow the chosen display: its work area, in DIP, offset by the display origin', () => {
  const wa = (saved) => pickDisplay([D1, D2], saved, 11).workArea;
  expect(wa(null)).toEqual({ x: 0, y: 0, width: 1920, height: 1040 }); expect(wa(22)).toEqual({ x: 1920, y: 0, width: 2048, height: 1112 });
  // an icon at physical x 3000 on the 125% monitor (it starts at physical 1920): DIP x = 1920 + (3000 - 1920) / 1.25 = 2784 -> window-local 864 (the converter subtracts the work area origin)
  expect(1920 + (3000 - 1920) / D2.scaleFactor - wa(22).x).toBe(864);
});
test('screen menu: hidden with one display; labels in physical pixels; the chosen one is checked', () => {
  expect(screenMenu([D1], 11, 11, () => {})).toBeNull(); expect(screenMenu([], 11, 11, () => {})).toBeNull();
  expect(displayLabel(D1, 0, 11)).toBe('Screen 1 (1920x1080, primary)'); expect(displayLabel(D2, 1, 11)).toBe('Screen 2 (2560x1440)');
  let got = null; const m = screenMenu([D1, D2], 22, 11, (id) => { got = id; });
  expect(m.label).toBe('Screen'); expect(m.submenu.map((x) => [x.type, x.checked])).toEqual([['radio', false], ['radio', true]]); m.submenu[0].click(); expect(got).toBe(11);
});
test('applyBounds: sets again when the first result is wrong (mixed scale factors); gives up after one retry', () => {
  const want = D2.workArea;
  const fake = (wrongFirst) => { let b = { x: 0, y: 0, width: 1, height: 1 }, n = 0; return { n: () => n, setBounds: (r) => { n++; b = (wrongFirst && n === 1) || wrongFirst === 'always' ? { ...r, width: r.width + 7 } : { ...r }; }, getBounds: () => b }; };
  let w = fake(false); expect(applyBounds(w, want)).toBe(true); expect(w.n()).toBe(1);
  w = fake(true); expect(applyBounds(w, want)).toBe(true); expect(w.n()).toBe(2);
  w = fake('always'); expect(applyBounds(w, want)).toBe(false); expect(w.n()).toBe(2);
});
test('display.json: round trip; a missing, corrupt or wrong-typed file gives null', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-disp-')), f = path.join(dir, 'display.json');
  expect(loadChoice(f)).toBeNull(); saveChoice(f, 22); expect(loadChoice(f)).toBe(22);
  for (const bad of ['{nope', '[]', '{"displayId":"a"}', '{"displayId":1.5}', 'null', '']) { fs.writeFileSync(f, bad); expect(loadChoice(f)).toBeNull(); }
  saveChoice(path.join(dir, 'no', 'such', 'dir', 'x.json'), 1); // unwritable: no throw
  fs.rmSync(dir, { recursive: true });
});
