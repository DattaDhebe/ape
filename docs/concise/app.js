(() => {
  const data = window.apeConcise;
  if (!data) return;
  const get = id => document.getElementById(id);
  const units = ['input', 'cacheRead', 'cacheWrite', 'output'];
  const agents = ['codex', 'claude'];
  const filters = [get('workload'), get('repeat')];
  const text = (id, value) => { get(id).textContent = value; };
  if (data.role) {
    text('role', data.role);
    get('role-block').hidden = false;
  }
  if (!data.groups?.length || !data.rates) return;

  function price(arm, rates) {
    if (arm.missing || !rates) return null;
    const total = units.reduce((sum, key) => sum + arm[key] * rates[key], 0) / 1e6;
    return Number.isFinite(total) ? total : null;
  }

  function project(arm, rates) {
    const total = price(arm, rates);
    const full = rates && price(arm, { ...rates, cacheRead: rates.input, cacheWrite: rates.input });
    const perSuccess = value => value === null || !arm.passes ? null : value / arm.passes;
    return {
      ...arm, total, cost: perSuccess(total), full: perSuccess(full),
      projection: total === null ? null : total * 200 / arm.attempts,
    };
  }

  const currency = digits => new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits,
  });
  const usd = currency(4);
  const small = currency(6);
  function dollars(value) {
    if (!Number.isFinite(value)) return 'Unavailable';
    if (value > 0 && value < 0.000001) return '<$0.000001';
    return (value > 0 && value < 0.001 ? small : usd).format(value);
  }

  function difference(before, after, mismatch) {
    if (mismatch || !before || after === null) return 'Unavailable';
    const change = (after / before - 1) * 100;
    if (!Number.isFinite(change)) return 'Unavailable';
    if (!change) return 'No change';
    const amount = Math.abs(change);
    return (amount < 0.05 ? '<0.1' : amount.toFixed(1)) + '% ' + (change < 0 ? 'lower' : 'higher');
  }

  function table(id, arms, rows) {
    const body = get(id);
    body.replaceChildren();
    for (const [name, format] of rows) {
      const tr = document.createElement('tr');
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = name;
      tr.append(heading);
      for (const arm of arms) {
        const cell = document.createElement('td');
        cell.textContent = format(arm);
        tr.append(cell);
      }
      body.append(tr);
    }
  }

  function compare(row, rates) {
    const id = row.agent + '-';
    const name = get(id + 'name').textContent;
    const arms = [project(row.baseline, rates), project(row.optimized, rates)];
    const [before, after] = arms;
    const change = difference(before.cost, after.cost, row.cacheMismatch);
    const full = difference(before.full, after.full, row.cacheMismatch);
    text(id + 'change', change);
    text(id + 'full', 'At full input price · ' + full);
    text(id + 'pairs', 'Matched passes · ' + row.gained + ' gained · ' + row.lost + ' lost');
    const scores = [
      ['First passes', a => a.first + '/' + a.attempts],
      ['Cost per success', a => dollars(a.cost)],
      ['At full input price', a => dollars(a.full)],
      ['Total estimate', a => dollars(a.total)],
      ['200-task projection', a => dollars(a.projection)],
    ];
    if (row.workload === 'writing') {
      scores.push(['In word range', a => a.inRange + '/' + a.attempts],
        ['Met writing rubric', a => a.rubric + '/' + a.attempts]);
    }
    table(id + 'scores', arms, scores);
    const usage = [
      ['Measured calls', 'calls'], ['Unmetered calls', 'missing'], ['Fresh input', 'input'],
      ['Cache reads', 'cacheRead'], ['Cache writes', 'cacheWrite'], ['Output', 'output'],
    ];
    table(id + 'usage', arms, usage.map(([title, key]) => [title, a => a[key].toLocaleString('en-US')]));
    const warnings = [];
    if (row.lost) warnings.push('The concise role lost ' + row.lost + (row.lost === 1 ? ' previously correct answer.' : ' previously correct answers.'));
    if (after.passes < before.passes) warnings.push('First-attempt accuracy fell. Keep the default role.');
    if (arms.some(a => a.missing)) warnings.push('Some calls lack usage data.');
    if (row.cacheMismatch) warnings.push('Cache histories differ, so we can’t compare prices.');
    if (arms.some(a => !a.passes)) warnings.push('A setup with zero passes has no cost per success.');
    else if (row.inconclusive) warnings.push('The combined result is inconclusive across workloads or repeats.');
    if (before.cost === 0 || before.full === 0) warnings.push('A zero default cost prevents a percentage comparison.');
    text(id + 'warning', warnings.join(' '));
    get(id + 'warning').hidden = !warnings.length;

    // The published decision includes checks on the constituent workloads and repeats.
    const verdict = row.inconclusive ? 'was inconclusive' : row.meetsTarget ? 'met the target' : 'missed the target';
    text(id + 'target', name + ' ' + verdict + '. ' + row.reasons.join(' '));
    return name + ' cost per success, ' + dollars(before.cost) + ' by default, ' +
      dollars(after.cost) + ' with the concise role. ' + row.gained + ' passes gained, ' + row.lost + ' lost.';
  }

  function showTask() {
    const [workload, repeat] = filters;
    const tasks = data.tasks.filter(t => workload.value === 'all' || t.workload === workload.value);
    const field = get('task');
    if (field.dataset.workload !== workload.value) {
      field.dataset.workload = workload.value;
      field.replaceChildren(...tasks.map(t => new Option(t.id, t.id)));
    }
    const entry = tasks.find(t => t.id === field.value);
    text('request', entry.request);
    const rows = [];
    for (const agent of agents) {
      for (const n of [1, 2]) {
        if (repeat.value !== 'all' && Number(repeat.value) !== n) continue;
        const name = get(agent + '-name').textContent;
        const pair = entry.outcomes.filter(o => o.agent === agent && o.repeat === n);
        rows.push([name + ' · ' + n, arm => pair.find(o => o.arm === arm).first ? 'Pass' : 'Fail']);
      }
    }
    table('pairs', ['baseline', 'optimized'], rows);
  }

  function render() {
    const [workload, repeat] = filters;
    const rows = agents.map(agent => data.groups.find(g => g.agent === agent &&
      g.workload === workload.value && String(g.repeat) === repeat.value));
    const missing = rows.some(row => !row);
    get('results-fallback').hidden = !missing;
    get('study').hidden = missing;
    if (missing) return;
    const valid = units.every(key => get(key).validity.valid);
    const rates = valid ? Object.fromEntries(units.map(key => [key, get(key).valueAsNumber])) : null;
    get('price-error').hidden = valid;
    get('full').disabled = !get('input').validity.valid;
    const selected = filters.map(field => field.selectedOptions[0].textContent).join(' · ');
    text('selection', 'Concise vs. default · ' + rows[0].baseline.attempts + ' pairs per client');
    text('summary', selected + '. ' + rows.map(row => compare(row, rates)).join(' '));
    showTask();
  }

  function reset() {
    for (const key of units) get(key).value = data.rates[key];
    render();
  }

  get('full').addEventListener('click', () => {
    get('cacheRead').value = get('cacheWrite').value = get('input').value;
    render();
  });
  get('reset').addEventListener('click', reset);
  for (const key of units) get(key).addEventListener('input', render);
  for (const filter of filters) filter.addEventListener('change', render);
  get('task').addEventListener('change', showTask);
  reset();
})();
