// Rename helpers (Pixel Cat -> Pixel Pet, v2.0). The pure parts are unit-tested in tools/pure.test.js. Nothing here requires electron at load time.
const path = require('node:path');
const { execFile } = require('node:child_process');

// The userData folder keeps the OLD name: localStorage (the pets' saves) lives in it, and a new folder name would lose every save.
const OLD_NAME = 'Pixel Cat';
const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const pinnedUserData = (appData) => path.join(appData, OLD_NAME);
const userDataOk = (dir) => path.basename(String(dir)) === OLD_NAME;

// The exe path inside one Run value, from `reg query` output (quoted or not); '' when the value is missing.
function parseRunExe(out, name) {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp('^\\s*' + esc + '\\s+REG_(?:EXPAND_)?SZ\\s+(.*)$', 'mi').exec(String(out));
  if (!m) return '';
  const data = m[1].trim();
  if (data.startsWith('"')) return data.slice(1).split('"')[0];
  return (/^(.*?\.exe)(?:\s|$)/i.exec(data) || [, data])[1];
}
// True when the Run value still points at an old "Pixel Cat" exe that is not the running one.
const staleLogin = (runExe, currentExe) =>
  !!runExe && /^pixel[ -]cat/i.test(path.win32.basename(runExe)) && runExe.toLowerCase() !== String(currentExe).toLowerCase();

// Same install kind only. Installed: the old "Pixel Cat" exe sits in the same folder as the running exe (the NSIS folder name does not change).
// Portable: the old value names a Pixel-Cat-*-portable exe. An installed value is never moved to a portable exe, nor the reverse.
const portableName = (p) => /^pixel-cat-.*portable/i.test(path.win32.basename(p));
function repointable(runExe, currentExe, portable) {
  if (!staleLogin(runExe, currentExe)) return false;
  return portable ? portableName(runExe) : !portableName(runExe) && path.win32.dirname(runExe).toLowerCase() === path.win32.dirname(String(currentExe)).toLowerCase();
}
// The Run value text Electron writes: the quoted exe path, then each arg after a space (checked against Electron 45 output, no trailing space).
const runCommand = (login) => '"' + login.path + '"' + (login.args || []).map((a) => ' ' + a).join('');
const regExe = () => path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe');

// Windows, packaged only: if "Start with Windows" was set by Pixel Cat (the old exe name), point it at this exe. Only the Run value is written
// (reg add), never StartupApproved, so a startup the user turned off in Task Manager stays off. Idempotent: after the rewrite the value names
// "Pixel Pet" and no longer matches. The Run value name is the AppUserModelId (Electron default; see app.setLoginItemSettings docs).
// d: test hooks { platform, exec, portable, reg }. Resolves true when it rewrote. Errors are logged and swallowed.
function loginItem(app, login, aumid, d = {}) {
  if ((d.platform || process.platform) !== 'win32' || !app.isPackaged) return Promise.resolve(false);
  const exec = d.exec || execFile, reg = d.reg || regExe(), portable = d.portable ?? !!process.env.PORTABLE_EXECUTABLE_FILE, opt = { windowsHide: true, timeout: 5000 };
  return new Promise((resolve) => {
    try {
      exec(reg, ['query', RUN_KEY, '/v', aumid], opt, (err, stdout) => {
        try {
          if (err) return resolve(false); // no value: nothing to migrate
          const exe = parseRunExe(stdout, aumid);
          if (!repointable(exe, login.path, portable)) return resolve(false);
          exec(reg, ['add', RUN_KEY, '/v', aumid, '/t', 'REG_SZ', '/d', runCommand(login), '/f'], opt, (e2) => {
            console.log(e2 ? '[migrate] login item write failed: ' + e2.message : '[migrate] login item moved from ' + exe + ' to ' + login.path);
            resolve(!e2);
          });
        } catch (e) { console.log('[migrate] login item failed:', e && e.message); resolve(false); }
      });
    } catch (e) { console.log('[migrate] login item failed:', e && e.message); resolve(false); }
  });
}

module.exports = { OLD_NAME, pinnedUserData, userDataOk, parseRunExe, staleLogin, repointable, runCommand, loginItem };
