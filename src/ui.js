// HUD: stat bars, buttons, toast. Pure DOM, no state of its own besides the toast timer.
export function createUI(h) {
  const $ = (id) => document.getElementById(id);
  const bars = { mood: $('bar-mood'), energy: $('bar-energy'), hunger: $('bar-hunger') };
  const btn = { feed: $('btn-feed'), laser: $('btn-laser'), yarn: $('btn-yarn'), sound: $('btn-sound') };
  const toastEl = $('toast');
  let timer = 0;
  btn.feed.addEventListener('click', h.feed);
  btn.laser.addEventListener('click', h.laser);
  btn.yarn.addEventListener('click', h.yarn);
  btn.sound.addEventListener('click', h.sound);

  const ui = {
    update(stats) {
      for (const k in bars) {
        const v = Math.round(stats[k]), el = bars[k];
        el.style.setProperty('--v', v + '%');
        el.setAttribute('aria-valuenow', v);
        el.classList.toggle('low', v < 20);
      }
    },
    setLaser(on) { btn.laser.setAttribute('aria-pressed', String(on)); },
    setSound(on) {
      btn.sound.setAttribute('aria-pressed', String(on));
      btn.sound.setAttribute('aria-label', on ? 'Sound on. Press to mute (M)' : 'Sound off. Press to turn sound on (M)');
      btn.sound.firstChild.textContent = on ? 'Sound on ' : 'Sound off ';
    },
    toast(msg) {
      toastEl.textContent = msg;
      toastEl.classList.add('show');
      clearTimeout(timer);
      timer = setTimeout(() => toastEl.classList.remove('show'), 1800);
    },
  };
  return ui;
}
