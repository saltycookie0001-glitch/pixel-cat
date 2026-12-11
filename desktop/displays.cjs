// Multi-monitor helpers (pure apart from the tiny file helpers; no electron at load time). Tested in tools/desktop.test.js.
const fs = require('node:fs');

const okId = (v) => Number.isSafeInteger(v);

// The display the pet lives on: the saved one if it is still connected, else the primary, else the first. null only when there is no display.
function pickDisplay(displays, savedId, primaryId) {
  const list = Array.isArray(displays) ? displays : [];
  return list.find((d) => okId(savedId) && d.id === savedId) || list.find((d) => d.id === primaryId) || list[0] || null;
}

// Menu label: "Screen 1 (1920x1080, primary)". Size in physical pixels (DIP size times the scale factor).
function displayLabel(d, index, primaryId) {
  const sf = d.scaleFactor || 1;
  return 'Screen ' + (index + 1) + ' (' + Math.round(d.bounds.width * sf) + 'x' + Math.round(d.bounds.height * sf) + (d.id === primaryId ? ', primary' : '') + ')';
}

// Menu entries for the "Screen" submenu; null with fewer than two displays (the menu item is hidden then).
function screenMenu(displays, chosenId, primaryId, pick) {
  if (!Array.isArray(displays) || displays.length < 2) return null;
  return { label: 'Screen', submenu: displays.map((d, i) => ({ label: displayLabel(d, i, primaryId), type: 'radio', checked: d.id === chosenId, click: () => pick(d.id) })) };
}

const same = (a, b) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
// Windows can place a window wrongly across displays with different scale factors (the size is converted with the wrong monitor's scale):
// set the bounds, read them back, and set again once if they differ. Returns true when the final bounds match.
function applyBounds(win, wanted) {
  win.setBounds(wanted);
  if (same(win.getBounds(), wanted)) return true;
  win.setBounds(wanted);
  return same(win.getBounds(), wanted);
}

// userData/display.json = { displayId }. A missing or corrupt file gives null (the primary display is used).
function loadChoice(file) {
  try { const id = JSON.parse(fs.readFileSync(file, 'utf8')).displayId; return okId(id) ? id : null; } catch { return null; }
}
function saveChoice(file, id) {
  try { fs.writeFileSync(file, JSON.stringify({ displayId: id })); } catch { /* read-only profile: the choice is not remembered */ }
}

module.exports = { pickDisplay, displayLabel, screenMenu, applyBounds, loadChoice, saveChoice };
