'use strict';

(() => {
  const get = id => document.getElementById(id);
  const write = (id, text) => { get(id).textContent = text; };

  // Mirror the in-memory practice host. The opening trace stays visible
  // after edits so the visitor can compare its results with the final check.
  const listing = get('listing').textContent;
  const report = listing.slice(listing.indexOf('\nProject tests'));
  const modes = ['manual', 'read', 'preview'];
  const introductions = {
    manual: 'Manual lists the file, reads it and requests the tests separately.',
    read: 'Read returns the failing example with the file contents on the first full read.',
    preview: 'Preview includes the file and the failing test in the first listing.',
  };
  let mode, saves;

  function check(minutes, repeats) {
    const passed = Number(minutes === 15) + Number(repeats === 3);
    write('minutes', String(minutes));
    write('repeats', String(repeats));
    write('stage', saves ? 'Save ' + saves : 'Starting settings');
    write('passes', passed + ' of 2 passed');
    for (const [id, ok] of [['interval-test', minutes === 15], ['repeat-test', repeats === 3]]) {
      write(id, ok ? 'Pass' : 'Fail');
      get(id).className = ok ? 'pass' : 'fail';
    }
    if (!saves) {
      write('feedback', introductions[mode] + ' Try saving 15 minutes with 2 repeats to see why the pass count alone can mislead.');
      return;
    }
    const test = saves === 1 && mode !== 'manual' ? 'Automatic check on the first save.' :
      'Manual check after saving.';
    write('feedback', test + (passed === 2 ?
      ' Both tests pass. The interval is now 15 minutes and the repeat count matches the original.' :
      ' The interval now passes. Changing the repeat count to 2 breaks the other test. Restore 3 repeats to pass both.'));
  }
  function restart() {
    mode = modes.find(name => get('mode-' + name).checked) || 'preview';
    saves = 0;
    write('steps', mode === 'preview' ? '1 tool request' : mode === 'read' ? '2 tool requests' : '3 tool requests');
    write('listing', mode === 'preview' ? listing : 'reminders.json');
    get('source').hidden = mode === 'preview';
    write('contents', '{"minutes":10,"repeats":3}' + (mode === 'read' ? report : ''));
    get('checks').hidden = mode !== 'manual';
    check(10, 3);
  }
  for (const name of modes) get('mode-' + name).addEventListener('change', restart);
  get('reset').addEventListener('click', restart);
  for (const [id, repeats] of [['break-repeat', 2], ['fix', 3]]) {
    get(id).addEventListener('click', () => {
      saves++;
      check(15, repeats);
    });
  }
  restart();
  get('modes').hidden = get('edits').hidden = false;

  const { apePreview, previewStats, previewMoney: money } = globalThis;
  if (!apePreview || typeof previewStats !== 'function' || typeof money !== 'function') return;
  const agents = { codex: 'Codex', claude: 'Claude Code' };
  const tasks = { code: 'Code repair', classification: 'Classification', extraction: 'Extraction',
    writing: 'Writing', all: 'All tasks' };
  const labels = ['Manual', 'Read', 'Preview'];
  const integer = n => n.toLocaleString('en-US');
  const known = (s, text) => (s.unknownCalls ? '≥ ' : '') + text;
  function change(value) {
    if (value === null) return 'Undefined';
    if (!value) return 'Same cost';
    const size = Math.abs(value) < .0005 ? '<0.1%' : (100 * Math.abs(value)).toFixed(1) + '%';
    return size + (value > 0 ? ' lower' : ' higher');
  }
  function table(id, sides, measures) {
    const body = get(id);
    body.replaceChildren();
    for (const [label, field] of measures) {
      const row = document.createElement('tr');
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = label;
      row.append(heading);
      sides.forEach((side, index) => {
        const cell = document.createElement('td');
        cell.textContent = typeof field === 'function' ? field(side, index) : integer(side[field]);
        row.append(cell);
      });
      body.append(row);
    }
  }

  function update() {
    const agent = get('agent').value, workload = get('workload').value;
    const repeat = Number(get('repeat').value), cache = get('cache').value;
    const { sides, savings, gained, lost, flagged, inconclusive, agentQualified } =
      previewStats(apePreview, agent, workload, repeat, cache);
    const repairs = workload === 'all' ? previewStats(apePreview, agent, 'code', repeat, cache).sides :
      workload === 'code' ? sides : null;
    write('selection', [agents[agent], tasks[workload], repeat ? 'Round ' + repeat : 'Both rounds'].join(' · '));
    write('verdict', inconclusive ? 'Inconclusive' : workload === 'all' ? 'Combined view' : 'Selected sessions');
    const [manual, read, preview] = sides;
    write('summary', 'Out of ' + manual.attempts + ' first attempts per setup, Manual passed ' + manual.first +
      ', Read passed ' + read.first + ' and Preview passed ' + preview.first + '. ' + (agentQualified ?
        'Preview met the 30% goal across workloads for this agent in this study.' :
        'The study did not establish the 30% goal across workloads for this agent with Preview.'));
    const warnings = [];
    const missing = labels.filter((_, i) => sides[i].unknownCalls);
    const zero = labels.filter((_, i) => !sides[i].first);
    if (missing.length) warnings.push('Missing usage for ' + missing.join(', ') +
      '. Totals show known usage and spend. Interrupted attempts lack tool histories. The cache restarted after each interruption.');
    if (zero.length) warnings.push('No passes for ' + zero.join(', ') + '. Cost per success is undefined.');
    if (inconclusive && !warnings.length) warnings.push(
      'See the results by round for interruptions, missing feedback or disagreement between rounds.');
    write('missing', warnings.join(' '));
    get('missing').hidden = !warnings.length;

    table('performance', sides, [
      ['First passes', s => s.first + ' of ' + s.attempts],
      ['First-attempt accuracy', s => (100 * s.first / s.attempts).toFixed(1) + '%'],
      ['Cost per success', s => money(s.costPerSuccess)],
      ['Total estimated spend', s => known(s, money(s.variableCost))],
      ['Model calls', s => integer(s.calls + s.unknownCalls)],
      ['Total tokens', s => known(s, integer(s.input + s.cacheRead + s.cacheWrite + s.output))],
      ...(repairs ? [
        ['Full reads of repair file', 'fullReads'],
        ['Working fixes', 'executable'],
        ['Verified repairs', (_, i) => repairs[i].first + ' of ' + repairs[i].attempts],
      ] : []),
    ]);
    write('pricing', cache === 'observed' ?
      'Per million tokens, fresh input costs $1, cache reads $0.10, cache writes $1.25 and output $4.' :
      'Per million tokens, all input costs $1 including cache reads and writes. Output costs $4.');
    savings.forEach((value, i) => {
      write('cost-' + i, change(value) + (flagged[i] && value !== null ? ' (inconclusive)' : ''));
      write('pairs-' + i, 'First passes gained ' + gained[i] + ' · Lost ' + lost[i]);
    });
    write('activity-note', repairs ?
      'A preview counts as received when the entire listing reaches a model call. It is timely if it arrives by the call proposing the first accepted edit. Calls through the first save count only sessions that saved a file.' :
      'These read-only tasks received no previews or automatic checks. Differences here cannot establish a benefit from previews.');
    table('activity', sides, [
      ...(repairs ? [
        ['Previews attached', 'listings'],
        ['Previews received', 'previewsSeen'],
        ['Timely previews', 'timelyPreviews'],
        ['Sessions with a save', 'saves'],
        ['Calls through first save', 'toSave'],
        ['Mean calls to first save', s => s.saves ? (s.toSave / s.saves).toFixed(2) : 'Undefined'],
        ['Starting reports received', 'seen'],
        ['Timely reports where required', 'requestedEarly'],
        ['Automatic first-save checks', 'savedChecks'],
        ['First-save reports received', 'savedSeen'],
        ['Passing reports after final save', 'after'],
        ['Passed public tests but failed hidden cases', 'publicOnly'],
        ['Verified with manual reports alone', 'manualCredit'],
        ['Cost per working file', (_, i) => money(repairs[i].costPerWorkingFile)],
      ] : []),
      ['Manual tests', 'manual'],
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
  for (const field of ['agent', 'workload', 'repeat', 'cache']) get(field).addEventListener('change', show);
  show();
})();
