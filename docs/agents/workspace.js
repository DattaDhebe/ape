'use strict';

const workspaceView = (() => {
  function checkedPair(report, pair) {
    return [report[pair], pair === 'role' ? 'Short' : 'Short + checks', pair === 'feedback' ? 'Short' : 'Standard'];
  }

  function linkedPair(report, pair) {
    return [report[pair], pair === 'role' ? 'Short' : 'Short + file', pair === 'attachment' ? 'Short' : 'Standard'];
  }

  function mapPair(report, pair) {
    return [report[pair], pair === 'map' ? 'Map' : 'Map + role', pair === 'role' ? 'Map' : 'Standard'];
  }

  function linkedAuditRows({ tally }) {
    const { requested, correct, missed, wrong, controls, unwanted } = tally;
    return [
      ['Requests', [requested, controls]],
      ['Correct file', [correct, '—']],
      ['No file', [missed, controls - unwanted]],
      ['Wrong or unwanted', [wrong, unwanted]],
    ];
  }

  function auditRows({ tally }) {
    const labels = {
      code: 'Code fixes', extraction: 'Extraction', classification: 'Classification', writing: 'Writing', controls: 'Controls',
    };
    return Object.entries(labels).map(([key, label]) => {
      const { requests, correctGuide, unchanged, wrong } = tally[key];
      return [label, [requests, correctGuide, unchanged, wrong]];
    });
  }

  function guidedDecision(selection, reports, count, sources) {
    const groups = Object.values(reports);
    const native = typeof sources === 'boolean';
    const subject = native ? 'The hook selection audit' : 'The guide selection audit';
    const audit = subject + (selection.eligible ? ' passed.' : ' blocks rollout for both clients.');
    const sourceIssue = sources === false ? ' A reminder misidentified the source of a project task.' : '';
    const comparison = groups.some(g => g.baseline.unknownCalls || g.optimized.unknownCalls) ?
      'Missing charges make the cost comparison inconclusive.' :
      count + ' of ' + groups.length + ' workloads cleared the 30% savings and accuracy checks in every repeat at both prices.';
    return audit + sourceIssue + ' ' + comparison + (native ? ' Keep the hook off.' : ' Keep the standard role.');
  }

  function nativeSourceStatus(sources) {
    return sources ? 'All selected reminders matched the project tasks’ source requirements.' :
      'At least one reminder got the source requirement wrong, blocking rollout for both clients.';
  }

  function outcomes(saves) {
    if (!saves) return '';
    const { failedFirst, revised, recovered, lastPublicPass, accepted, missing } = saves;
    const first = failedFirst
      ? 'Of ' + failedFirst + ' that failed public tests on the first save, ' + revised +
        ' had another edit and ' + recovered + ' passed full grading.'
      : 'No recorded first save failed a public test.';
    const last = lastPublicPass
      ? ' Of ' + lastPublicPass + ' with a final save that passed public tests, ' + accepted + ' passed full grading.'
      : '';
    return 'Repair sessions · ' + first + last + (missing ? ' Missing tool history in ' + missing + '.' : '');
  }

  function hasSnippet(report) {
    return !!report?.qualifies && ['observed', 'cold'].every(mode => ['codex', 'claude'].every(agent => {
      const groups = report.results?.[mode]?.[agent];
      const code = groups?.code;
      return ['code', 'classification', 'extraction', 'writing'].every(id => groups?.[id]?.byRepeat?.length === 2) &&
        [code, ...code.byRepeat].every(row => [row.baseline, row.optimized].every(r => r?.edits && r.costs));
    }));
  }

  function snippetRows(repairSum) {
    const edits = key => repairSum(r => r.edits[key]);
    const split = (label, key) => {
      const total = repairSum(r => r.edits[key].attempts);
      const passed = repairSum(r => r.edits[key].first);
      return [label, passed.map((n, i) => n + '/' + total[i]), String];
    };
    return {
      writes: [
        ['Full saves', repairSum(r => r.edits.full - r.edits.fullRejected)],
        ['Full writes rejected', edits('fullRejected')],
        ['Targeted saves', repairSum(r => r.edits.partial - r.edits.rejected)],
        ['Targeted edits rejected', edits('rejected')],
        ['All write attempts', repairSum(r => r.edits.full + r.edits.partial)],
      ],
      slices: [
        split('File named', 'named'), split('File unspecified', 'unnamed'),
        split('Tests requested', 'asked'), split('Tests unspecified', 'implicit'),
      ],
      repairs: [
        ['Attempts', repairSum(r => r.attempts)],
        ['Tip shown', repairSum(r => r.shown)],
        ['Saved an edit', repairSum(r => r.edited)],
        ['Saved a targeted edit', edits('targeted')],
        ['Correct with targeted edit', edits('targetedPass')],
        ['Passed all ten tests', edits('executable')],
        ['Passing check after save', edits('verified')],
        ['Missed required check', edits('missedCheck')],
        ['Correct repairs', repairSum(r => r.first)],
      ],
    };
  }

  function breakdown(reports, scope, round, study = 'workspace') {
    const native = study === 'native';
    const guides = native || study === 'guided' || study === 'steady';
    const precheck = study === 'precheck';
    const snippet = study === 'snippet';
    const mixed = guides || precheck || snippet || ['desk', 'checked', 'linked', 'map'].includes(study);
    const groups = scope === 'all' ? Object.values(reports) : [reports[scope]];
    const runs = round === 'all' ? groups : study === 'map' && round === 'matched' ?
      groups.flatMap(g => g.byRepeat.filter(r => r.repeat <= 3)) :
      groups.map(g => g.byRepeat.find(r => r.repeat === Number(round)));
    const sides = ['baseline', 'optimized'];
    const sum = field => sides.map(arm => runs.reduce((n, run) => n + field(run[arm]), 0));
    function matched(key, label) {
      const count = field => sum(row => row[key]?.[field] ?? 0);
      const attempts = count('attempts');
      const first = count('first');
      const unknown = count('unknown');
      const cost = count('spend').map((value, i) => first[i] && !unknown[i] ? value / first[i] : null);
      return [
        [label + ' passes', first.map((n, i) => attempts[i] ? n + '/' + attempts[i] : '—'), String],
        [label + ' tokens', count('tokens').map((n, i) => unknown[i] ? null : n), n => n === null ? '—' : number(n)],
        [label + ' cost/pass', cost, dollars],
      ];
    }
    const passes = (correct, total) => {
      const totals = sum(run => run[total]);
      return sum(run => run[correct]).map((n, i) => totals[i] ? n + '/' + totals[i] : '—');
    };
    const firstInput = () => {
      const attempts = sum(r => r.attempts);
      return sum(r => r.initialInput).map((n, i) =>
        !attempts[i] || runs.some(run => run[sides[i]].initialInput == null) ? null : Math.round(n / attempts[i]));
    };
    function costPerPass(first = sum(r => r.first)) {
      // One attempt per session and no paid setup in this study.
      const unknown = sum(r => r.unknownCalls);
      return sum(r => r.variableCost).map((cost, i) => first[i] && !unknown[i] ? cost / first[i] : null);
    }
    const includeRepairs = (precheck || snippet) && ['all', 'code'].includes(scope);
    const repairSum = field => sum(r => r.costs ? field(r) : 0);
    const edits = includeRepairs && snippet ? snippetRows(repairSum) : null;
    const repairCosts = includeRepairs ? [
      ['Correct repair', 'correct'], ['No saved edit', 'noSave'], ['Failed public tests', 'failedPublic'],
      ['Other failed repair', 'other'], ['Interrupted', 'interrupted'],
    ].map(([label, key]) => [label, repairSum(r => r.costs[key].calls),
      repairSum(r => r.costs[key].spend)]) : [];
    // The study rejects any cleanup that changed an already correct reply.
    const before = study === 'steady' ? sum(r => r.first - r.recovered) : null;
    return {
      pairs: guides ? [...matched('selected', 'Selected'), ...matched('fallback', 'Fallback')] : [],
      spend: native ? [
        ['Pass · first call', sum(r => r.spendByCall.passed.first), dollars],
        ['Pass · later calls', sum(r => r.spendByCall.passed.later), dollars],
        ['Fail · first call', sum(r => r.spendByCall.failed.first), dollars],
        ['Fail · later calls', sum(r => r.spendByCall.failed.later), dollars],
      ] : [],
      delivery: study === 'steady' ? [
        ['JSON replies changed', sum(r => r.delivered)],
        ['Passes recovered', sum(r => r.recovered)],
        ['Passes before cleanup', before],
        ['Cost/pass before cleanup', costPerPass(before), dollars],
      ] : [],
      outcomes: study === 'checked' ? outcomes(runs.find(r => r.optimized.saves)?.optimized.saves) : '',
      usage: [
        ['Sessions', sum(r => r.attempts)],
        ...(study === 'sources' ? [['Correct results', sum(r => r.correct)]] : []),
        ['First passes', sum(r => r.first)],
        ...(mixed ? [
          ['Read or found content', sum(r => r.modelReads)],
          ...(!snippet ? [['Missed lookup', sum(r => r.noLookup)]] : []),
          [study === 'checked' ? 'Requested checks' : 'Ran checks', sum(r => r.checked)],
        ] : [[study === 'sources' ? 'No lookup credit' : 'No content read', sum(r => r.noLookup)]]),
        ['Edited a file', sum(r => r.edited)],
        ['Call limit reached', sum(r => r.statuses.limit)],
        ['Client exits', sum(r => r.statuses.exit)],
        ...(mixed ? [
          ['Avg. first input', firstInput(), n => n === null ? '—' : number(n)],
          ['Metered calls', sum(r => r.calls)],
          [study === 'map' || precheck || snippet ? 'Sessions with unknown usage' : 'Unverified calls', sum(r => r.unknownCalls)],
        ] : [['Model calls', sum(r => r.calls)]]),
        ['Fresh input tokens', sum(r => r.input)],
        ['Cache reads', sum(r => r.cacheRead)],
        ['Cache writes', sum(r => r.cacheWrite)],
        ['Output tokens', sum(r => r.output)],
        [mixed ? 'Known spend' : 'Trial spend', sum(r => r.variableCost), dollars],
        ...(['linked', 'steady', 'native', 'map', 'precheck', 'snippet'].includes(study) ? [['Cost per pass', costPerPass(), dollars]] : []),
      ],
      repairCosts,
      changes: includeRepairs ? [repairSum(r => r.gained)[1], repairSum(r => r.lost)[1]] : [],
      writes: edits?.writes ?? [],
      slices: edits?.slices ?? [],
      repairs: edits ? edits.repairs : includeRepairs ? [
        ['Attempts', repairSum(r => r.attempts)],
        ['Example shown', sum(r => r.shown)],
        ['Saved an edit', sum(r => r.edited)],
        ['Agent ran checks', repairSum(r => r.checked)],
        ['Failed public tests', sum(r => r.publicFailed)],
        ['Passed public tests', sum(r => r.publicPassed)],
        ['Correct repairs', repairSum(r => r.first)],
        ['Correct with example', sum(r => r.shownPassed)],
      ] : [],
      sources: study === 'map' || precheck ? [
        ['Document required', sum(r => r.required)],
        ['Document verified', sum(r => r.required - r.missedSource)],
        ['Passed with document', sum(r => r.required ? r.filePassed : 0)],
        ['Document unconfirmed', sum(r => r.missedSource)],
        ['Original code read', sum(r => r.required ? 0 : r.consulted)],
      ] : [],
      subsets: mixed && !snippet ? [
        ['Self-contained', passes('inlinePassed', 'inline'), String],
        ['Needs a file', passes('filePassed', 'fileTasks'), String],
      ] : [],
      feedback: study === 'checked' ? [
        ['Passed', sum(r => r.autoPass)],
        ['Failed', sum(r => r.autoFail)],
        ['Unavailable', sum(r => r.unavailable)],
      ] : [],
      guided: guides ? [
        [native ? 'Reminder selected' : 'Guide selected', sum(r => r.guided)],
        [native ? 'Passed with reminder' : 'Passed with guide', sum(r => r.guidedPassed)],
        [native ? 'Wrong task' : 'Wrong guide', sum(r => r.wrong)],
        [native ? 'No reminder' : 'Default role', sum(r => r.attempts - r.guided)],
      ] : [],
      files: study === 'sources' || study === 'linked' ? [
        ['File attached', sum(r => r.attached)],
        ...(study === 'linked' ? [['Delivery only', sum(r => r.attachmentOnly)]] : []),
        ['Wrong file', sum(r => r.wrongSource)],
        ...(study === 'sources' ? [['Tool lookup hit', sum(r => r.modelReads)]] : []),
        ['Attached bytes', sum(r => r.sourceBytes)],
      ] : [],
      actions: [
        ['List files', sum(r => r.toolCounts.list_files)],
        ['Search', sum(r => r.toolCounts.search)],
        ['Read file', sum(r => r.toolCounts.read_file)],
        ['Write file', sum(r => r.toolCounts.write_file)],
        ['Run checks', sum(r => r.toolCounts.check)],
        ['Invalid calls', sum(r => r.toolCounts.invalid)],
        ['All actions', sum(r => r.tools)],
        ['Unsuccessful', sum(r => r.toolFailures)],
        ['Tool output bytes', sum(r => r.bytes)],
      ],
    };
  }

  function fill(id, rows) {
    const body = document.getElementById(id).tBodies[0];
    body.replaceChildren();
    for (const [label, values, format = number] of rows) {
      const row = newRow(body, label);
      for (const n of values) row.insertCell().textContent = format(n);
    }
  }

  function repairSubset(code, selection) {
    const row = selection === 'all' ? code : code.omissions[Number(selection)];
    const sides = [row.baseline, row.optimized];
    return {
      rows: [
        ['First passes', sides.map(r => r.first + '/' + r.attempts), String],
        ['Cost per pass', sides.map(r => r.costPerSuccess), dollars],
      ],
      savings: row.savings,
    };
  }

  function repeats(study) {
    const round = document.getElementById('workspace-round');
    const two = study === 'precheck' || study === 'snippet';
    const third = round.querySelector('[value="3"]');
    if (!two && !third) round.add(new Option('3', '3'));
    if (two && third) {
      if (round.value === '3') round.value = 'all';
      third.remove();
    }
    const fourth = round.querySelector('[value="4"]');
    const four = ['steady', 'native', 'map'].includes(study);
    if (four && !fourth) round.add(new Option('4', '4'));
    if (!four && fourth) {
      if (round.value === '4') round.value = 'all';
      fourth.remove();
    }
    const matched = round.querySelector('[value="matched"]');
    if (study === 'map' && !matched) round.add(new Option('1–3 together', 'matched'));
    if (study !== 'map' && matched) {
      if (round.value === 'matched') round.value = 'all';
      matched.remove();
    }
    round.options[0].textContent = four ? 'All four' : two ? 'Both' : 'All three';
  }

  function show(reports, study, label, baseline = 'Standard', selection) {
    const info = document.getElementById('workspace-info');
    for (const node of info.querySelectorAll('[data-study]')) node.hidden = !node.dataset.study.split(' ').includes(study);
    for (const header of info.querySelectorAll('.route-grid thead th:nth-child(2)')) header.textContent = baseline;
    for (const header of info.querySelectorAll('.route-grid thead th:last-child')) header.textContent = label;
    const scope = document.getElementById('workspace-scope');
    const round = document.getElementById('workspace-round');
    const { usage, files, sources, repairs, repairCosts, changes, writes, slices, subsets, actions, feedback, outcomes, guided, pairs, delivery, spend } =
      breakdown(reports, scope.value, round.value, study);
    const note = document.getElementById('save-outcomes');
    note.textContent = outcomes;
    note.hidden = !outcomes;
    fill('workspace-usage', usage);
    if (files.length) fill('workspace-files', files);
    const repairStudy = study === 'precheck' || study === 'snippet';
    if (repairStudy) document.getElementById(study + '-panel').hidden = !repairs.length;
    if (study === 'snippet') document.getElementById('snippet-edits').hidden = !repairs.length;
    if (repairs.length) {
      fill(study + '-repairs', repairs);
      const costs = repairCosts.map(([name, calls, spends]) => [name,
        calls.map((n, i) => number(n) + ' · ' + dollars(spends[i])), String]);
      fill(study + '-spend', costs);
      document.getElementById(study + '-changes').textContent = 'On the same tasks in the same repeats, ' + label + ' gained ' +
        number(changes[0]) + ' correct repairs and lost ' + number(changes[1]) + ' compared with Standard.';
      if (study === 'snippet') {
        fill('snippet-writes', writes);
        fill('snippet-slices', slices);
      } else {
        const details = document.getElementById('precheck-sensitivity');
        details.hidden = round.value !== 'all';
        if (!details.hidden) {
          const exclude = document.getElementById('precheck-exclude');
          const subset = repairSubset(reports.code, exclude.value);
          fill('precheck-subset', subset.rows);
          document.getElementById('precheck-effect').textContent = 'Estimated change in cost per correct repair · ' +
            change(subset.savings) + '.';
        }
      }
    }
    if (sources.length) fill('map-sources', sources);
    if (study === 'map' || repairStudy) {
      const [a, b] = usage.at(-1)[1];
      const note = document.getElementById(repairStudy ? study + '-outcome' : 'map-cost-note');
      const matched = round.value === 'matched';
      const estimate = !a || b === null ? 'Cost change is undefined for this selection.' :
        'Estimated cost per pass ' + (Math.abs(b / a - 1) < 0.0005 ? 'changed by less than 0.1%.' :
          (b > a ? 'rose ' : 'fell ') + (Math.abs(b / a - 1) * 100).toFixed(1) + '%.');
      const split = ['all', '4'].includes(round.value) && Object.values(reports).some(g => g.splitPath);
      const caveat = scope.value === 'all' ? ' This includes controls and cannot establish a saving on repairs.' :
        scope.value === 'code' ? ' All repair attempts count, including those without a reminder.' :
        ' Control tasks receive no reminder. Differences may reflect cache history or generation.';
      note.textContent = estimate + (repairStudy ? caveat : matched ?
        ' Repeats 1–3 exclude the interrupted round. Their cold starts and setup order are unbalanced.' :
        split ? ' This comparison is inconclusive because project paths changed in repeat four.' : '');
    }
    if (subsets.length) fill('workspace-subsets', subsets);
    if (feedback.length) fill('workspace-feedback', feedback);
    if (delivery.length) fill('steady-delivery', delivery);
    if (spend.length) fill('native-spend', spend);
    if (guided.length) {
      fill('workspace-guided', guided);
      fill('guide-matched', pairs);
      const audit = auditRows(selection);
      const total = audit.reduce((sum, [, [requests]]) => sum + requests, 0);
      const native = study === 'native';
      document.getElementById('workspace-guided').caption.textContent =
        native ? 'Hook reminders in project sessions' : 'Guide use in project sessions';
      document.getElementById('guide-audit').caption.textContent =
        (native ? 'Hook selection on ' : 'Guide selection on ') + total + ' separate held-out requests';
      fill('guide-audit', audit);
    }
    if (study === 'linked') {
      fill('linked-audit', linkedAuditRows(selection));
      document.getElementById('linked-audit-status').textContent = selection.eligible ?
        'The file selector passed the audit.' : 'The file selector failed the audit.';
    }
    fill('workspace-tools', actions);
    document.getElementById('workspace-summary').textContent = scope.selectedOptions[0].textContent + ' · ' +
      (round.value === 'all' ? 'All repeats' : round.value === 'matched' ? 'Repeats 1–3' : 'Repeat ' + round.value) +
      '. Activity and repeat filters affect only these tables. The cards below compare ' +
      round.options[0].textContent.toLowerCase() + ' repeats.';
  }

  function annotate(panel, report, baseline = 'Standard') {
    panel.classList.add('workspace');
    const table = panel.querySelector('table');
    const head = table.tHead.rows[0];
    const calls = document.createElement('th');
    calls.scope = 'col';
    const missing = report.baseline.unknownCalls || report.optimized.unknownCalls;
    calls.textContent = missing ? 'Metered' : 'Calls';
    head.cells[2].textContent = 'Cost per pass';
    head.insertBefore(calls, head.cells[2]);
    const rows = table.tBodies[0].rows;
    rows[0].cells[0].textContent = baseline;
    rows[0].insertCell(2).textContent = number(report.baseline.calls);
    rows[1].insertCell(2).textContent = number(report.optimized.calls);
    panel.querySelector('.repeats thead th:nth-child(2)').textContent = baseline;
    panel.querySelector('.repeats caption').textContent = missing ?
      'First passes, cost per pass and metered calls only' : 'First passes, cost per pass and model calls';
  }

  return { checkedPair, linkedPair, mapPair, repairSubset, hasSnippet, linkedAuditRows, auditRows, guidedDecision, nativeSourceStatus, breakdown, repeats, show, annotate };
})();
