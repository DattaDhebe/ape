(() => {
  const get = id => document.getElementById(id);
  const controls = ['agent', 'workload', 'repeat', 'cache', 'fee'];
  const pairs = [[0, 2], [0, 1], [1, 2]];
  const example = typeof location !== 'undefined' && new URLSearchParams(location.search).get('study') === 'example';
  const names = example ? ['Original', 'Reminder', 'Example'] : ['Original', 'Counts', 'Recovery'];
  const study = example ? typeof exampleStudy !== 'undefined' && exampleStudy :
    typeof recoveryStudy !== 'undefined' && recoveryStudy;

  if (example) {
    document.title = 'Showing a failing test case · APE';
    get('question').textContent = 'Does showing the failed test help?';
    get('generic').removeAttribute('aria-current');
    get('specific').setAttribute('aria-current', 'page');
    for (const el of document.querySelectorAll('[data-generic]')) el.hidden = true;
    for (const el of document.querySelectorAll('[data-specific]')) el.hidden = false;
    for (const el of document.querySelectorAll('[data-source]')) el.href = el.href.replace('/agent/recovery', '/agent/example');
    for (const el of document.querySelectorAll('[data-arm]')) el.textContent = names[el.dataset.arm];
    for (const i of [1, 2]) get('bar-' + i).setAttribute('aria-label', names[i] + ' first passes');
    if (typeof practiceSteps !== 'undefined' && Array.isArray(practiceSteps) && practiceSteps.length === 2 &&
        practiceSteps.every(steps => Array.isArray(steps) && steps.length === 4 && steps.every(s => typeof s === 'string'))) {
      const preview = () => {
        get('sample').textContent = practiceSteps[get('mode').value]?.[get('step').value] ?? '';
      };
      for (const id of ['mode', 'step']) get(id).addEventListener('change', preview);
      preview();
    } else get('practice').hidden = true;
  }
  const verdicts = { met: 'Met', missed: 'Missed', inconclusive: 'Inconclusive' };
  const units = ['attempts', 'first', 'input', 'output', 'cacheRead', 'cacheWrite', 'calls',
    'unknownCalls', 'checks', 'manual', 'attached', 'seen', 'extra', 'repeated', 'executable',
    'strict', 'eligible', 'notes', 'noteReceived', 'laterCalls', 'postSuccess', 'receivedSuccess'];
  const count = n => Number.isSafeInteger(n) && n >= 0;
  const triple = list => Array.isArray(list) && list.length === 3 && [0, 1, 2].every(i => !!list[i] || list[i] === 0);
  const matched = ({ arms, gains }, i) => {
    const [left, right] = pairs[i];
    const a = arms[left], b = arms[right];
    return { gained: gains[i], lost: a.first + gains[i] - b.first };
  };

  // Validate the whole selection before replacing any visible results.
  function valid(group, code) {
    if (!triple(group?.rounds) || !triple(group.verdicts) ||
        !group.verdicts.every(k => Object.hasOwn(verdicts, k))) return false;
    const [all, one, two] = group.rounds;
    if (!group.rounds.every((row, n) => triple(row?.arms) && triple(row.gains) &&
      row.arms.every((r, i) => units.every(k => count(r?.[k])) &&
        r.attempts === (code ? 6 : 4) * (n ? 1 : 2) && r.first + r.unknownCalls <= r.attempts &&
        r.calls + r.unknownCalls <= 8 * r.attempts && r.calls + r.unknownCalls >= r.attempts &&
        r.manual + r.attached === r.checks && r.seen <= r.attached && r.strict <= r.first &&
        r.eligible <= (code && i ? r.attempts : 0) && r.notes === (i === 2 || example && i === 1 ? r.eligible : 0) &&
        r.noteReceived <= Math.min(r.notes, r.seen) && r.laterCalls <= r.calls &&
        r.postSuccess <= Math.min(r.first, r.eligible) && r.receivedSuccess <= Math.min(r.postSuccess, r.noteReceived) &&
        r.executable <= (code ? r.attempts : 0) && (code || !r.attached)) &&
      pairs.every(([left, right], i) => {
        const { gained, lost } = matched(row, i);
        const a = row.arms[left], b = row.arms[right];
        return count(gained) && count(lost) && gained <= b.first && a.first + gained <= a.attempts;
      }))) return false;
    return all.arms.every((r, i) => units.every(k => r[k] === one.arms[i][k] + two.arms[i][k]) &&
      all.gains[i] === one.gains[i] + two.gains[i]);
  }

  const number = n => n.toLocaleString('en-US');
  const money = n => n === null ? 'Undefined' : '$' + n.toFixed(6);
  const passes = r => r.first + '/' + r.attempts;
  function savings(a, b) {
    if (!a || b === null) return 'Undefined';
    const delta = 100 * (1 - b / a);
    const magnitude = Math.abs(delta);
    return (delta < 0 ? '−' : '') + (magnitude && magnitude < 0.05 ?
      magnitude.toPrecision(1) : magnitude.toFixed(1)) + '%';
  }
  function table(id, rows) {
    const body = get(id);
    body.replaceChildren();
    for (const values of rows) {
      const tr = document.createElement('tr');
      values.forEach((text, i) => {
        const cell = document.createElement(i ? 'td' : 'th');
        if (!i) cell.scope = 'row';
        cell.textContent = text;
        if (typeof text === 'string' && text.startsWith('−')) cell.className = 'loss';
        tr.append(cell);
      });
      body.append(tr);
    }
  }

  function show() {
    const [agent, workload, repeat, cache, fee] = controls.map(id => get(id).value);
    const group = study[agent]?.[workload];
    const code = workload === 'code';
    const ok = valid(group, code) && ['0', '1', '2'].includes(repeat) && ['observed', 'cold'].includes(cache);
    get('fallback').hidden = ok;
    get('dashboard').hidden = !ok;
    if (!ok) return;
    const invalid = !fee.trim() || !Number.isFinite(Number(fee)) || Number(fee) < 0 || Number(fee) > 1000;
    get('comparison').hidden = invalid;
    get('invalid').hidden = !invalid;
    if (invalid) return;
    const full = cache === 'cold';
    const minimum = r => (r.input + 4 * r.output +
      (full ? 1 : 0.1) * r.cacheRead + (full ? 1 : 1.25) * r.cacheWrite) / 1e6 + Number(fee) * r.checks;
    // Preserve the frozen scorer's 200-use projection before rounding.
    const cost = r => !r.first || r.unknownCalls ? null :
      (minimum(r) * 200 / r.attempts) / (200 * r.first / r.attempts);
    const row = group.rounds[Number(repeat)];
    const { arms } = row;
    const warnings = [];
    for (const [kind, group] of Object.entries(study[agent])) {
      for (const [i, name] of names.entries()) {
        const missing = group?.rounds?.[0]?.arms?.[i]?.unknownCalls;
        const label = kind === 'code' ? 'repair' : kind + ' attempt';
        if (count(missing) && missing) warnings.push(name + ' had ' + missing + ' interrupted ' +
          label + (missing === 1 ? '.' : 's.'));
      }
    }
    get('interrupted').hidden = !warnings.length;
    get('interrupted').textContent = 'Across both repeats, ' + warnings.join(' ') +
      ' Each counts as a failure with partial usage. Restarts can change cache conditions for later tasks in that setup.';
    arms.forEach((r, i) => {
      get('price-' + i).textContent = money(cost(r));
      get('bar-' + i).max = r.attempts;
      get('bar-' + i).value = r.first;
      get('first-' + i).textContent = passes(r) + ' first passes';
    });
    table('pairs', pairs.map(([left, right], i) => {
      const { gained, lost } = matched(row, i);
      return [names[left] + ' → ' + names[right], gained, lost,
        savings(cost(arms[left]), cost(arms[right])), verdicts[group.verdicts[i]]];
    }));
    const { lost, gained } = matched(row, 0);
    const delta = savings(cost(arms[0]), cost(arms[2]));
    get('finding').textContent = names[2] + ' gained ' + gained + ' and lost ' + lost +
      ' first passes compared with Original. ' + (delta === 'Undefined' ?
        'Savings are undefined for this comparison.' :
        delta === '0.0%' ? 'Estimated cost per pass was unchanged.' :
        'Estimated cost per pass ' + (delta.startsWith('−') ? 'rose ' + delta.slice(1) : 'fell ' + delta) + '.');
    get('trigger').hidden = !code;
    get('control').hidden = code;
    const counts = (label, key) => [label, ...arms.map(r => number(r[key]))];
    if (code) table('events', [
      counts('Eligible failed saves, first per session', 'eligible'),
      counts(example ? 'Extra messages attached' : 'Reminders attached', 'notes'),
      counts(example ? 'Extra messages seen' : 'Reminders seen', 'noteReceived'),
      counts('Model calls after the eligible save', 'laterCalls'),
      counts('Passes after an eligible save', 'postSuccess'),
      counts(example ? 'Passes with a seen message' : 'Passes with a seen reminder', 'receivedSuccess'),
    ]);
    table('rounds', group.rounds.slice(1).map(({ arms }, i) => ['Repeat ' + (i + 1),
      ...arms.map(r => money(cost(r)) + ' · ' + passes(r))]));
    table('usage', [
      ['Estimated spend', ...arms.map(r => (r.unknownCalls ? 'At least ' : '') + money(minimum(r)))],
      ['Metered tokens', ...arms.map(r => number(r.input + r.cacheRead + r.cacheWrite + r.output))],
      counts('Fresh input', 'input'), counts('Cache reads', 'cacheRead'), counts('Cache writes', 'cacheWrite'),
      counts('Output', 'output'), counts('Metered calls', 'calls'), counts('Calls with unknown usage', 'unknownCalls'),
      counts('Test requests', 'checks'), counts('Manual requests', 'manual'), counts('Automatic tests', 'attached'),
      ...(code ? [counts('Working repairs', 'executable'), counts('Passes with manual evidence alone', 'strict'),
        counts('Initial checks when only a final run was required', 'extra'),
        counts('Sessions with a manual run after a save check', 'repeated')] : []),
    ]);
  }
  if (!study) return;
  for (const [button, fee] of Object.entries({ free: '0', low: '0.001', high: '0.005' })) {
    get(button).addEventListener('click', () => {
      get('fee').value = fee;
      show();
    });
  }
  for (const id of controls) get(id).addEventListener(id === 'fee' ? 'input' : 'change', show);
  show();
})();
