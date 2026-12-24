'use strict';

function initialComparison(groups, workload, repeat, discounted, fee) {
  const group = groups[workload];
  const indices = repeat ? [repeat - 1] : [0, 1];
  const interrupted = indices.filter(i => Object.values(groups).some(g =>
    g.repeats[i].some(side => side.unknownCalls))).map(i => i + 1);
  const sides = [0, 1].map(arm => {
    const total = {};
    for (const i of indices) {
      for (const [key, value] of Object.entries(group.repeats[i][arm])) {
        if (key !== 'results') total[key] = (total[key] ?? 0) + value;
      }
    }
    const { input, cacheRead, cacheWrite, output, manual, attached, first, unknownCalls } = total;
    const tokenCost = (input + cacheRead * (discounted ? 0.1 : 1) +
      cacheWrite * (discounted ? 1.25 : 1) + 4 * output) / 1e6;
    const checks = (manual + attached) * fee;
    const cost = tokenCost + checks;
    const perSuccess = n => first && !unknownCalls ? n / first : null;
    return { ...total, checks, cost, perPass: perSuccess(cost),
      tokensPerPass: perSuccess(input + cacheRead + cacheWrite + output) };
  });
  const [a, b] = sides;
  const savings = a.perPass && b.perPass !== null ? 1 - b.perPass / a.perPass : null;
  const passed = s => s === 'pass' || s === 'passRead';
  const cases = indices.flatMap(i => {
    const [left, right] = group.repeats[i];
    return left.results.map((from, j) => {
      const to = right.results[j];
      return { repeat: i + 1, index: j, from, to, change: Number(passed(to)) - Number(passed(from)) };
    });
  });
  const gained = cases.filter(c => c.change > 0).length;
  const lost = cases.filter(c => c.change < 0).length;
  return { sides, savings, cases, gained, lost, interrupted, verdict: group.verdict };
}

