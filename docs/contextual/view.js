(() => {
  const get = id => document.getElementById(id);
  const names = ['Original', 'APE', 'APE + file'];
  const work = { code: 'Repair', extraction: 'Extraction', classification: 'Classification', writing: 'Writing' };
  const kinds = { code: 'Edit', inline: 'Self-contained', path: 'Path', title: 'Title', miss: 'Missed' };
  const labels = {
    pass: 'Pass', unmetered: 'Usage missing', limit: 'Call limit', exit: 'Client exit',
    unsaved: 'No save', broken: 'Tests failed', unverified: 'Check missing',
    missing: 'Source missing', guess: 'Correct, no receipt', wrong: 'Wrong answer',
  };
  const selected = r => ['path', 'title'].includes(r.kind);
  const doc = r => selected(r) || r.kind === 'miss';
  const fields = ['input', 'output', 'cacheRead', 'cacheWrite', 'calls'];
  function valid(rows) {
    const seen = new Set();
    return Array.isArray(rows) && rows.length === 36 && Array.from(rows).every(r => {
      if (!Object.hasOwn(work, r?.workload) || !Object.hasOwn(kinds, r.kind) ||
          !Number.isInteger(r.number) || r.number < 1 || r.number > (r.workload === 'code' ? 6 : 4) ||
          (r.kind === 'code') !== (r.workload === 'code') || ![1, 2].includes(r.repeat) ||
          !Array.isArray(r.trials) || r.trials.length !== 3) return false;
      const key = [r.workload, r.number, r.repeat].join('-');
      if (seen.has(key)) return false;
      seen.add(key);
      return Array.from(r.trials).every((t, i) =>
        Object.hasOwn(labels, t?.result) && fields.every(f => Number.isSafeInteger(t[f]) && t[f] >= 0) &&
        t.calls <= 8 && ['working', 'lookedUp', 'supplied'].every(f => typeof t[f] === 'boolean') &&
        (t.result === 'unmetered' ? t.calls < 8 : t.calls && t.supplied === (i === 2 && selected(r))) &&
        (!t.working || r.kind === 'code') && (!t.lookedUp || doc(r)) &&
        (t.result !== 'pass' || (r.kind === 'code' ? t.working : !doc(r) || t.lookedUp || t.supplied)));
    });
  }
  if (typeof contextStudy === 'undefined' || !['codex', 'claude'].every(k => valid(contextStudy?.[k]))) return;
  const cost = n => n === null ? 'Undefined' : '$' + n.toFixed(6);
  function savings(a, b) {
    if (!a || b === null) return 'Undefined';
    const v = 100 * (1 - b / a);
    const n = Math.abs(v);
    return (v < 0 ? '−' : '') + (n && n < .05 ? n.toPrecision(1) : n.toFixed(1)) + '%';
  }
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
    const price = get('price').value;
    const repeat = Number(get('round').value);
    const filter = get('work').value;
    const rounds = contextStudy[get('agent').value].filter(r => !repeat || r.repeat === repeat);
    const rows = rounds.filter(r => filter === 'all' || r.workload === filter || r.kind === filter ||
      filter === 'selected' && selected(r) || filter === 'docs' && doc(r));
    const affected = names.filter((_, i) => rounds.some(r => r.trials[i].result === 'unmetered'));
    get('missing').hidden = !affected.length;
    get('missing').textContent = affected.length ? 'Missing usage affected ' + affected.join(' and ') +
      '. Interrupted attempts failed. Restarting the cache makes affected comparisons inconclusive across workloads in this selection.' : '';
    const docs = rows.filter(doc).length;
    const totals = names.map((_, i) => {
      const trials = rows.map(r => r.trials[i]);
      const sum = fn => trials.reduce((n, t) => n + Number(fn(t)), 0);
      const meter = t => (t.input + 4 * t.output + (price === 'cold' ? t.cacheRead + t.cacheWrite :
        .10 * t.cacheRead + 1.25 * t.cacheWrite)) / 1e6;
      const first = sum(t => t.result === 'pass');
      const unknown = sum(t => t.result === 'unmetered');
      const spend = sum(meter);
      const unit = first && !unknown ? spend / first : null;
      get('price' + i).textContent = cost(unit);
      get('passes' + i).textContent = first + '/' + trials.length + ' first passes';
      get('bar' + i).max = trials.length;
      get('bar' + i).value = first;
      return { first, unknown, spend, unit, failed: sum(t => t.result === 'pass' ? 0 : meter(t)),
        working: sum(t => t.working), lookup: sum(t => t.lookedUp),
        supplied: sum(t => t.supplied), again: sum(t => t.supplied && t.lookedUp),
        read: sum(t => t.supplied || t.lookedUp),
        ...Object.fromEntries(fields.map(f => [f, sum(t => t[f])])) };
    });
    const matches = rows.filter(selected).length;
    get('finding').textContent = !matches ?
      'The selector added no document in this group. Differences between the two APE runs cannot be credited to it.' :
      'The selector matched ' + matches + ' of ' + docs + ' document requests. APE + file received the source again through a tool in ' +
        totals[2].again + ' of the matched sessions.';
    table('pairs', [[0, 2], [0, 1], [1, 2]].map(([i, j]) => {
      const gained = (a, b) => rows.filter(r => r.trials[a].result !== 'pass' && r.trials[b].result === 'pass').length;
      return [names[i] + ' → ' + names[j], gained(i, j), gained(j, i), savings(totals[i].unit, totals[j].unit)];
    }));
    const line = (title, key) => [title, ...totals.map(t =>
      typeof key === 'function' ? key(t) : t[key].toLocaleString('en-US'))];
    table('usage', [
      line('Estimated spend', t => (t.unknown ? 'At least ' : '') + cost(t.spend)),
      line('Spent on failed attempts', t => (t.unknown ? 'At least ' : '') + cost(t.failed)),
      line('Fresh input', 'input'), line('Cache reads', 'cacheRead'), line('Cache writes', 'cacheWrite'),
      line('Output', 'output'), line('Metered calls', 'calls'), line('Unmetered calls', 'unknown'),
      ...(docs ? [line('Source in opening request', 'supplied'), line('Source via tools', 'lookup'),
        line('Both routes', 'again'), line('Either route', 'read')] : []),
      ...(rows.some(r => r.kind === 'code') ? [line('Working repairs', 'working')] : []),
    ]);
    table('outcomes', rows.map(r => [work[r.workload] + ' 0' + r.number, r.repeat, kinds[r.kind],
      ...r.trials.map(t => labels[t.result])]));
    get('study').hidden = false;
    get('fallback').hidden = true;
  }
  for (const key of ['agent', 'work', 'round', 'price']) get(key).addEventListener('change', show);
  show();
})();
