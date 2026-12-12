// Pure helpers for the stats window and tray tooltip: validate the life fields of the renderer's state message, and build the text.
const TIERS = ['Shy', 'Friendly', 'Close', 'Bonded'],  KIND = /^[a-z]{1,12}$/;
const int = (v) => (Number.isInteger(v) ? Math.min(1e6, Math.max(0, v)) : 0);

// From an untrusted state message: { tier, gifts, streak, kinds } with safe defaults.
function cleanLife(s) {
  s = s && typeof s === 'object' ? s : {};
  const k = s.kinds && typeof s.kinds === 'object' && !Array.isArray(s.kinds) ? s.kinds : {};
  return {
    tier: TIERS.includes(s.tier) ? s.tier : '', gifts: int(s.gifts), streak: int(s.streak),
    kinds: Object.fromEntries(Object.keys(k).filter((n) => KIND.test(n)).slice(0, 16).map((n) => [n, int(k[n])])),
  };
}
const r = (v) => Math.round(v);
const statsLine = (s) => 'Mood ' + r(s.mood) + '  Energy ' + r(s.energy) + '  Fed ' + r(s.hunger);
// The text under the title of the stats window.
function statsDetail(s) {
  const kinds = Object.entries(s.kinds || {}).filter(([, n]) => n > 0).map(([k, n]) => k + ' ' + n).join(', ');
  return [statsLine(s),
    s.tier ? 'Bond: ' + s.tier : '',
    s.streak ? 'Streak: ' + s.streak + (s.streak === 1 ? ' day' : ' days') : '',
    'Gifts: ' + (s.gifts || 0) + (kinds ? ' (' + kinds + ')' : '')].filter(Boolean).join('\n');
}
const tooltip = (name, s) => 'Pixel Pet' + name + ': ' + statsLine(s) + (s.tier ? ' | ' + s.tier : '');
module.exports = { cleanLife, statsDetail, statsLine, tooltip };
