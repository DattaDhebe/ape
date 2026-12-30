(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const arms = { baseline: 'Original', installed: 'Installed', recurring: 'Recurring' };
  const number = n => n.toLocaleString('en-US');
  const money = n => n === null ? 'Undefined' : '$' + n.toFixed(7);
  const change = n => n === null ? 'No comparable cost' : Math.abs(n) < 1e-8 ? 'Same cost' :
    (100 * Math.abs(n)).toFixed(2) + '% ' + (n > 0 ? 'less' : 'more');
  const el = (tag, text, style) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (style) node.className = style;
    return node;
  };
  function draw() {
    const view = window.apeRecurring.find(row => ['agent', 'workload', 'language', 'round']
      .every(key => String(row[key]) === $(key).value));
    const { workload, language, attempts, setups, pairs, decision } = view;
    const full = $('rate').value === 'full';
    const price = a => full ? a.full : a.costPerSuccess;
    const saving = p => full ? p.full : p.savings;
    const scale = Math.max(...setups.map(v => price(v) ?? 0));
    const total = attempts + (attempts === 1 ? ' attempt' : ' attempts') + ' per setup';
    $('status').textContent = total + ' · Estimated USD per correct answer · ' +
      change(saving(pairs[0])) + ' with recurring vs original';
    const charts = $('charts');
    charts.replaceChildren();
    for (const [i, key] of Object.keys(arms).entries()) {
      const a = setups[i], amount = price(a), text = money(amount);
      const block = el('div', undefined, 'measure ' + key);
      const heading = el('div', undefined, 'bar');
      heading.append(el('strong', arms[key]), el('strong', text));
      const bar = el('progress');
      bar.max = scale || 1;
      bar.value = amount ?? 0;
      bar.setAttribute('aria-label', arms[key] + ' estimated cost per success');
      bar.setAttribute('aria-valuetext', text);
      if (amount === null) bar.setAttribute('data-unpriced', '');
      const details = el('div', undefined, 'bar');
      details.append(el('span', a.first + ' / ' + attempts + ' correct on first try'));
      const pair = pairs.find(p => p.left === 'baseline' && p.right === key);
      if (pair) {
        const n = saving(pair);
        details.append(el('span', change(n) + ' vs original', !n ? '' : n > 0 ? 'lower' : 'higher'));
      }
      block.append(heading, bar, details);
      charts.append(block);
    }
    const [primary, , effect] = pairs;
    const delta = primary.gained.length + ' gained, ' + primary.lost.length + ' lost versus original. ';
    const focus = language === 'all' ? 'Both rounds and prices · ' + decision + '.' :
      'This language slice is descriptive. Select all languages to see the workload decision.';
    $('note').textContent = delta + 'Recurring vs installed · ' + change(saving(effect)) + '. ' + focus;
    $('scope').textContent = ['code', 'writing'].includes(workload) ?
      'These requests kept the standard role. Variations can reflect the installed rule, previous cache use or run-to-run differences.' :
      'The recurring setup shortened ' + setups[2].changes + ' of ' + attempts + ' requests. ' +
      (language === 'all' || language === 'en' ? 'A changed English requirement kept the standard role.' :
        'Each language uses a different workflow.');
    $('matches').replaceChildren(...pairs.map(p => {
      const list = values => values.map(v => v.replace('/', ' in round ')).join(', ') || 'none';
      const item = el('p');
      item.append(el('strong', arms[p.left] + ' → ' + arms[p.right]), el('br'),
        'Gained · ' + list(p.gained), el('br'), 'Lost · ' + list(p.lost));
      return item;
    }));
    const rows = { first: 'First passes', changes: 'Shorter roles', input: 'Fresh input',
      cacheRead: 'Cache reads', cacheWrite: 'Cache writes', output: 'Output', tokens: 'Total tokens' };
    $('totals').replaceChildren(...Object.entries(rows).map(([key, label]) => {
      const tr = el('tr');
      const th = el('th', label);
      th.scope = 'row';
      tr.append(th, ...setups.map(a => el('td', number(a[key]))));
      return tr;
    }));
  }
  function example() {
    const task = window.apePublicTasks.find(t => t.id === $('task').value);
    $('path').textContent = task.approved ? 'Exact approved request · Shorter role in the recurring setup' :
      'Outside the approved set · Standard role in all setups';
    $('instruction').textContent = task.instruction;
    $('record').textContent = task.data;
    $('instruction').lang = $('record').lang = task.language;
    $('answer').textContent = task.check;
    $('example-label').textContent = $('agent').selectedOptions[0].textContent + ' · First-attempt outcomes';
    const rounds = Number($('round').value) ? [Number($('round').value)] : [1, 2];
    $('outcomes').replaceChildren(...rounds.map(round => {
      const tr = el('tr');
      const th = el('th', round);
      th.scope = 'row';
      tr.append(th);
      for (const arm of Object.keys(arms)) {
        const grade = task.grades.find(g => g.agent === $('agent').value && g.arm === arm && g.repeat === round);
        tr.append(el('td', grade.pass ? 'Pass' : 'Fail', grade.pass ? 'lower' : 'higher'));
      }
      return tr;
    }));
  }
  function taskOptions() {
    const languages = { en: 'English', es: 'Spanish', ja: 'Japanese' };
    const prior = $('task').value;
    const options = window.apePublicTasks.filter(t => t.workload === $('workload').value &&
      ($('language').value === 'all' || t.language === $('language').value));
    $('task').replaceChildren(...options.map(t => new Option(languages[t.language] + ' · ' + t.id, t.id)));
    if (options.some(o => o.id === prior)) $('task').value = prior;
    example();
  }
  $('task').addEventListener('change', example);
  for (const control of document.querySelectorAll('.filters select')) control.addEventListener('change', () => {
    draw();
    taskOptions();
  });
  taskOptions();
  draw();
})();
