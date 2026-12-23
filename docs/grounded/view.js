(() => {
  const get = id => document.getElementById(id);
  if (typeof guideStudy === 'undefined') return;
  const names = ['Original', 'Current', 'Short'];
  const pairs = [[0, 2], [0, 1], [1, 2]];
  const work = { code: 'Repair', extraction: 'Extraction', classification: 'Classification', writing: 'Writing' };
  const labels = {
    pass: 'Pass', unmetered: 'Usage missing', limit: 'Call limit', exit: 'Client exit',
    unsaved: 'No save', broken: 'Tests failed', unverified: 'Check missing',
    missing: 'Source missing', guess: 'Correct, no receipt', wrong: 'Wrong answer',
  };
  const fields = ['attempts', 'first', 'input', 'output', 'cacheRead', 'cacheWrite', 'calls',
    'unknownCalls', 'firstReads', 'consulted', 'correctWithoutSource', 'checks', 'executable',
    'after', 'initial', 'openings'];
  const valid = (a, n, test) => Array.isArray(a) && a.length === n && Array.from(a).every(test);
  function validWork(group, code) {
    return valid(group?.verdicts, 3, v => ['Met', 'Missed', 'Inconclusive'].includes(v)) &&
      valid(group.rounds, 2, round => valid(round, 3, row => {
        if (!fields.every(k => Number.isSafeInteger(row?.[k]) && row[k] >= 0) ||
            row.attempts !== (code ? 6 : 4) || row.calls + row.unknownCalls < row.attempts ||
            row.calls + row.unknownCalls > 8 * row.attempts || row.openings > row.attempts ||
            row.openings + row.unknownCalls < row.attempts || row.initial > row.input + row.cacheRead + row.cacheWrite ||
            row.firstReads > row.attempts || row.consulted > row.attempts ||
            !valid(row.outcomes, row.attempts, v => Object.hasOwn(labels, v))) return false;
        const count = tag => row.outcomes.filter(v => v === tag).length;
        return row.first === count('pass') && row.unknownCalls === count('unmetered') &&
          count('guess') <= row.correctWithoutSource && (code ?
            row.first <= Math.min(row.executable, row.after) && row.executable <= row.attempts :
            row.executable === 0 && row.after === 0);
      }));
  }

  if (!valid(guideStudy?.rules, 2, text => typeof text === 'string' && text.trim()) ||
      !['codex', 'claude'].every(client => Object.keys(work).every(k =>
        validWork(guideStudy.results?.[client]?.[k], k === 'code')))) return;
  [get('current').textContent, get('short').textContent] = guideStudy.rules;
  const price = n => n === null ? 'Undefined' : '$' + n.toFixed(6);
  const count = n => n.toLocaleString('en-US');
  const savings = (a, b) => {
    if (!a || b === null) return 'Undefined';
    const value = 100 * (1 - b / a);
    const magnitude = Math.abs(value);
    return (value < 0 ? '−' : '') +
      (magnitude && magnitude < 0.05 ? magnitude.toPrecision(1) : magnitude.toFixed(1)) + '%';
  };
  function table(id, rows) {
    const body = get(id);
    body.replaceChildren();
    for (const values of rows) {
      const tr = document.createElement('tr');
      values.forEach((value, i) => {
        const cell = document.createElement(i ? 'td' : 'th');
        if (!i) cell.scope = 'row';
        if (String(value).startsWith('−')) cell.className = 'loss';
        if (value === 'Pass') cell.className = 'pass';
        cell.textContent = String(value);
        tr.append(cell);
      });
      body.append(tr);
    }
  }
  function show() {
    const agent = guideStudy.results[get('agent').value];
    const raw = get('work').value;
    const keys = raw === 'all' ? Object.keys(work) : [raw];
    const repeat = Number(get('round').value);
    const full = get('price').value === 'cold';
    const rounds = repeat ? [repeat] : [1, 2];
    const groups = keys.flatMap(key => rounds.map(n => ({ key, n, arms: agent[key].rounds[n - 1] })));
    const details = groups.flatMap(({ key, n, arms }) => arms[0].outcomes.map((_, j) => [
      work[key] + ' 0' + (j + 1), n, ...arms.map(r => labels[r.outcomes[j]]),
    ]));
    const rows = names.map((_, i) => {
      const total = k => groups.reduce((sum, group) => sum + group.arms[i][k], 0);
      const r = Object.fromEntries(fields.map(k => [k, total(k)]));
      r.spend = (r.input + 4 * r.output + (full ? 1 : 0.1) * r.cacheRead +
        (full ? 1 : 1.25) * r.cacheWrite) / 1e6;
      r.cost = !r.first || r.unknownCalls ? null : (r.spend * 200 / r.attempts) / (200 * r.first / r.attempts);
      get('price' + i).textContent = price(r.cost);
      get('passes' + i).textContent = r.first + '/' + r.attempts + ' first passes';
      get('bar' + i).max = r.attempts;
      get('bar' + i).value = r.first;
      return r;
    });
    const affected = names.flatMap((name, i) => [1, 2].flatMap(n =>
      Object.values(agent).some(g => g.rounds[n - 1][i].unknownCalls) ? [name + ' in repeat ' + n] : []));
    get('missing').hidden = !affected.length;
    get('missing').textContent = 'Unverified usage affected ' + affected.join(', ') +
      '. Those attempts failed. Restarting the cache makes affected comparisons inconclusive across workloads.';
    const [a, , b] = rows;
    const documents = groups.filter(g => g.key !== 'code');
    const consultations = i => documents.reduce((n, g) => n + g.arms[i].consulted, 0);
    const sourcePasses = i => documents.reduce((n, g) =>
      n + g.arms[i].outcomes.slice(1).filter(v => v === 'pass').length, 0);
    get('finding').textContent = documents.length ?
      'The agent received text from the required document on ' + consultations(0) + ' of ' + (3 * documents.length) +
        ' attempts with Original, ' + consultations(1) + ' with Current and ' + consultations(2) + ' with Short.' +
        (rows.every((_, i) => sourcePasses(i) === 0) ?
          ' No document task passed. Cost per success for that subset is undefined.' : '') :
      'Working code was saved on ' + a.executable + ' of ' + a.attempts + ' attempts with Original, ' +
        rows[1].executable + ' with Current and ' + b.executable + ' with Short. A passing repair also required verification.';
    table('pairs', pairs.map(([i, j], p) => {
      const gains = details.filter(r => r[2 + i] !== 'Pass' && r[2 + j] === 'Pass').length;
      const losses = details.filter(r => r[2 + i] === 'Pass' && r[2 + j] !== 'Pass').length;
      const decisions = keys.map(k => agent[k].verdicts[p]);
      const inconclusive = decisions.filter(v => v === 'Inconclusive').length;
      return [names[i] + ' → ' + names[j], gains, losses, savings(rows[i].cost, rows[j].cost),
        keys.length === 1 ? decisions[0] : decisions.filter(v => v === 'Met').length + ' of 4 met' +
          (inconclusive ? ', ' + inconclusive + ' inconclusive' : '')];
    }));
    const line = (name, read) => [name, ...rows.map(r => count(typeof read === 'function' ? read(r) : r[read]))];
    table('usage', [
      ['Estimated spend', ...rows.map(r => (r.unknownCalls ? 'At least ' : '') + price(r.spend))],
      line('Total metered tokens', r => r.input + r.output + r.cacheRead + r.cacheWrite),
      line('Fresh input', 'input'), line('Cache reads', 'cacheRead'), line('Cache writes', 'cacheWrite'),
      line('Output', 'output'), line('Opening input tokens', 'initial'),
      line('Metered openings', 'openings'), line('Metered calls', 'calls'), line('Unmetered calls', 'unknownCalls'),
      line('First action read the target', 'firstReads'), line('Sessions receiving source text', 'consulted'),
      ...(documents.length ? [
        ['Self-contained tasks passed', ...rows.map((_, i) =>
          documents.filter(g => g.arms[i].outcomes[0] === 'pass').length + '/' + documents.length)],
        ['Document tasks passed', ...rows.map((_, i) => sourcePasses(i) + '/' + (3 * documents.length))],
        line('Correct answers without a receipt', 'correctWithoutSource')] : []),
      line('Test runs', 'checks'),
      ...(keys.includes('code') ? [line('Working repairs', 'executable'),
        line('Passing report seen after final save', 'after')] : []),
    ]);
    table('outcomes', details);
    get('study').hidden = false;
    get('fallback').hidden = true;
  }
  for (const key of ['agent', 'work', 'round', 'price']) get(key).addEventListener('change', show);
  show();
})();
