'use strict';

(() => {
  const get = id => document.getElementById(id);
  const write = (id, value) => { get(id).textContent = value; };

  // Keep the exercise independent of the measured sessions. Only the
  // starting read can include the extra line, even if the first save fails.
  const toggle = get('show-example');
  const note = get('note').textContent;
  const steps = [
    ['Starting settings', 10, 3, 'Save 15 minutes and 2 repeats'],
    ['First save', 15, 2, 'Restore 3 repeats and check'],
    ['Second save', 15, 3, 'Restart exercise'],
  ];
  let step = 0;
  function practice() {
    const [label, minutes, repeats, action] = steps[step];
    write('note', toggle.checked ? note : '');
    write('stage', label);
    write('minutes', String(minutes));
    write('repeats', String(repeats));
    write('advance', action);
    const passed = Number(minutes === 15) + Number(repeats === 3);
    write('passes', passed + ' of 2 passed');
    for (const [id, ok] of [['interval-test', minutes === 15], ['repeat-test', repeats === 3]]) {
      write(id, ok ? 'Pass' : 'Fail');
      get(id).className = ok ? 'pass' : 'fail';
    }
    write('feedback', [
      toggle.checked ? 'The example identifies the failing interval. The repeat count already passes.' :
        'The report gives one pass and one failure. It leaves the agent to work out which setting failed.',
      'Still one pass, but the failure moved. The interval now passes and the repeat count fails. The first save sends counts alone.',
      'Both settings pass. A manual check confirms the second save because automatic checks ended after the first save.',
    ][step]);
  }
  get('advance').addEventListener('click', () => {
    step = (step + 1) % steps.length;
    practice();
  });
  toggle.addEventListener('change', practice);
  practice();
  get('toggle').hidden = get('advance').hidden = false;

  const { apeSignal, signalStats } = globalThis;
  if (!apeSignal || typeof signalStats !== 'function') return;
  const names = { codex: 'Codex', claude: 'Claude Code' };
  const tasks = { all: 'All tasks', code: 'Code repair', extraction: 'Extraction',
    classification: 'Classification', writing: 'Writing' };
  const setups = ['Manual', 'Counts', 'Example'];
  const integer = n => n.toLocaleString('en-US');
  const money = n => n === null ? 'Undefined' : '$' + n.toFixed(5);
  const minimum = (s, text) => (s.unknownCalls ? '≥ ' : '') + text;
  function comparison(n) {
    if (n === null) return 'Cost change undefined';
    if (n === 0) return 'Same cost per pass';
    const percent = Math.abs(n) < .0005 ? '<0.1%' : (Math.abs(n) * 100).toFixed(1) + '%';
    return percent + (n > 0 ? ' lower' : ' higher') + ' cost per pass';
  }
  function table(id, sides, measures) {
    const body = get(id);
    body.replaceChildren();
    for (const [label, value] of measures) {
      const row = document.createElement('tr');
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = label;
      row.append(heading);
      for (const side of sides) {
        const cell = document.createElement('td');
        cell.textContent = typeof value === 'function' ? value(side) : integer(side[value]);
        row.append(cell);
      }
      body.append(row);
    }
  }

  function update() {
    const agent = get('agent').value, workload = get('workload').value;
    const repeat = Number(get('repeat').value), cache = get('cache').value;
    const { sides, lost, gained, savings, flagged, agentQualified, inconclusive } =
      signalStats(apeSignal, agent, workload, repeat, cache);
    const repairs = workload === 'code' || workload === 'all';
    const unknown = setups.filter((_, i) => sides[i].unknownCalls);
    const zero = setups.filter((_, i) => !sides[i].first);
    write('selection', names[agent] + ' · ' + tasks[workload] + ' · ' + (repeat ? 'Repeat ' + repeat : 'Both repeats'));
    write('verdict', inconclusive ? 'Inconclusive' : workload === 'all' ? 'Combined view' : 'Selected sessions');
    const passes = sides.map((s, i) => setups[i] + ' passed ' + s.first + ' of ' + s.attempts);
    write('summary', 'On the first attempt, ' + passes.slice(0, 2).join(', ') + ' and ' + passes[2] + '. ' +
      (agentQualified ? 'The example met the study criteria for this agent across workloads and prices.' :
        'The study did not establish the 30% goal for this agent with the example.'));
    const warnings = [];
    if (unknown.length) warnings.push('Missing usage for ' + unknown.join(', ') +
      '. Known spend and token counts are lower bounds. The interrupted repeat has a different cache history.');
    if (zero.length) warnings.push('No successes for ' + zero.join(', ') + '. Cost per pass is undefined.');
    if (inconclusive && !warnings.length) warnings.push(
      'The comparison is inconclusive. Check the study for interrupted repeats, differences between repeats or missing feedback.');
    write('missing', warnings.join(' '));
    get('missing').hidden = !warnings.length;
    table('performance', sides, [
      ['First passes', s => s.first + ' of ' + s.attempts],
      ['First-attempt accuracy', s => (100 * s.first / s.attempts).toFixed(1) + '%'],
      ['Cost per success', s => money(s.costPerSuccess)],
      ['Total estimated spend', s => minimum(s, money(s.variableCost))],
      ['Total tokens', s => minimum(s, integer(s.input + s.cacheRead + s.cacheWrite + s.output))],
      ['Calls missing usage', 'unknownCalls'],
    ]);
    write('pricing', cache === 'observed' ?
      'Per million tokens, fresh input costs $1, cache reads $0.10, cache writes $1.25 and output $4.' :
      'Per million tokens, all input costs $1 including cache reads and writes. Output costs $4. Only the prices change.');
    for (const [i, saving] of savings.entries()) {
      write('cost-' + i, comparison(saving) + (flagged[i] && saving !== null ? ' (inconclusive)' : ''));
      write('pairs-' + i, 'First passes gained ' + gained[i] + ' · Lost ' + lost[i]);
    }
    write('activity-note', repairs ?
      'A report counts as received when it reaches a model call. A timely report arrives by the call proposing the first accepted edit. Three repairs per repeat require it. The last row for repairs counts verified fixes that still have all required reports if we ignore automatic checks in the same session.' :
      'These read-only tasks use the same tools and no automatic checks in all three setups. Differences here cannot be credited to a failure example.');
    table('activity', sides, [
      ['Manual test runs', 'manual'],
      ...(repairs ? [
        ['Starting reports attached', 'attached'],
        ['All starting reports received', 'seen'],
        ['Timely automatic reports on required cases', 'requestedEarly'],
        ['Timely examples received', 'beforeEdit'],
        ['Automatic first-save checks', 'savedChecks'],
        ['First-save reports received', 'savedSeen'],
        ['Passing reports received after final save', 'after'],
        ['Working fixes', 'executable'],
        ['Verified with manual reports alone', 'manualCredit'],
      ] : []),
      ...(workload === 'code' ? [['Estimated cost per working file', s => money(s.costPerWorkingFile)]] : []),
      ...(workload === 'code' ? [] : [['Required sources received', 'consulted']]),
    ]);
    table('usage', sides, [
      ['Metered calls', 'calls'], ['Calls missing usage', 'unknownCalls'],
      ['Fresh input', 'input'], ['Cache reads', 'cacheRead'], ['Cache writes', 'cacheWrite'], ['Output', 'output'],
    ]);
  }
  function show() {
    try {
      update();
      get('dashboard').hidden = false;
      get('fallback').hidden = true;
    } catch {
      get('dashboard').hidden = true;
      get('fallback').hidden = false;
    }
  }
  for (const id of ['agent', 'workload', 'repeat', 'cache']) get(id).addEventListener('change', show);
  show();
})();
