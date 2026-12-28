(() => {
  'use strict';
  const afterEdit = typeof afterEditStudy !== 'undefined';
  if (typeof comparison !== 'function') return;
  if (!afterEdit && (typeof suiteFeedback === 'undefined' || typeof extraClients === 'undefined')) return;
  const mainStudy = afterEdit ? afterEditStudy : suiteFeedback;
  const byId = id => document.getElementById(id);
  const filters = byId('filters');
  const selects = [...filters.querySelectorAll('select')];
  const picks = [...document.querySelectorAll('[data-agent]')];
  const allWorkloads = [...byId('workload').options];
  const allSetups = [...byId('versus').options];
  let short = false;
  let study;
  const names = afterEdit ?
    { baseline: 'Original', counts: 'Reminder only', optimized: 'Reminder + reporter' } :
    { baseline: 'Original', counts: 'Guide only', optimized: 'Guide + reporter' };
  const setups = afterEdit ? {
    'baseline-counts': 'Only the reminder changes. Each requested check runs both test suites.',
    'baseline-optimized': 'Add the reminder and the APE reporter, which runs the extra suite after the focused tests pass.',
    'counts-optimized': 'Keep the reminder and add the APE reporter. The agent still has to request a check.',
  } : {
    'baseline-optimized': 'Compare the original project with the APE coding guide and staged test reports.',
    'baseline-counts': 'Only the coding guide changes. Both setups return the same style of test report.',
    'counts-optimized': 'Keep the coding guide and change how the tests run and how the agent sees the results.',
  };
  const number = n => n.toLocaleString('en-US');
  const usd = n => '$' + (Math.round(n * 1e6) / 1e6).toFixed(6);
  const percentage = n => (100 * n).toFixed(1) + '%';
  const relative = saving => Math.abs(saving) < 1e-10 ? 'No change' :
    (Math.abs(saving) < .0005 ? '<0.1%' : percentage(Math.abs(saving))) + (saving > 0 ? ' lower' : ' higher');
  const label = id => byId(id).selectedOptions[0].textContent;
  const count = (n, singular, plural = singular + 's') => number(n) + ' ' + (n === 1 ? singular : plural);
  const minimum = (row, value) => row.unknown ? '≥' + value : value;
  const per = row => row.costPerSuccess == null ? 'Undefined' : usd(row.costPerSuccess);
  const element = (tag, value, className) => {
    const el = document.createElement(tag);
    if (value !== undefined) el.textContent = value;
    if (className) el.className = className;
    return el;
  };

  function readOptions() {
    const [before, after] = byId('versus').value.split('-');
    return { before, after, agent: byId('client').value, price: byId('price').value,
      workload: byId('workload').value || undefined, language: byId('language').value || undefined,
      repeat: Number(byId('round').value) || undefined };
  }

  // A missing bill and a zero-success run both leave cost per success
  // undefined. An interrupted sibling project can also disturb cache reuse.
  function outcome(view) {
    const { before: a, after: b, savings, lost, gained, interrupted } = view;
    const warnings = [];
    const gaps = a.unknown + b.unknown;
    if (gaps) warnings.push('Some usage is missing. ≥ marks a known minimum.');
    if (interrupted) warnings.push('An interruption in the selected rounds may have affected cache reuse, even on other tasks.');
    if (!a.first || !b.first) warnings.push('A setup with no correct deliveries has no defined cost per success.');
    if (view.inconclusive && !warnings.length) warnings.push('One round had no defined comparison or the rounds disagreed on the target. Check each round below.');
    if (b.executable < a.executable) warnings.push('Fewer saved repairs passed independent tests.');
    const change = savings == null ? 'Cost per success is undefined' : Math.abs(savings) < 1e-10 ?
      'Estimated cost per success was unchanged' : relative(savings) + ' estimated cost per success';
    byId('headline').textContent = (view.inconclusive ? 'Inconclusive · ' : '') + change;
    byId('matched').textContent = label('client') + ' · ' + count(a.attempts, 'matched pair') + ' · ' +
      count(gained, 'pass gained', 'passes gained') + ' · ' + count(lost, 'pass lost', 'passes lost') + '.';
    if (afterEdit) {
      const pair = key => [a, b].map(r => minimum(r, number(r[key]))).join(' → ');
      byId('reminders').textContent = 'Reminders received ' + pair('reminders') +
        ' · Sessions with a reminder ' + pair('reminded') + ' of ' + number(a.attempts) + '.';
    }
    byId('caution').textContent = warnings.join(' ');
    byId('caution').hidden = !warnings.length;
    byId('outcome').toggleAttribute('data-warning', !!warnings.length || !!lost || savings < 0);
  }

  function track(name, text, value, max, after) {
    const row = element('div', undefined, after ? 'track after' : 'track');
    const key = element('div', undefined, 'bar');
    key.append(element('span', name), element('b', text));
    row.append(key);
    if (value != null && max > 0) {
      const bar = element('progress');
      bar.max = max;
      bar.value = value;
      // The same value is stated with its label immediately above.
      bar.setAttribute('aria-hidden', 'true');
      row.append(bar);
    }
    return row;
  }

  function delta(shift, points = false) {
    if (shift == null) return element('span', 'Undefined', 'change');
    if (Math.abs(shift) < 1e-10) return element('span', 'No change', 'change');
    const magnitude = Math.abs(shift) < .0005 ? '<0.1' : (100 * Math.abs(shift)).toFixed(1);
    const change = points ? magnitude + ' pp' : magnitude + '%';
    const word = points ? (shift > 0 ? ' higher' : ' lower') : (shift > 0 ? ' lower' : ' higher');
    return element('span', change + word, 'change ' + (shift > 0 ? 'gain' : 'loss'));
  }

  function metrics({ before: a, after: b, savings }, titles) {
    const reduction = key => a.unknown || b.unknown || !a[key] ? null : 1 - b[key] / a[key];
    const cards = [
      ['First-pass accuracy', 'first', r => r.first + '/' + r.attempts + ' · ' + percentage(r.first / r.attempts),
        delta(b.first / b.attempts - a.first / a.attempts, true), a.attempts],
      ['Cost per success', 'costPerSuccess', per, delta(savings)],
      ['Total tokens', 'tokens', r => minimum(r, number(r.tokens)), delta(reduction('tokens'))],
      ['Estimated spend', 'knownCost', r => minimum(r, usd(r.knownCost)), delta(reduction('knownCost'))],
    ].map(([title, key, format, badge, scale]) => {
      const card = element('article');
      const head = element('div', undefined, 'bar');
      head.append(element('h3', title), badge);
      card.append(head);
      const comparable = key === 'first' || (!a.unknown && !b.unknown && a[key] != null && b[key] != null);
      const max = comparable ? (scale ?? Math.max(a[key], b[key])) : 0;
      [a, b].forEach((r, i) => card.append(track(titles[i], format(r), r[key], max, i)));
      return card;
    });
    byId('metrics').replaceChildren(...cards);
  }

  function header(labels) {
    const head = element('thead');
    const line = head.insertRow();
    for (const name of labels) {
      const cell = element('th', name);
      cell.scope = 'col';
      line.append(cell);
    }
    return head;
  }
  function addRow(body, title) {
    const row = body.insertRow();
    const cell = element('th', title);
    cell.scope = 'row';
    row.append(cell);
    return row;
  }

  function ledger({ before, after }, titles, options) {
    const body = element('tbody');
    const fields = [
      ['Correct on first attempt', 'first'], ['Eventually correct', 'success'],
      ['Model calls', 'calls', true], ['Fresh input tokens', 'input', true],
      ['Cache read tokens', 'cacheRead', true], ['Cache write tokens', 'cacheWrite', true],
      ['Output tokens', 'output', true], ['Successful reads and searches', 'modelReads', true],
      ...(afterEdit ? [['Reminders received', 'reminders', true], ['Sessions with a reminder', 'reminded', true]] : []),
      ['Checks run', 'checks', true],
      ['Extra suites run', 'extraSuites', true], ['Reports received', 'receivedChecks', true],
      ['Report bytes returned', 'reportBytes', true], ['Call limits reached', 'limits'],
      ['Failed exits', 'exits'], ['Calls missing usage', 'unknown'],
    ];
    for (let [name, key, metered] of fields) {
      if (short && ['modelReads', 'checks', 'extraSuites', 'receivedChecks', 'reportBytes', 'unknown'].includes(key)) continue;
      if (short && key === 'limits') name = 'Output limits reached';
      if (short && key === 'exits') name = 'Delivery failures';
      const row = addRow(body, name);
      for (const r of [before, after]) {
        const value = number(r[key]);
        row.insertCell().textContent = metered ? minimum(r, value) : value;
      }
    }
    byId('ledger').replaceChildren(header(['Measure', ...titles]), body);
    const r = study.rates;
    const rate = value => '$' + value.toFixed(2);
    byId('rates').textContent = 'Per million tokens, fresh input costs ' + rate(r.input) +
      ' and output costs ' + rate(r.output) + '. ' + (options.price === 'full' ?
        'Cache reads and writes both use the fresh input price.' :
        'Cache reads cost ' + rate(r.cacheRead) + ' and writes cost ' + rate(r.cacheWrite) + '.') +
      (short ? ' These calls had no cache reads or writes.' : '');
  }

  function breakdown(options, titles) {
    byId('selection').textContent = label('client') + ' · ' + titles.join(' → ') +
      ' · ' + label('language') + ' · ' + label('price') + '. Highlighted rows show your active filters.';
    // Each table varies one filter while preserving the remaining selection.
    const tables = [['workload', 'workload', 'Workload', label('round')],
      ['round', 'repeat', 'Round', label('workload')]].map(([id, field, heading, fixed]) => {
      const table = element('table');
      table.append(element('caption', heading + ' · ' + fixed));
      const body = element('tbody');
      for (const option of byId(id).options) {
        const value = option.value ? (id === 'round' ? Number(option.value) : option.value) : undefined;
        const result = comparison(study, { ...options, [field]: value });
        const { before: a, after: b, savings, gained, lost, inconclusive } = result;
        const row = addRow(body, option.textContent);
        if (options[field] === value) row.setAttribute('aria-current', 'true');
        const passes = row.insertCell();
        passes.dataset.title = 'First passes';
        passes.append(element('strong', a.first + ' → ' + b.first + ' of ' + a.attempts),
          element('small', gained + ' gained · ' + lost + ' lost'));
        const cost = row.insertCell();
        cost.dataset.title = 'Cost per success';
        cost.append(element('span', per(a) + ' → ' + per(b)));
        if (inconclusive) cost.append(element('small', 'Inconclusive'));
        const change = row.insertCell();
        change.textContent = savings == null ? 'Undefined' : relative(savings);
        if (savings && !inconclusive) change.className = savings > 0 ? 'fall' : 'rise';
      }
      table.append(header([heading, 'First passes', 'Cost per success', 'Cost change']), body);
      return table;
    });
    byId('breakdown').replaceChildren(...tables);
  }

  function repairs({ before, after }, titles) {
    byId('repairs').hidden = !before.repairs;
    if (!before.repairs) return;
    byId('repair-note').textContent = count(before.repairs, 'repair attempt') +
      ' per setup. Each step adds a requirement. Only confirmed outcomes count.';
    const groups = [before, after].map((r, i) => {
      const block = element('article', undefined, i ? 'after' : '');
      block.append(element('h3', titles[i]));
      for (const [key, name] of [['saved', 'Saved file'], ['visible', 'Passed all five public cases'],
        ['executable', 'Also passed eight independent cases'], ['delivered', 'Delivered with test evidence']]) {
        block.append(track(name, r[key] + '/' + r.repairs, r[key], r.repairs, i));
      }
      return block;
    });
    byId('stages').replaceChildren(...groups);
  }

  function render() {
    const client = byId('client').value;
    const limited = !afterEdit && !['codex', 'claude'].includes(client);
    if (short !== limited) {
      short = limited;
      const prior = byId('workload').value;
      byId('workload').replaceChildren(...allWorkloads.filter(o => !short || !['code', 'writing'].includes(o.value)));
      byId('workload').value = short && ['code', 'writing'].includes(prior) ? '' : prior;
      byId('versus').replaceChildren(...(short ? [allSetups[1]] : allSetups));
      byId('versus').selectedIndex = 0;
      byId('versus').disabled = short;
    }
    study = short ? extraClients : mainStudy;
    for (const pick of picks) pick.setAttribute('aria-pressed', pick.dataset.agent === client ? 'true' : 'false');
    byId('check-note').hidden = short;
    if (!afterEdit) {
      byId('download').href = short ? 'clients.csv' : 'feedback.csv';
      byId('download').textContent = 'Download ' + (short ? '72' : '180') + ' attempts ↓';
    }
    const options = readOptions();
    const titles = [names[options.before], names[options.after]];
    const result = comparison(study, options);
    byId('setup-note').textContent = short ?
      'Short requests only. Six tasks, two rounds, one cold call per attempt. Only the project guide changes.' :
      '15 projects per round. ' + setups[byId('versus').value];
    outcome(result);
    metrics(result, titles);
    ledger(result, titles, options);
    breakdown(options, titles);
    repairs(result, titles);
  }

  if (afterEdit && typeof mainStudy.reminder === 'boolean' && typeof mainStudy.combined === 'boolean') {
    const verdict = met => met ? 'met all requirements.' : 'did not meet all requirements.';
    byId('reminder-result').textContent = verdict(mainStudy.reminder);
    byId('combined-result').textContent = verdict(mainStudy.combined);
    byId('trial-results').hidden = false;
  }
  filters.addEventListener('change', render);
  for (const button of picks) button.addEventListener('click', () => {
    byId('client').value = button.dataset.agent;
    render();
  });
  const selected = location.hash.slice(1);
  if (picks.some(button => button.dataset.agent === selected)) byId('client').value = selected;
  if (afterEdit && ['codex-combined', 'claude-combined'].includes(selected)) {
    byId('client').value = selected.split('-')[0];
    byId('versus').value = 'baseline-optimized';
  }
  if (!afterEdit && selected === 'other-agents') byId('client').value = 'opencode';
  byId('reset').addEventListener('click', () => {
    for (const field of selects) field.selectedIndex = 0;
    render();
  });
  render();
  byId('missing').hidden = true;
  for (const id of ['filters', 'output', 'detail', 'other-agents']) byId(id).hidden = false;
})();
