(() => {
  'use strict';
  if (!window.apeFirstSave) return;
  const { summary, rows, diagnostics } = window.apeFirstSave;
  const id = name => document.getElementById('save-' + name);
  const agent = id('agent'), price = id('price'), language = id('language'), round = id('round');
  const arms = ['baseline', 'guide'];
  const name = arm => arm === 'guide' ? 'Guide' : 'Original';
  const number = n => n.toLocaleString('en-US');
  const dollars = n => n === null ? 'undefined' : '$' + n.toFixed(6);
  const make = (tag, text, cls) => {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  const label = { list: 'List', read: 'Read', check: 'Check', edit: 'Edit', mixed: 'Tools',
    final: 'Reply', invalid: 'Invalid', exit: 'Exit', limit: 'Limit', unknown: 'Unknown' };
  const full = () => price.value === 'full';
  let timer;
  function aggregate() {
    const { pooled, decision, variation } = summary[agent.value];
    const { baseline: a, guide: b } = pooled;
    const client = agent.options[agent.selectedIndex].text;
    id('logo').src = 'icons/' + (agent.value === 'codex' ? 'codex' : 'claudecode') + '-color.svg';
    id('summary').textContent = client + ' · ' + a.attempts + ' sessions per setup · ' +
      b.cues + ' received the guide';
    const items = [['Saved a change', 'saved'], ['First fix passed', 'firstWorking'],
      ['Final fix passed', 'working'], ['Delivered', 'successes']];
    id('stages').replaceChildren(...items.map(([title, key]) => {
      const group = make('div');
      group.append(make('strong', title));
      for (const arm of arms) {
        const v = pooled[arm], line = make('div', undefined, 'bar');
        line.append(make('span', name(arm)), make('b', v[key] + '/' + v.attempts));
        const track = make('div', undefined, 'save-meter');
        const fill = make('span', undefined, arm === 'guide' ? 'guided' : '');
        fill.style.width = (100 * v[key] / v.attempts) + '%';
        track.append(fill);
        group.append(line, track);
      }
      return group;
    }));
    const pair = key => a[key] + ' → ' + b[key];
    id('variation').textContent = 'Recovered within a session ' + pair('recovered') +
      '. Correct fixes lost ' + pair('regressed') + '. Across repeated runs of the same setup, delivery changed on ' +
      variation.baseline.successChanged + '/4 original tasks and ' + variation.guide.successChanged + '/4 guided tasks.';
    const parts = diagnostics[agent.value];
    const counts = ['input', 'cacheRead', 'cacheWrite', 'output'].map(k =>
      number(a[k]) + ' → ' + number(b[k]));
    id('usage').textContent = 'Fresh input ' + counts[0] + ' · Cached input ' + counts[1] +
      ' · Cache writes ' + counts[2] + ' · Output ' + counts[3] + '. Calls requesting a check before any save ' +
      parts.baseline.preChecks + ' → ' + parts.guide.preChecks + '.';
    const key = full() ? 'fullCostPerSuccess' : 'costPerSuccess';
    const delta = full() ? pooled.fullSavings : pooled.savings;
    const change = delta === null ? 'Savings undefined' : delta === 0 ? 'No change' :
      (100 * Math.abs(delta)).toFixed(2) + '% ' + (delta > 0 ? 'less' : 'more');
    const tokens = v => (v.statuses.unmetered ? '≥' : '') + number(v.tokens);
    id('economics').textContent = 'Total tokens ' + tokens(a) + ' → ' + tokens(b) +
      '. Estimated cost per delivery ' + dollars(a[key]) + ' → ' + dollars(b[key]) + '. ' +
      change + '. Overall decision across both prices and rounds · ' + decision.label + '.';
  }

  function selection() {
    return arms.map(arm => rows.find(r => r.agent === agent.value && r.arm === arm &&
      r.language === language.value && r.repeat === Number(round.value)));
  }
  const money = call => {
    const rates = summary.rates;
    const read = full() ? summary.fullCacheRead : rates.cacheRead;
    return call.extraCost + (call.input * rates.input + call.cacheRead * read +
      call.cacheWrite * rates.cacheWrite + call.output * rates.output) / 1e6;
  };
  function lane(row, step, playing) {
    const block = make('article'), head = make('div', undefined, 'bar');
    const shown = row.calls.slice(0, step);
    const tokens = shown.reduce((n, c) => n + c.input + c.cacheRead + c.cacheWrite + c.output, 0);
    const price = shown.reduce((n, c) => n + money(c), 0);
    const floor = row.status === 'unmetered' && step >= row.forwarded ? '≥' : '';
    head.append(make('strong', name(row.arm)), make('span', floor + number(tokens) +
      ' tokens · ' + floor + dollars(price)));
    const steps = make('ol');
    for (let n = 1; n <= row.forwarded; n++) {
      const action = row.calls[n - 1]?.action ?? 'unknown';
      const save = n === row.firstSave, guide = n === row.cue;
      const item = make('li', save ? 'Saved' : label[action]);
      item.prepend(make('span', (guide ? 'Guide ' : 'Call ') + n));
      if (save) item.classList.add('saved');
      else if (guide) item.classList.add('guided');
      else if (['invalid', 'exit', 'limit', 'unknown'].includes(action)) item.classList.add('limited');
      if (n > step) item.classList.add('pending');
      if (n === step && playing) item.classList.add('current');
      steps.append(item);
    }
    const pass = row.status === 'complete' && row.working && row.verified;
    const grade = ok => ok ? 'pass' : 'fail';
    const result = row.edits ? 'First ' + grade(row.firstWorking) + ' · Final ' + grade(row.working) :
      'No saved change';
    const outcome = pass ? 'Delivered' : row.status !== 'complete' ? 'Failed (' + row.status + ')' :
      !row.edits ? 'Not delivered' : !row.working ? 'Failed checks' : 'Missing passing check';
    const detail = step >= row.forwarded ? result + ' · ' + outcome :
      'Call ' + step + ' of ' + row.forwarded + ' · running total';
    block.append(head, steps, make('p', detail));
    return block;
  }

  function renderPair(step = Infinity, playing = false) {
    const pair = selection();
    id('pair').replaceChildren(...pair.map(row => lane(row, step, playing)));
    if (!playing) id('selection').textContent = 'One repair · ' +
      language.options[language.selectedIndex].text + ' · Round ' + round.value + ' · ' +
      (pair[0].matched ? 'Opening inputs matched' : 'Opening match unconfirmed');
  }
  function finish() {
    clearInterval(timer);
    timer = null;
    id('play').textContent = '▶ Replay calls';
    renderPair();
  }
  id('play').addEventListener('click', () => {
    if (timer) return finish();
    let step = 1;
    const end = Math.max(...selection().map(r => r.forwarded));
    if (!end) return;
    id('play').textContent = 'Show final result';
    renderPair(step, true);
    timer = setInterval(() => {
      if (++step > end) finish();
      else renderPair(step, true);
    }, 850);
  });
  for (const el of [agent, price]) el.addEventListener('change', () => { aggregate(); finish(); });
  for (const el of [round, language]) el.addEventListener('change', finish);
  aggregate();
  finish();
  id('view').hidden = false;
})();
