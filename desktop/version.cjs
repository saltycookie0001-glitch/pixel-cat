// Version compare for the update check (pure, no electron). A prerelease is OLDER than the same numbers without it: 2.0.0-beta.1 < 2.0.0.
// Prerelease parts compare per dot-separated identifier: numbers numerically, numbers before words, fewer parts first (semver rules).
function parse(v) {
  const s = String(v).replace(/^v/, ''), i = s.indexOf('-');
  const core = (i < 0 ? s : s.slice(0, i)).split('.').map((n) => parseInt(n, 10) || 0);
  return { core, pre: i < 0 || i === s.length - 1 ? null : s.slice(i + 1).split('.') };
}
function cmpId(a, b) {
  const x = /^\d+$/.test(a), y = /^\d+$/.test(b);
  if (x && y) return Math.sign(Number(a) - Number(b));
  if (x !== y) return x ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}
// True when version a is newer than b.
function newer(a, b) {
  const x = parse(a), y = parse(b);
  for (let i = 0; i < 3; i++) if ((x.core[i] || 0) !== (y.core[i] || 0)) return (x.core[i] || 0) > (y.core[i] || 0);
  if (!x.pre || !y.pre) return !x.pre && !!y.pre; // release beats prerelease; two releases are equal
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    if (x.pre[i] === undefined) return false; // fewer parts is older
    if (y.pre[i] === undefined) return true;
    const c = cmpId(x.pre[i], y.pre[i]);
    if (c) return c > 0;
  }
  return false;
}
module.exports = { newer };
