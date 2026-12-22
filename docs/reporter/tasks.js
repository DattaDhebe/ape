(() => {
  if (typeof suiteReport === 'undefined' || !suiteReport?.results) return;
  const get = id => document.getElementById('task-' + id);
  const labels = {
    beforeAndAfter: 'Tests before and after', afterOnly: 'Tests after only',
    named: 'File named', unnamed: 'File unspecified',
    selfContained: 'Self-contained', focus: '6 passed', green: '55 passed', mixed: '55 passed, 1 failed',
  };
  const groups = code => code ? ['beforeAndAfter', 'afterOnly', 'named', 'unnamed'] :
    ['selfContained', 'focus', 'green', 'mixed'];
  const count = n => Number.isSafeInteger(n) && n >= 0;
  const amount = n => Number.isFinite(n) && n >= 0;
  const number = n => n.toLocaleString('en-US');
  const dollars = n => n === null ? 'Undefined' : '$' + n.toFixed(6);
  const percent = n => (n * 100).toFixed(1) + '%';
  const passes = part => part.first + '/' + part.attempts;
  const arms = ['baseline', 'optimized'];

  // Keep an incomplete download from displaying a partial comparison.
  function ready(row, code) {
    return typeof row?.inconclusive === 'boolean' && typeof row.meetsTarget === 'boolean' &&
      Array.isArray(row.reasons) && (row.savings === null || Number.isFinite(row.savings)) &&
      arms.every(arm => {
        const r = row[arm];
        return r && ['attempts', 'first', 'unknownCalls', 'calls', 'requested', 'checks', 'sessions',
          'delivered', 'failed', 'reportBytes', 'input', 'cacheRead', 'cacheWrite', 'output',
          'executable', 'before', 'after'].every(k => count(r[k])) && r.attempts > 0 &&
          r.first <= r.attempts && amount(r.variableCost) && count(r.statuses?.exit) && count(r.statuses.limit) &&
          (r.unknownCalls || !r.first ? r.costPerSuccess === null && row.savings === null : amount(r.costPerSuccess)) &&
          groups(code).every(k => count(r.split?.[k]?.first) && count(r.split[k].attempts));
      });
  }

  function savings(n) {
    if (n === null) return 'Undefined';
    if (n === 0) return '0.0%';
    const value = Math.abs(n) < 0.0005 ? (Math.abs(n) * 100).toPrecision(1) + '%' : percent(Math.abs(n));
    return (n < 0 ? '−' : '') + value;
  }

  function decision(groups, row) {
    const { baseline: a, optimized: b } = row;
    const reasons = [];
    if (a.unknownCalls || b.unknownCalls) reasons.push('Some model calls could not be priced.');
    if (!a.first || !b.first) reasons.push('At least one setup had no correct completions.');
    if (!a.requested || !b.requested) reasons.push('A setup received no requested test reports.');
    if (b.first < a.first) reasons.push('First passes fell.');
    if (b.executable < a.executable) reasons.push('Fewer repairs passed all ten tests.');
    const losses = Object.keys(labels).filter(k => b.split[k]?.first < a.split[k]?.first);
    if (losses.length) reasons.push(losses.length === 1 ? 'One subgroup lost first passes.' :
      losses.length + ' subgroups lost first passes.');
    if (row.reasons.some(s => s.includes('interruption'))) reasons.push('An interruption changed the cache history.');
    const target = groups.every(group => group.meetsTarget && !group.inconclusive);
    const verdict = target ? 'met the target' : groups.some(group => group.inconclusive) ?
      'was inconclusive' : 'missed the target';
    if (row.inconclusive && !reasons.length) reasons.push('The two repeats did not establish a consistent result.');
    return ['Across both prices and repeats, this workload ' + verdict + '.', ...reasons].join(' ');
  }

  function table(id, rows) {
    const body = get(id).tBodies[0];
    body.replaceChildren();
    for (const [name, values, declined, active] of rows) {
      const row = body.insertRow();
      if (active) row.setAttribute('aria-current', 'true');
      const label = document.createElement('th');
      label.scope = 'row';
      label.textContent = name;
      row.append(label);
      for (const [i, value] of values.entries()) {
        const cell = row.insertCell();
        cell.textContent = value;
        if (declined && i === 1) cell.className = 'declined';
      }
    }
  }

  function render() {
    const price = get('price').value;
    const workload = get('workload').value;
    const agent = get('agent').value;
    const repeat = get('repeat').value;
    const code = workload === 'code';
    const group = p => suiteReport.results[p]?.[agent]?.[workload];
    const both = [group('observed'), group('cold')];
    const complete = both.every(g => ready(g, code) && Array.isArray(g.byRepeat) &&
      g.byRepeat.length === 2 && g.byRepeat.every((r, i) => r?.repeat === i + 1 && ready(r, code)));
    get('fallback').hidden = complete;
    get('results').hidden = !complete;
    if (!complete) {
      get('fallback').textContent = 'Results are incomplete for this agent and workload. See the study for details.';
      return;
    }
    const g = group(price);
    const row = repeat === 'all' ? g : g.byRepeat[Number(repeat) - 1];
    const { baseline: a, optimized: b, savings: change } = row;
    get('change').textContent = change === null ? 'Undefined' : !change ? 'Unchanged' :
      savings(Math.abs(change)) + (change > 0 ? ' lower' : ' higher');
    get('verdict').textContent = decision(both, row);
    const pair = format => [format(a), format(b)];
    const counts = (name, key) => [name, pair(r => number(r[key]))];
    table('summary', [
      ['Estimated cost per pass', pair(r => dollars(r.costPerSuccess))],
      ['First passes', pair(passes), b.first < a.first],
      ['First-pass accuracy', pair(r => percent(r.first / r.attempts))],
      ['Failed tasks', pair(r => number(r.attempts - r.first))],
      ['Known spend', pair(r => dollars(r.variableCost))],
      counts('Metered calls', 'calls'),
    ]);
    table('reports', [
      ['Requested reports seen', pair(r => r.requested + '/' + (r.attempts - (r.split.selfContained?.attempts ?? 0)))],
      counts('Sessions with a report', 'sessions'),
      counts('Test tool calls', 'checks'),
      counts('Reports received', 'delivered'),
      counts('Reports showing failures', 'failed'),
      counts('Report bytes', 'reportBytes'),
    ]);
    const subsets = groups(code).map(k =>
      [labels[k], pair(r => passes(r.split[k])), b.split[k].first < a.split[k].first]);
    if (code) subsets.push(
      ['Fixes passing all ten tests', pair(r => number(r.executable)), b.executable < a.executable],
      counts('Failed check before first save when requested', 'before'),
      counts('Passed check after final save', 'after'));
    table('subsets', subsets);
    get('scoring').textContent = code ?
      'Each repair appears once per pair of requirements. A pass needs both public tests, eight hidden tests and the requested checks.' :
      'Each repeat includes a self-contained task and three requesting test reports. ' + {
        extraction: 'Extraction requires exact JSON values and types.',
        classification: 'Classification requires the exact label.',
        writing: 'Writing requires a majority of three blinded AI reviewers on each of four criteria.',
      }[workload];
    table('usage', [
      counts('Fresh input tokens', 'input'), counts('Cache read tokens', 'cacheRead'),
      counts('Cache write tokens', 'cacheWrite'), counts('Output tokens', 'output'),
      counts('Unverified calls', 'unknownCalls'),
      ['Call limit reached', pair(r => number(r.statuses.limit))],
      ['Client exits', pair(r => number(r.statuses.exit))],
    ]);
    table('rounds', g.byRepeat.map(r => [String(r.repeat),
      [passes(r.baseline), passes(r.optimized), savings(r.savings)],
      r.optimized.first < r.baseline.first, repeat === String(r.repeat)]));
  }
  for (const key of ['price', 'workload', 'agent', 'repeat']) get(key).addEventListener('change', render);
  get('filters').hidden = false;
  render();
})();
