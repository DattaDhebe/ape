(() => {
  const get = id => document.getElementById(id);
  const tools = ['list_files', 'read_file', 'write_file', 'check'];
  if (typeof listingExercise !== 'undefined' && ['first', 'later', 'saved'].every(state =>
    tools.every(t => typeof listingExercise?.[state]?.[t] === 'string'))) {
    let n = 0, saved = false;
    function act(tool) {
      const state = saved ? 'saved' : n ? 'later' : 'first';
      const extra = !n && tool === 'list_files';
      get('manual').textContent = listingExercise[saved ? 'saved' : 'later'][tool];
      get('preview').textContent = listingExercise[state][tool];
      if (tool === 'write_file') saved = true;
      for (const id of tools) get(id).setAttribute('aria-pressed', String(id === tool));
      get('step').textContent = 'Action ' + (++n) + ' · ' + tool + ' · ' +
        (saved ? '15 minutes' : '10 minutes') + ' · 3 repeats';
      get('tip').textContent = extra ?
        'The preview already shows the repeat count. Try saving the new interval, then run the tests.' :
        tool === 'check' && saved ? 'Both checks passed. List files again to see what the next listing contains.' :
        tool === 'write_file' ? 'The practice file changed in memory. Run the tests to check both settings.' :
        'Only a listing as the first action can include a preview. Reset to try a different order.';
    }
    for (const id of tools) get(id).addEventListener('click', () => act(id));
    get('reset').addEventListener('click', () => {
      saved = false;
      n = 0;
      for (const id of tools) get(id).setAttribute('aria-pressed', 'false');
      get('preview').textContent = get('manual').textContent = 'No tool result yet.';
      get('step').textContent = 'Ready · 10 minutes · 3 repeats';
      get('tip').textContent = 'List files first for a preview, or start with another action to skip it.';
    });
    get('buttons').hidden = get('outputs').hidden = false;
    act('list_files');
  }
  if (typeof listingStudy === 'undefined') return;
  const names = ['Original', 'Guide', 'Preview'];
  const pairs = [[0, 2], [0, 1], [1, 2]];
  const workloads = ['code', 'extraction', 'classification', 'writing'];
  const fields = ['attempts', 'first', 'input', 'output', 'cacheRead', 'cacheWrite', 'calls', 'unknownCalls',
    'checks', 'listed', 'sent', 'seen', 'reread', 'reads', 'receivedReads', 'consulted', 'previewBytes',
    'executable', 'before', 'after'];
  const count = v => Number.isSafeInteger(v) && v >= 0;
  const valid = (arr, n, test) => Array.isArray(arr) && arr.length === n && Array.from(arr).every(test);
  const validGroup = (group, code) =>
    valid(group?.decision, 3, v => ['Met', 'Missed', 'Inconclusive'].includes(v)) &&
    valid(group?.rounds, 2, r => valid(r?.arms, 3, (a, i) =>
      fields.every(k => count(a?.[k])) && a.attempts === (code ? 6 : 4) &&
      a.first + a.unknownCalls <= a.attempts && a.calls + a.unknownCalls <= a.attempts * 8 &&
      a.calls + a.unknownCalls >= a.attempts && a.listed <= a.attempts &&
      a.sent <= (i === 2 ? a.listed : 0) && a.seen <= a.sent && a.reread <= a.seen &&
      a.receivedReads <= a.reads && a.consulted <= a.attempts && a.consulted >= a.seen &&
      a.consulted <= a.seen + a.receivedReads && (code || !(a.before || a.after || a.executable)) &&
      a.executable <= a.attempts && (!code || a.first <= Math.min(a.after, a.executable))) &&
      valid(r.gained, 3, (gain, i) => {
        const [left, right] = pairs[i], a = r.arms[left], b = r.arms[right];
        return count(gain) && gain <= b.first && a.first + gain <= a.attempts && a.first + gain >= b.first;
      }));
  const number = n => n.toLocaleString('en-US');
  const money = n => n === null ? 'Undefined' : '$' + n.toFixed(6);
  function savings(a, b) {
    if (!a || b === null) return 'Undefined';
    const delta = 100 * (1 - b / a);
    const pct = Math.abs(delta);
    return (delta < 0 ? '−' : '') + (pct && pct < 0.05 ? pct.toPrecision(1) : pct.toFixed(1)) + '%';
  }
  function table(name, rows) {
    const body = get(name);
    body.replaceChildren();
    for (const values of rows) {
      const tr = document.createElement('tr');
      values.forEach((text, i) => {
        const cell = document.createElement(i ? 'td' : 'th');
        if (!i) cell.scope = 'row';
        cell.textContent = text;
        if (String(text).startsWith('−')) cell.className = 'loss';
        tr.append(cell);
      });
      body.append(tr);
    }
  }
  function combine(rows) {
    const sum = read => rows.reduce((n, row) => n + read(row), 0);
    const gained = pairs.map((_, i) => sum(r => r.gained[i]));
    const arms = names.map((_, i) => Object.fromEntries(fields.map(k => [k, sum(r => r.arms[i][k])])));
    return { arms, gained };
  }
  function show() {
    const agent = listingStudy?.[get('agent').value];
    const key = get('workload').value;
    const repeat = get('repeat').value;
    const full = get('price').value === 'cold';
    const keys = key === 'all' ? workloads : [key];
    const ok = ['0', '1', '2'].includes(repeat) && (key === 'all' || workloads.includes(key)) &&
      workloads.every(k => validGroup(agent?.[k], k === 'code'));
    get('study').hidden = !ok;
    get('fallback').hidden = ok;
    if (!ok) return;
    const fee = get('fee').value;
    const invalid = !fee.trim() || !Number.isFinite(Number(fee)) || Number(fee) < 0 || Number(fee) > 1000;
    get('invalid').hidden = !invalid;
    get('comparison').hidden = invalid;
    if (invalid) return;
    const rounds = [0, 1].map(i => combine(keys.map(k => agent[k].rounds[i])));
    const { arms, gained } = repeat === '0' ? combine(rounds) : rounds[Number(repeat) - 1];
    const spend = r => (r.input + 4 * r.output + r.cacheRead * (full ? 1 : 0.1) +
      r.cacheWrite * (full ? 1 : 1.25)) / 1e6 + Number(fee) * r.sent;
    const unit = r => r.unknownCalls || !r.first ? null : (spend(r) * 200 / r.attempts) / (200 * r.first / r.attempts);
    const passes = r => r.first + '/' + r.attempts;
    arms.forEach((r, i) => {
      get('price' + i).textContent = money(unit(r));
      get('bar' + i).max = r.attempts;
      get('bar' + i).value = r.first;
      get('passes' + i).textContent = passes(r) + ' first passes';
    });
    const [, guide, preview] = arms;
    const missing = arms.reduce((n, a) => n + a.unknownCalls, 0);
    const affected = names.flatMap((name, i) => [0, 1].flatMap(n =>
      workloads.some(k => agent[k].rounds[n].arms[i].unknownCalls) ? [name + ' in repeat ' + (n + 1)] : []));
    get('missing').hidden = !affected.length;
    get('missing').textContent = (missing ? 'Incomplete usage on ' + missing +
      (missing === 1 ? ' call' : ' calls') + ' in this view. Interrupted attempts count as failures. ' : '') +
      'A restart can change later cache reads. The study marks comparisons involving ' +
      affected.join(', ') + ' as inconclusive across all workloads.';
    const label = (n, noun) => number(n) + ' ' + noun + (n === 1 ? '' : 's');
    get('finding').textContent = 'With the same guide, model calls went from ' + number(guide.calls) + ' to ' +
      number(preview.calls) + (missing ? ' with known usage' : '') + '. The agent received ' +
      label(preview.seen, 'preview') + ' and opened the target again in ' + label(preview.reread, 'session') + '.';
    table('pairs', pairs.map(([i, j], p) => {
      const a = arms[i], b = arms[j];
      const decisions = keys.map(k => agent[k].decision[p]);
      const goal = key === 'all' ? decisions.filter(v => v === 'Met').length + ' of 4 met' : decisions[0];
      return [names[i] + ' → ' + names[j], gained[p], a.first + gained[p] - b.first, savings(unit(a), unit(b)), goal];
    }));
    const line = (name, key) => [name, ...arms.map(a => number(a[key]))];
    table('events', [
      line('Model calls with usage', 'calls'), line('Sessions starting with a listing', 'listed'),
      line('Previews attached', 'sent'), line('Previews received', 'seen'),
      line('Sessions opening the source again', 'reread'), line('Explicit target reads or searches', 'reads'),
      line('Sessions receiving source text', 'consulted'), line('Test runs', 'checks'),
      ...(keys.includes('code') ? [line('Working repairs', 'executable'),
        line('Required failures seen before editing', 'before'), line('Passing reports seen after final save', 'after')] : []),
    ]);
    table('usage', [
      ['Estimated spend', ...arms.map(a => (a.unknownCalls ? 'At least ' : '') + money(spend(a)))],
      ['Metered tokens', ...arms.map(a => number(a.input + a.output + a.cacheRead + a.cacheWrite))],
      line('Fresh input', 'input'), line('Cache reads', 'cacheRead'), line('Cache writes', 'cacheWrite'),
      line('Output', 'output'), line('Unmetered calls', 'unknownCalls'), line('Added preview bytes', 'previewBytes'),
      ...rounds.map(({ arms }, i) => ['Repeat ' + (i + 1) + ' · per pass', ...arms.map(a => money(unit(a)) + ' · ' + passes(a))]),
    ]);
  }
  for (const id of ['agent', 'workload', 'repeat', 'price', 'fee']) {
    get(id).addEventListener(id === 'fee' ? 'input' : 'change', show);
  }
  show();
})();
