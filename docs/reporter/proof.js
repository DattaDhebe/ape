(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const count = (n, type) => n + ' ' + type + (n === 1 ? ' run' : ' runs');
  const usd = n => n === null ? 'Unknown' : n > 0 && n < 0.000001 ? '<$0.000001' : '$' + n.toFixed(6);

  // Replay one approved repair against the same two checks in each setup.
  // An intermediate test stays in the model history but cannot certify a later save.
  function exercise() {
    const seen = [];
    const edits = get('edit').value;
    let saved = { minutes: 10, repeats: 3 };
    function check(stage, manual) {
      const passed = Number(saved.minutes === 15) + Number(saved.repeats === 3);
      const failed = 2 - passed;
      const state = failed ? 'FAIL' : 'PASS';
      if (manual) seen.push(stage + ' · ' + state + ' · ' + passed + ' passed, ' + failed + ' failed');
      return { manual, failed, line: (manual ? 'Manual' : 'Host') + ' · Project tests (' + stage.toLowerCase() +
        ') ' + state + '. 2 total, ' + passed + ' passed, ' + failed + ' failed, 0 skipped, 0 cancelled, 0 todo.' };
    }
    const before = check('Before save', get('before').checked);
    saved = { minutes: 15, repeats: edits === 'fix' ? 3 : 2 };
    if (edits === 'retry') {
      check('Intermediate save', true);
      saved = { minutes: 15, repeats: 3 };
    }
    const after = check('After save', get('after').checked);
    get('manual-count').textContent = count(seen.length, 'manual');
    get('observed').textContent = seen.join('\n') || 'The model received no test results.';
    get('revision').textContent = edits === 'retry'
      ? 'The intermediate test caught 2 repeats. Its result expired when the agent saved 3 repeats.'
      : 'Final settings · ' + saved.minutes + ' minutes · ' + saved.repeats + ' repeats';
    const records = [before, after];
    const manual = records.filter(r => r.manual);
    get('automatic-count').textContent = count(records.length - manual.length, 'host');
    for (const [id, runs] of [['manual', manual], ['host', records]]) {
      const outcome = get(id + '-outcome');
      const finalFailure = runs.includes(after) && after.failed;
      outcome.textContent = finalFailure ? 'Final check failed' :
        runs.length === 2 ? 'Both results verified' : 'Missing test evidence';
      outcome.className = 'outcome ' + (finalFailure || runs.length < 2 ? 'warning' : 'success');
      get(id + '-report').textContent = runs.map(r => r.line).join('\n') || 'No report attached.';
    }
  }
  for (const id of ['edit', 'before', 'after']) get(id).addEventListener('change', exercise);
  get('reset').addEventListener('click', () => {
    get('edit').value = 'fix';
    get('before').checked = get('after').checked = false;
    exercise();
  });
  exercise();
  get('exercise-view').hidden = get('reset').hidden = false;
  get('exercise-fallback').hidden = true;

  const rows = globalThis.APE_PROOF;
  if (!Array.isArray(rows) || !rows.length) return;

  function estimate(arm, price, fee) {
    const base = arm[price];
    const runs = arm.manual + arm.automatic;
    const spend = arm.unknown || !Number.isFinite(base) || base < 0 ? null : base + runs * fee;
    const each = !arm.passes || spend === null ? null : spend / arm.passes;
    return { spend, each, runs };
  }

  function change(before, after, exposed) {
    if (before.spend === null || after.spend === null) return 'Unknown cost · missing usage';
    if (before.each === null || after.each === null) return 'Cost per success undefined · zero passes';
    if (!before.each) return 'Percentage undefined · zero original cost';
    const savings = 1 - after.each / before.each;
    if (Math.abs(savings) < 1e-12) return 'No change in cost per success';
    const amount = Math.abs(savings) * 100;
    const percent = amount < 0.01 ? 'Under 0.01' : amount.toFixed(2);
    return (exposed ? '' : 'Variation · ') + percent + (savings > 0 ? '% lower' : '% higher') + ' cost per success';
  }

  function threshold({ baseline, optimized }, before, after, price) {
    if (before.each === null || after.each === null) return 'Break-even price unavailable.';
    // Solve (base USD + runs * fee) / successes for equal cost in both setups.
    const difference = baseline[price] * optimized.passes - optimized[price] * baseline.passes;
    const slope = after.runs * baseline.passes - before.runs * optimized.passes;
    if (!slope && Math.abs(difference) < 1e-12) return 'Equal cost at any suite price.';
    if (Math.abs(difference) < 1e-12) return 'Equal at $0 per run. Host costs ' +
      (slope > 0 ? 'more' : 'less') + ' for any positive suite price.';
    if (!slope || difference / slope < 0) return 'No break-even price at or above $0.';
    return 'Break-even · ' + usd(Math.abs(difference / slope)) + ' per suite run. Host costs less ' +
      (slope > 0 ? 'below' : 'above') + ' that price.';
  }

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function panel(result, client, price, fee) {
    const { baseline, optimized, group, lost, gained, lostFixes } = result;
    const before = estimate(baseline, price, fee);
    const after = estimate(optimized, price, fee);
    const card = element('article');
    const table = element('table');
    const header = element('tr');
    for (const title of ['Measure', 'Manual', 'Host']) {
      const th = element('th', title);
      th.scope = 'col';
      header.append(th);
    }
    const head = element('thead');
    const body = element('tbody');
    head.append(header);
    table.append(element('caption', client), head, body);
    function row(title, left, right) {
      const tr = element('tr');
      const label = element('th', title);
      label.scope = 'row';
      tr.append(label, element('td', left), element('td', right));
      body.append(tr);
    }
    function field(title, key) { row(title, baseline[key], optimized[key]); }
    const passes = a => a.passes + ' of ' + a.attempts;
    row('First passes', passes(baseline), passes(optimized));
    if (group === 'code') {
      field('Working fixes', 'working');
      field('Passes with both results seen by model', 'observed');
    }
    field('Metered calls', 'calls');
    if (baseline.unknown || optimized.unknown) field('Unmetered calls', 'unknown');
    field('Manual test runs', 'manual');
    field('Automatic runs', 'automatic');
    row('Estimated spend', usd(before.spend), usd(after.spend));
    row('Cost per success', baseline.passes ? usd(before.each) : 'No passes',
      optimized.passes ? usd(after.each) : 'No passes');
    const exposed = optimized.automatic > 0;
    card.append(table, element('strong', change(before, after, exposed)),
      element('p', 'First passes · ' + lost + ' lost · ' + gained + ' gained', lost ? 'warning' : ''));
    if (group === 'code' || group === 'all') {
      card.append(element('p', 'Working fixes lost · ' + lostFixes, lostFixes ? 'warning' : ''));
    }
    card.append(element('p', exposed ? threshold(result, before, after, price) :
      'No automatic checks ran. Treat any differences as variation.'));
    return card;
  }

  function render() {
    const group = get('group').value;
    const repeat = Number(get('repeat').value);
    const price = get('pricing').value === 'full' ? 'full' : 'cost';
    const input = get('fee').value;
    const fee = Number(input);
    const tables = get('tables');
    get('scope').textContent = group === 'code'
      ? 'Working fixes passed independent tests. A first pass also required test evidence for the user and an accurate reply.'
      : group === 'all' ? 'Only repairs used host checks. Inspect each workload before interpreting the combined totals.'
      : 'These control tasks did not use automatic tests. Differences reflect variation between runs.';
    if (!input.trim() || !Number.isFinite(fee) || fee < 0 || fee > 1000000) {
      tables.replaceChildren(element('p', 'Enter a cost between $0 and $1,000,000 per suite run.', 'warning'));
      return;
    }
    const panels = [];
    for (const [agent, client] of [['codex', 'Codex'], ['claude', 'Claude Code']]) {
      const result = rows.find(row => row.agent === agent && row.group === group && row.repeat === repeat);
      panels.push(result ? panel(result, client, price, fee) : element('p', 'Missing results for ' + client + '.'));
    }
    tables.replaceChildren(...panels);
  }

  for (const id of ['group', 'repeat', 'pricing']) get(id).addEventListener('change', render);
  get('fee').addEventListener('input', render);
  render();
  get('study').hidden = false;
  get('fallback').hidden = true;
})();