function showInitialReport(data) {
  const el = id => document.getElementById(id);
  const money = amount => amount === null ? 'Undefined' : '$' + amount.toFixed(5);
  const percent = p => (p * 100).toFixed(1) + '%';
  const decisions = {
    met: 'The repairs met the 30% target under the study conditions.',
    missed: 'The repairs missed the 30% target or an accuracy requirement.',
    inconclusive: 'The study result for this workload is inconclusive.',
    control: 'This workload is a control and cannot qualify for the target.'
  };
  const labels = {
    pass: 'Pass', passRead: 'Pass via read', before: 'Missed start', after: 'Missed final',
    both: 'Missed both', wrong: 'Answer failed', noReport: 'No report', broken: 'Public tests failed',
    hidden: 'Hidden tests failed',
    unsaved: 'No save', exit: 'Client exit', limit: 'Call limit', limitWorking: 'Fixed at limit',
    unmetered: 'Missing usage'
  };
  const projects = ['Parcel quote', 'Upload label', 'Slow requests', 'Mailing list', 'Quiet hours', 'Label decoder'];
  const controls = ['Self-contained', 'Small suite', 'Large suite', 'Mixed results'];

  function row(id, heading, entries, styles = []) {
    const tr = document.createElement('tr');
    const title = document.createElement('th');
    title.scope = 'row';
    title.textContent = heading;
    tr.append(title);
    entries.forEach((value, i) => {
      const td = document.createElement('td');
      td.textContent = value;
      td.className = styles[i] || '';
      tr.append(td);
    });
    el(id).append(tr);
    return tr;
  }

  function update() {
    const fee = el('fee').valueAsNumber;
    const invalid = !Number.isFinite(fee) || fee < 0 || fee > 1000;
    el('comparison').hidden = invalid;
    el('invalid').hidden = !invalid;
    if (invalid) return;
    const workload = el('workload').value;
    const code = workload === 'code';
    const { sides, savings, cases, gained, lost, interrupted, verdict } = initialComparison(
      data[el('agent').value], workload, Number(el('repeat').value), el('cache').value === 'observed', fee);
    el('trigger').hidden = el('repairs').hidden = !code;
    el('control').hidden = code;
    el('mode').textContent = code ? 'Also check the starting file once' : 'On demand only in this control';
    sides.forEach((s, i) => {
      const first = el('first-' + i);
      first.textContent = s.first + ' of ' + s.attempts;
      const accuracy = document.createElement('small');
      accuracy.textContent = percent(s.first / s.attempts) + ' first passes';
      first.append(accuracy);
      el('cost-' + i).textContent = (s.unknownCalls ? 'At least ' : '') + money(s.cost) + ' estimated total';
      el('price-' + i).textContent = s.perPass === null ?
        'Cost per pass undefined' : money(s.perPass) + ' per pass';
      el('bar-' + i).max = s.attempts;
      el('bar-' + i).value = s.first;
    });
    const change = savings === null ? (sides.some(s => !s.first) ?
      'Savings are undefined because at least one setup had zero passes' : 'Missing usage prevents a cost comparison') :
      Math.abs(savings) < 0.0005 ? 'Estimated cost per pass changed by less than 0.1%' :
      'Estimated cost per pass ' + (savings > 0 ? 'fell ' : 'rose ') + percent(Math.abs(savings));
    el('finding').textContent = change + '. On the same projects, the first-read setup gained ' +
      gained + (gained === 1 ? ' first pass' : ' first passes') + ' and lost ' + lost + '.';
    el('decision').textContent = decisions[verdict];
    el('interrupted').hidden = !interrupted.length;
    el('interrupted').textContent = !interrupted.length ? '' : 'Missing usage interrupted this agent’s cache history in ' +
      (interrupted.length === 2 ? 'both repeats' : 'repeat ' + interrupted[0]) +
      '. The comparison is inconclusive. Usage and fees on incomplete records are lower bounds.';
    for (const id of ['cases', 'checks', 'usage']) el(id).replaceChildren();
    for (const c of cases) {
      const name = (code ? projects : controls)[c.index];
      const tag = c.repeat + ' · 0' + (c.index + 1) + ' ' + name;
      const pair = [c.from, c.to];
      const tr = row('cases', tag, pair.map(v => labels[v]), pair.map(v =>
        v === 'pass' || v === 'passRead' ? 'pass' : c.change ? 'loss' : ''));
      if (c.index === 0 && c !== cases[0]) tr.className = 'next';
    }
    if (code) {
      for (const [key, name] of [
        ['executable', 'Saved fixes passing all ten tests'],
        ['before', 'Required failures seen before editing'],
        ['after', 'Passing reports seen after final save'],
        ['requestedEarly', 'Required failures seen via first read'],
        ['extra', 'Automatic runs without a required early check'],
        ['late', 'Automatic results received too late'],
        ['repeated', 'Sessions rechecking before the first save']
      ]) row('checks', name, sides.map(s => s[key]));
      row('checks', 'Passes with manual evidence alone', sides.map(s => s.first - s.onlyEarly));
    }
    for (const [key, name] of [
      ['calls', 'Metered calls'], ['unknownCalls', 'Calls missing usage'], ['input', 'Fresh input'],
      ['cacheRead', 'Cache reads'], ['cacheWrite', 'Cache writes'], ['output', 'Output'],
      ['manual', 'Manual test runs'], ['attached', 'Automatic test runs']
    ]) row('usage', name, sides.map(s => s[key].toLocaleString('en-US')));
    row('usage', 'Tokens per pass, including cache', sides.map(s =>
      s.tokensPerPass === null ? 'Undefined' : Math.round(s.tokensPerPass).toLocaleString('en-US')));
    for (const [key, name] of [['checks', 'Test fees'], ['cost', 'Total estimate']]) {
      row('usage', name, sides.map(s => (s.unknownCalls ? '≥ ' : '') + money(s[key])));
    }
  }

  for (const id of ['agent', 'workload', 'repeat', 'cache', 'fee']) el(id).addEventListener('input', update);
  for (const [id, fee] of [['free', 0], ['low', 0.001], ['high', 0.005]]) {
    el(id).addEventListener('click', () => {
      el('fee').value = fee;
      update();
    });
  }
  update();
  el('fallback').hidden = true;
  el('dashboard').hidden = false;
}

if (typeof initialReport !== 'undefined') showInitialReport(initialReport);
