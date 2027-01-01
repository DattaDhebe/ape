import { screens } from './screens.mjs';

const panel = document.getElementById('panels');
const grid = document.getElementById('language-grid');
const result = document.getElementById('language-result');
const names = { original: 'Original', dispatch: 'Dispatch', parcel: 'Parcel' };
const languages = ['English', 'Spanish', 'French'];
const total = series => series.reduce((sum, n) => sum + n, 0);
function show(key) {
  const data = screens[key];
  const current = data[key];
  for (const button of panel.children) button.setAttribute('aria-pressed', button.dataset.panel === key);
  const missing = languages.filter((_, i) => current[i] < 2);
  result.textContent = names[key] + ' matched ' + total(current) + ' of 12, up from ' +
    total(data.original) + ' with the original selector. ' + missing.join(' and ') + ' fell short.';
  grid.replaceChildren();
  for (const [i, language] of languages.entries()) {
    const column = document.createElement('div');
    const title = document.createElement('h3');
    const caption = document.createElement('small');
    title.textContent = language;
    const short = current[i] < 2;
    if (short) title.className = 'short';
    caption.textContent = names[key] + (short ? ' missed minimum' : ' met minimum');
    title.append(caption);
    column.append(title);
    for (const [name, values] of Object.entries(data)) {
      const line = document.createElement('div');
      line.className = 'matches' + (name === key ? ' current' : '');
      const track = document.createElement('span');
      track.setAttribute('aria-hidden', 'true');
      for (let j = 0; j < 4; j++) {
        const mark = document.createElement('i');
        if (j < values[i]) mark.className = 'filled';
        track.append(mark);
      }
      line.append(names[name], track, values[i] + '/4');
      column.append(line);
    }
    grid.append(column);
  }
}
for (const button of panel.children) button.onclick = () => show(button.dataset.panel);
show('parcel');
