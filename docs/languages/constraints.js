'use strict';

const languages = {
  en: ['English'], ar: ['Arabic', 'العربية'], fr: ['French', 'Français'],
  'zh-Hans': ['Simplified Chinese', '简体中文'], sw: ['Swahili', 'Kiswahili'],
  'pt-BR': ['Brazilian Portuguese', 'Português do Brasil'],
};

const usd = amount => amount === null ? '—' : '$' + amount.toFixed(6);
const perPass = (arm, price) => arm.passes ? arm[price] / arm.passes : null;

function change(before, after) {
  if (!before || after === null) return 'No cost comparison';
  const difference = Math.abs(after / before - 1) * 100;
  if (difference < 1e-9) return 'Same cost per success';
  const percent = difference < 0.05 ? '<0.1' : difference.toFixed(1);
  return percent + '% ' + (after < before ? 'lower' : 'higher') + ' cost per success';
}

function describe(row, price, pooled) {
  const arms = [row.baseline, row.optimized];
  const costs = arms.map(arm => perPass(arm, price));
  const count = key => arms.map(arm => arm[key].toLocaleString('en-US'));
  const stats = [
    ['First pass', ...arms.map(a => a.passes + '/' + a.attempts)],
    ['Tokens', ...count('tokens')],
    ['Est. spend', ...arms.map(a => usd(a[price]))],
    ['Per success', ...costs.map(usd)],
  ];
  const details = [
    ['New input', 'input'], ['Cache reads', 'cacheRead'], ['Cache writes', 'cacheWrite'],
    ['Output', 'output'], ['Limit hit', 'limit'], ['Incomplete', 'incomplete'],
    ['Invalid reply', 'invalid'], ['Client exit', 'exit'],
  ].map(([name, key]) => [name, ...count(key)]);
  return {
    arms, stats, details,
    headline: change(...costs),
    increased: costs.every(n => n !== null) && costs[1] > costs[0],
    flips: row.gained + ' gained · ' + row.lost + ' lost',
    decision: pooled?.task === 'all' ? pooled.qualified + ' of 2 tasks met the 30% target' :
      pooled?.target ? (pooled.stretch ? 'Met the 50% stretch goal' : 'Met the 30% target') :
      '30% target unproven',
  };
}

// Sum counts and spend before calculating a rate. Only the individual tasks
// have a target decision. Never add the pooled row to the separate rounds.
function totals(rows, side) {
  return Object.fromEntries(Object.keys(rows[0][side]).map(key =>
    [key, rows.reduce((sum, row) => sum + row[side][key], 0)]));
}

function select(rows, agent, task, repeat) {
  const matches = rows.filter(r => r.agent === agent && r.repeat === repeat);
  if (task !== 'all') return matches.filter(r => r.task === task);
  const combined = [];
  for (const language of Object.keys(languages)) {
    const pair = matches.filter(r => r.language === language);
    if (pair.length !== 2 || !['classification', 'extraction'].every(t => pair.some(r => r.task === t))) continue;
    combined.push({
      agent, task, language, repeat, qualified: pair.filter(r => r.target).length,
      gained: pair[0].gained + pair[1].gained, lost: pair[0].lost + pair[1].lost,
      baseline: totals(pair, 'baseline'), optimized: totals(pair, 'optimized'),
    });
  }
  return combined;
}

function overall(slices, price) {
  if (slices.length !== 6 || new Set(slices.map(r => r.language)).size !== 6) return [];
  const sum = (side, key) => slices.reduce((n, r) => n + r[side][key], 0);
  const format = fn => ['baseline', 'optimized'].map(fn).join(' → ');
  return [
    ['First passes', format(a => sum(a, 'passes') + '/' + sum(a, 'attempts'))],
    ['Total tokens', format(a => sum(a, 'tokens').toLocaleString('en-US'))],
    ['Estimated spend', format(a => usd(sum(a, price)))],
    ['Cost per success', format(a => usd(sum(a, 'passes') ? sum(a, price) / sum(a, 'passes') : null))],
  ];
}

function mount(doc, rows) {
  const get = id => doc.getElementById(id);
  const make = (tag, value, style) => {
    const node = doc.createElement(tag);
    if (value !== undefined) node.textContent = value;
    if (style) node.className = style;
    return node;
  };
  const controls = ['agent', 'task', 'repeat', 'price'].map(get);

  function table(name, title, measures, arms) {
    const grid = make('table');
    grid.setAttribute('aria-label', name + ' ' + title);
    const head = make('thead'), heading = make('tr'), body = make('tbody');
    for (const label of [title, 'Plain', 'Constrained']) {
      const cell = make('th', label);
      cell.scope = 'col';
      heading.append(cell);
    }
    head.append(heading);
    for (const [measure, ...values] of measures) {
      const line = make('tr'), title = make('th', measure);
      title.scope = 'row';
      line.append(title);
      values.forEach((value, i) => {
        const cell = make('td', value);
        if (measure === 'First pass') {
          const bar = make('progress');
          bar.setAttribute('aria-hidden', 'true');
          bar.max = arms[i].attempts;
          bar.value = arms[i].passes;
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
    const [agent, task, repeat, price] = controls.map(c => c.value);
    const selected = select(rows, agent, task, Number(repeat));
    const pooled = repeat === '0' ? selected : select(rows, agent, task, 0);
    const stats = overall(selected, price);
    const summary = get('overall');
    summary.hidden = !stats.length;
    summary.replaceChildren(...stats.map(([name, value]) => {
      const pair = make('div');
      pair.append(make('span', name), make('strong', value));
      return pair;
    }));
    const cards = Object.entries(languages).map(([language, [name, native]]) => {
      const article = make('article'), heading = make('h3', name);
      article.dataset.language = language;
      heading.id = 'heading-' + language;
      article.setAttribute('aria-labelledby', heading.id);
      if (native) {
        const label = make('bdi', native);
        label.lang = language;
        heading.append(label);
      }
      article.append(heading);
      const row = selected.find(r => r.language === language);
      if (!row) {
        article.append(make('p', 'Comparison unavailable', 'warning'));
        return article;
      }
      const report = describe(row, price, pooled.find(r => r.language === language));
      const details = make('details');
      details.id = 'details-' + language;
      details.open = get(details.id)?.open ?? false;
      details.append(make('summary', 'Token and failure details'), table(name, 'Details', report.details, report.arms));
      article.append(
        make('p', report.headline, report.increased ? 'delta warning' : 'delta'),
        table(name, 'Measure', report.stats, report.arms),
        make('p', report.flips, row.lost ? 'flips warning' : 'flips'),
        make('p', report.decision, 'decision'), details,
      );
      return article;
    });
    get('cards').replaceChildren(...cards);
    get('selection').textContent = controls.map(c => c.selectedOptions[0].textContent).join(' · ') +
      ' · Six languages combined · Plain → Constrained';
    if (stats.length) {
      const costs = ['baseline', 'optimized'].map(side => perPass(totals(selected, side), price));
      get('selection').append(make('strong', change(...costs), costs[1] > costs[0] ? 'warning' : ''));
    }
  }

  if (!Array.isArray(rows) || !rows.length) {
    get('selection').textContent = 'Local data unavailable. Download the results or open the study report.';
    for (const control of controls) control.disabled = true;
    return;
  }
  for (const control of controls) control.addEventListener('change', render);
  render();
}

if (typeof module === 'object') module.exports = { change, describe, mount, overall, select };
else mount(document, globalThis.APE_CONSTRAINTS);
