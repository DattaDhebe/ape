(() => {
  'use strict';
  // Both studies use the same attempt counters, filters and chart scales.
  const page = typeof workbenchPage === 'undefined' ? null : workbenchPage;
  const data = page ? page.data : typeof toolGuideStudy === 'undefined' ? null : toolGuideStudy;
  if (!data?.pairs?.length || typeof comparison !== 'function') return;
  const get = id => document.getElementById(id);
  const buttons = [...document.querySelectorAll('[data-agent]')];
  const labels = page?.labels ?? { baseline: 'Original', counts: 'Tool guide', optimized: 'Guide + reporter' };
  const names = { codex: 'Codex', claude: 'Claude Code' };
  const setups = page?.setups ?? {
    'baseline-counts': 'Only the tool guide changes. The agent gets the same kind of test report.',
    'baseline-optimized': 'Add the tool guide and run the extra tests only after a focused pass.',
    'counts-optimized': 'Keep the guide. Change when the extra tests run and shorten the report.',
  };
  const number = value => value.toLocaleString('en-US');
  const usd = value => value == null ? 'Undefined' : '$' + (Math.round(value * 1e6) / 1e6).toFixed(6);
  const minimum = (row, text) => row.unknown ? '≥' + text : text;
  const selected = id => get(id).selectedOptions[0].textContent;
  const node = (tag, text, className) => {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (className) el.className = className;
    return el;
  };

  // Positive deltas indicate a gain in accuracy or a reduction in cost or tokens.
  function change(value, accuracy = false) {
    if (value == null) return 'Undefined';
    if (Math.abs(value) < 1e-10) return 'No change';
    const amount = Math.abs(value) < .0005 ? '<0.1' : (100 * Math.abs(value)).toFixed(1);
    return amount + (accuracy ? ' pp' : '%') + ((value > 0) === accuracy ? ' higher' : ' lower');
  }

  function outcome(view, agent) {
    const { before: a, after: b, lost, gained, lostWorking, savings, inconclusive, interrupted } = view;
    const warnings = [];
    if (a.unknown || b.unknown) warnings.push('Some usage is missing. ≥ marks a known minimum.');
    if (interrupted) warnings.push('An interruption affected cache continuity or the opening comparison. See the method below.');
    if (!a.first || !b.first) warnings.push('Zero correct deliveries leave the cost per success undefined.');
    if (inconclusive && !warnings.length) warnings.push('Check each round below. A round lacked a comparison or the rounds disagreed on the target.');
    if (lostWorking) warnings.push(lostWorking === 1 ? 'One previously working repair was lost.' :
      lostWorking + ' previously working repairs were lost.');
    if (lostWorking && !lost) warnings.push('The affected code passed tests but lacked a completed delivery with all required evidence.');
    const result = savings == null ? 'Cost per success cannot be compared' :
      Math.abs(savings) < 1e-10 ? 'Estimated cost per success was unchanged' :
        change(savings) + ' estimated cost per success';
    get('headline').textContent = (inconclusive ? 'Inconclusive · ' : '') + result;
    get('matched').textContent = names[agent] + ' · ' + selected('versus') + ' · ' + a.attempts +
      (a.attempts === 1 ? ' matched pair' : ' matched pairs') + ' · ' + gained + ' gained · ' + lost + ' lost (first attempts)';
    get('caution').textContent = warnings.join(' ');
    get('caution').hidden = !warnings.length;
    get('outcome').toggleAttribute('data-warning', !!warnings.length || !!lost || savings < 0);
  }

  function bar(value, max, after) {
    const el = node('progress', null, after ? 'after' : '');
    el.max = max;
    el.value = value;
    // Adjacent text gives the value and its unit, including lower bounds.
    el.setAttribute('aria-hidden', 'true');
    return el;
  }

  function metrics({ before: a, after: b, savings, inconclusive }, titles) {
    const reduction = key => a.unknown || b.unknown || !a[key] ? null : 1 - b[key] / a[key];
    const cards = [
      ['First-pass accuracy', 'first', b.first / b.attempts - a.first / a.attempts,
        r => r.first + '/' + r.attempts + ' · ' + (100 * r.first / r.attempts).toFixed(1) + '%'],
      ['Cost per success', 'costPerSuccess', savings, r => usd(r.costPerSuccess)],
      ['Total tokens', 'tokens', reduction('tokens'), r => minimum(r, number(r.tokens))],
      ['Estimated spend', 'knownCost', reduction('knownCost'), r => minimum(r, usd(r.knownCost))],
    ].map(([title, key, shift, format]) => {
      const accuracy = key === 'first';
      const comparable = accuracy || (!a.unknown && !b.unknown && a[key] != null && b[key] != null);
      const max = accuracy ? a.attempts : Math.max(a[key], b[key]);
      const head = node('div', null, 'bar');
      const neutral = shift == null || Math.abs(shift) < 1e-10 || (key === 'costPerSuccess' && inconclusive);
      head.append(node('h3', title), node('span', change(shift, accuracy),
        neutral ? 'change' : 'change ' + (shift > 0 ? 'gain' : 'loss')));
      const card = node('article');
      card.append(head);
      [a, b].forEach((r, i) => {
        const row = node('div', null, i ? 'track after' : 'track');
        const pair = node('div', null, 'bar');
        pair.append(node('span', titles[i]), node('b', format(r)));
        row.append(pair);
        if (comparable && max > 0) row.append(bar(r[key], max, i));
        card.append(row);
      });
      return card;
    });
    get('metrics').replaceChildren(...cards);
  }

  function evidence({ before, after }, titles) {
    const cards = [];
    const groups = [
      ['needsSource', 'Document requests', 'source-note', [
        ['Read the source as the first action', 'readFirst'],
        ['Received the required source', 'sourceReceived'],
        ['Answered correctly with the required source', 'documentPasses'],
      ]],
      ['repairs', 'Code repairs', 'repair-note', [
        ['Saved an edit', 'saved'],
        ['Received a passing report after the final save', 'verified'],
        ['Passed all 13 executable cases', 'executable'],
        ['Delivered with the required test evidence', 'delivered'],
      ]],
    ];
    for (const [denominator, title, note, measures] of groups) {
      const total = before[denominator];
      get(note).hidden = !total;
      if (!total) continue;
      const card = node('article');
      card.append(node('h3', title));
      const unknown = denominator === 'needsSource' ? 'unknownSources' : 'unknownRepairs';
      for (const [name, key] of measures) {
        const grade = key === 'delivered' || key === 'documentPasses';
        const track = node('div', null, 'track');
        track.append(node('b', name));
        [before, after].forEach((r, i) => {
          const pair = node('div', null, 'bar');
          const partial = !grade && r[unknown];
          pair.append(node('span', titles[i]), node('strong', (partial ? '≥' : '') + r[key] + '/' + total));
          track.append(pair);
          if (grade || (!before[unknown] && !after[unknown])) track.append(bar(r[key], total, i));
        });
        card.append(track);
      }
      cards.push(card);
    }
    get('stages').replaceChildren(...cards);
    get('scope').textContent = cards.length ? 'Each count covers only requests that needed that kind of evidence.' :
      'The selected requests were self-contained. No source document or code change was required.';
  }

  function header(values) {
    const head = node('thead');
    const row = head.insertRow();
    for (const value of values) {
      const cell = node('th', value);
      cell.scope = 'col';
      row.append(cell);
    }
    return head;
  }

  function newRow(body, name) {
    const row = body.insertRow();
    const title = node('th', name);
    title.scope = 'row';
    row.append(title);
    return row;
  }

  function accounting({ before, after }, titles, price) {
    const body = node('tbody');
    for (const [title, key, measured] of [
      ['First passes', 'first'], ['Eventual passes', 'success'],
      ['Model calls', 'calls', true], ['Fresh input tokens', 'input', true],
      ['Cache read tokens', 'cacheRead', true], ['Cache write tokens', 'cacheWrite', true],
      ['Output tokens', 'output', true], ['Successful reads and searches', 'modelReads', true],
      ['Checks run', 'checks', true], ['Extra suites run', 'extraSuites', true],
      ['Reports received', 'receivedChecks', true], ['Report bytes returned', 'reportBytes', true],
      ['Call limits reached', 'limits'], ['Failed exits', 'exits'], ['Missing usage', 'unknown'],
    ]) {
      const row = newRow(body, title);
      for (const r of [before, after]) {
        const value = number(r[key]);
        row.insertCell().textContent = measured ? minimum(r, value) : value;
      }
    }
    get('ledger').replaceChildren(header(['Measure', ...titles]), body);
    const rates = data.rates;
    get('rates').textContent = 'Per million tokens, fresh input costs $' + rates.input.toFixed(2) +
      ' and output costs $' + rates.output.toFixed(2) + '. ' + (price === 'full' ?
        'All cached input uses the fresh input rate.' : 'Cache reads cost $' + rates.cacheRead.toFixed(2) +
        ' and writes cost $' + rates.cacheWrite.toFixed(2) + '.');
  }

  function breakdown(options) {
    get('selection').textContent = [names[options.agent], ...['versus', 'workload', 'language', 'round', 'price'].map(selected)].join(' · ');
    const tables = [
      ['round', 'repeat', 'Round'], ['workload', 'workload', 'Workload'], ['language', 'language', 'Language'],
    ].map(([id, key, title]) => {
      const table = node('table');
      const body = node('tbody');
      for (const option of get(id).options) {
        const value = option.value ? (id === 'round' ? Number(option.value) : option.value) : undefined;
        const view = comparison(data, { ...options, [key]: value });
        const { before: a, after: b, gained, lost, savings, inconclusive } = view;
        const row = newRow(body, option.textContent);
        if (options[key] === value) row.setAttribute('aria-current', 'true');
        const passes = row.insertCell();
        passes.dataset.title = 'First passes';
        passes.append(node('strong', a.first + ' → ' + b.first + ' of ' + a.attempts),
          node('small', gained + ' gained · ' + lost + ' lost'));
        const cost = row.insertCell();
        cost.dataset.title = 'Cost per success';
        cost.append(node('span', usd(a.costPerSuccess) + ' → ' + usd(b.costPerSuccess)));
        if (inconclusive) cost.append(node('small', 'Inconclusive'));
        const delta = row.insertCell();
        delta.textContent = change(savings);
        if (!inconclusive && savings) delta.className = savings > 0 ? 'fall' : 'rise';
      }
      table.append(node('caption', 'By ' + title.toLowerCase()),
        header([title, 'First passes', 'Cost per success', 'Cost change']), body);
      return table;
    });
    get('breakdown').replaceChildren(...tables);
  }

  let agent = 'codex';
  function render() {
    const [before, after] = get('versus').value.split('-');
    const options = { agent, before, after, workload: get('workload').value || undefined,
      language: get('language').value || undefined, repeat: Number(get('round').value) || undefined,
      price: get('price').value };
    const titles = [labels[before], labels[after]];
    const view = comparison(data, options);
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.agent === agent));
    get('setup-note').textContent = setups[get('versus').value] + (page?.note(agent, before) ?? '');
    outcome(view, agent);
    metrics(view, titles);
    accounting(view, titles, options.price);
    evidence(view, titles);
    breakdown(options);
  }

  if (typeof data.guide === 'boolean' && typeof data.release === 'boolean') {
    const verdict = met => met ? 'met all requirements.' : 'did not meet all requirements.';
    get('verdict').textContent = 'Across the full trial, the ' + (page?.subject ?? 'tool guide') +
      ' alone ' + verdict(data.guide) + ' The ' + (page?.subject ?? 'guide') + ' with the reporter ' + verdict(data.release);
    get('verdict').hidden = false;
  }
  const choice = /^#(codex|claude)(-combined|-reporter)?$/.exec(location.hash);
  if (choice) {
    agent = choice[1];
    if (choice[2]) get('versus').value = choice[2] === '-combined' ? 'baseline-optimized' : 'counts-optimized';
  }
  for (const button of buttons) button.addEventListener('click', () => {
    agent = button.dataset.agent;
    render();
  });
  get('filters').addEventListener('change', render);
  get('reset').addEventListener('click', () => {
    agent = 'codex';
    for (const field of get('filters').querySelectorAll('select')) field.selectedIndex = 0;
    render();
  });
  render();
  get('missing').hidden = true;
  for (const id of ['filters', 'clients', 'output', 'detail', 'evidence']) get(id).hidden = false;
})();
