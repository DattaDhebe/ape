'use strict';

const labels = { project: 'Original', english: 'English', translated: 'Translated' };
const names = { es: ['Spanish', 'Español'], hi: ['Hindi', 'हिन्दी'], ja: ['Japanese', '日本語'] };
const money = usd => usd === null ? '—' : '$' + usd.toFixed(5);
const count = n => n.toLocaleString('en-US');
const known = (arm, price) => (arm.missing ? '≥' : '') + money(arm[price] ??
  (price === 'full' ? arm.knownFull : arm.knownDiscounted));
const per = (arm, price) => arm[price] !== null && arm.passes ? arm[price] / arm.passes : null;

function change(before, after) {
  if (!before || after === null) return 'No cost comparison';
  const delta = Math.abs(after / before - 1) * 100;
  if (delta < 1e-9) return 'Same cost per success';
  return (delta < 0.05 ? '<0.1' : delta.toFixed(1)) + '% ' +
    (after < before ? 'lower' : 'higher') + ' cost per success';
}

function describe(row, pair, price) {
  const c = row.contrasts[pair];
  const arms = [row[c.from], row[c.to]];
  const values = arms.map(a => per(a, price));
  const stats = [
    ['First pass', ...arms.map(a => a.passes + '/' + a.attempts)],
    ['Tokens', ...arms.map(a => (a.missing ? '≥' : '') + count(a.tokens))],
    ['Total cost', ...arms.map(a => known(a, price))],
    ['Per success', ...values.map(money)],
  ];
  const more = [
    ['Model calls', 'calls'], ['New input', 'input'], ['Cache reads', 'cacheRead'],
    ['Cache writes', 'cacheWrite'], ['Output', 'output'], ['Source seen', 'consulted'],
    ['Working fixes', 'working'], ['Test reports', 'tests'], ['Reports seen', 'seen'],
    ['Client exits', 'exits'], ['Limits hit', 'limits'], ['Usage gaps', 'missing'],
  ].map(([name, key]) => [name, ...arms.map(t => count(t[key]))]);
  const lostFixes = c.lostWorking ? ' · ' + c.lostWorking +
    (c.lostWorking === 1 ? ' working fix lost' : ' working fixes lost') : '';
  const status = row.singleRound ? 'One matched round. Inconclusive.' :
    row.interrupted
    ? (arms.some(a => a.missing) ? 'Usage missing. Totals show minimums.' : 'Missing usage elsewhere for this agent and language.')
    : c.target ? (c.stretchTarget ? 'Met the 50% stretch goal' : 'Met the 30% target') :
      '30% target unproven';
  return { headers: [labels[c.from], labels[c.to]], stats, more, arms, status,
    headline: change(...values), caution: values[0] !== null && values[1] !== null && values[1] > values[0],
    flips: c.gained + ' gained · ' + c.lost + ' lost' + lostFixes, losses: c.lost || c.lostWorking };
}

function mount(doc, data) {
  const get = id => doc.getElementById(id);
  const element = (tag, content, css) => {
    const item = doc.createElement(tag);
    if (content !== undefined) item.textContent = content;
    if (css) item.className = css;
    return item;
  };

  function table(name, title, report, stats) {
    const grid = element('table');
    grid.setAttribute('aria-label', name + ' ' + title);
    const head = element('thead'), body = element('tbody'), headings = element('tr');
    for (const label of [title, ...report.headers]) {
      const col = element('th', label);
      col.scope = 'col';
      headings.append(col);
    }
    head.append(headings);
    for (const [metric, ...values] of stats) {
      const line = element('tr'), heading = element('th', metric);
      heading.scope = 'row';
      line.append(heading);
      values.forEach((value, i) => {
        const cell = element('td', value);
        if (metric === 'First pass') {
          const bar = element('progress');
          bar.setAttribute('aria-hidden', 'true');
          bar.max = report.arms[i].attempts;
          bar.value = report.arms[i].passes;
          cell.append(bar);
        }
        line.append(cell);
      });
      body.append(line);
    }
    grid.append(head, body);
    return grid;
  }

  function render() {
    const rows = data.rows.filter(r => r.agent === get('agent').value &&
      r.workload === get('workload').value && r.repeat === Number(get('repeat').value));
    const cards = Object.entries(names).map(([language, [name, native]]) => {
      const row = rows.find(r => r.language === language);
      const article = element('article'), title = element('h3', name + ' ');
      const translated = element('span', native);
      translated.lang = language;
      title.append(translated);
      if (!row) {
        article.append(title, element('p', 'Comparison unavailable', 'warning'),
          element('p', language === 'hi' && get('agent').value === 'claude' ?
            'Both runs stopped before Claude Code could finish all three setups.' :
            'No complete second round. Select the first round to compare the available results.'));
        return article;
      }
      const report = describe(row, Number(get('pair').value), get('price').value);
      const details = element('details');
      details.append(element('summary', 'Usage and checks'), table(name, 'Details', report, report.more));
      article.append(title, element('p', report.headline, report.caution ? 'warning' : 'delta'),
        table(name, 'Measure', report, report.stats),
        element('p', report.flips, report.losses ? 'loss' : 'flips'),
        element('p', report.status, 'decision'), details);
      return article;
    });
    get('cards').replaceChildren(...cards);
    const filters = ['agent', 'workload', 'repeat', 'pair', 'price'].map(id => get(id).selectedOptions[0].textContent);
    filters[2] += get('repeat').value === '0' ? ' rounds' : ' round';
    get('selection').textContent = filters.join(' · ') + ' · ' + rows.length +
      (rows.length === 1 ? ' language available' : ' languages available');
  }

  function guide() {
    const language = get('locale').value;
    get('native').lang = get('translation').lang = language;
    get('native').textContent = names[language][1];
    get('translation').textContent = data.guides[language];
  }

  for (const id of ['agent', 'workload', 'repeat', 'pair', 'price']) get(id).addEventListener('change', render);
  get('original').textContent = data.guides.en;
  get('locale').addEventListener('change', guide);
  guide();
  render();
}

if (typeof module === 'object') module.exports = { change, describe, mount };
else mount(document, globalThis.APE_LANGUAGES);
