'use strict';

const workspaceView = (() => {
  const repairStudies = new Set(['precheck', 'snippet', 'onsave', 'compact']);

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

  function compactDecision(report, agent, groups, count) {
    const rows = Object.values(groups);
    const wrong = rows.reduce((n, g) => n + g.optimized.wrong, 0);
    const audit = report.selection.eligible ? 'The separate role selection audit passed.' :
      'The separate role selection audit blocks rollout for both clients.';
    const issue = wrong ? ' Compact chose the wrong role in ' + wrong + (wrong === 1 ? ' project session.' : ' project sessions.') : '';
    const incomplete = rows.some(g => g.baseline.unknownCalls || g.optimized.unknownCalls);
    const outcome = incomplete ? 'Missing charges make this comparison inconclusive.' :
      count + ' of ' + Object.keys(groups).length + ' workloads met the target overall and in both repeats at both prices.';
    return audit + issue + ' ' + outcome + (report.qualifies[agent] ? ' Repeat independently before rollout.' : ' Keep the standard role.');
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

  function hasTwoRepeats(report, valid) {
    return !!report?.qualifies && ['observed', 'cold'].every(mode => ['codex', 'claude'].every(agent => {
      const groups = report.results?.[mode]?.[agent];
      return ['code', 'classification', 'extraction', 'writing'].every(id => {
        const group = groups?.[id];
        return Array.isArray(group?.byRepeat) && group.byRepeat.length === 2 &&
          group.byRepeat.every((row, i) => row?.repeat === i + 1) &&
          [group, ...group.byRepeat].every(row => [row?.baseline, row?.optimized].every(r => r && valid(r, id)));
      });
    }));
  }

  const hasSnippet = report => hasTwoRepeats(report, (r, id) => id !== 'code' || r.edits && r.costs);
  const hasOnSave = report => hasTwoRepeats(report, r =>
    ['runs', 'passed', 'failed', 'unavailable', 'received', 'executable', 'verified', 'missed',
      'manual', 'asked', 'implicit', 'named', 'unnamed'].every(key => Number.isSafeInteger(r.checks?.[key])) &&
    Number.isSafeInteger(r.shown) && Number.isSafeInteger(r.toolCounts?.check));

  function hasCompact(report) {
    const selection = report?.selection;
    const counts = (row, keys) => keys.every(key => Number.isSafeInteger(row?.[key]) && row[key] >= 0);
    return typeof selection?.eligible === 'boolean' && ['codex', 'claude'].every(agent => typeof report.qualifies?.[agent] === 'boolean') &&
      ['code', 'extraction', 'classification', 'writing', 'controls'].every(key => {
        const row = selection.tally?.[key];
        return counts(row, ['requests', 'correctGuide', 'unchanged', 'wrong']) &&
          row.requests === (key === 'controls' ? 48 : 12) && row.correctGuide + row.unchanged + row.wrong === row.requests;
      }) && hasTwoRepeats(report, (r, id) =>
        counts(r, ['shown', 'wrong', 'consulted', 'required', 'missedSource']) && (id !== 'code' ||
          counts(r, ['publicPassed', 'publicFailed', 'gained', 'lost']) &&
          counts(r.edits, ['full', 'fullRejected', 'partial', 'rejected', 'targeted', 'targetedPass',
            'executable', 'verified', 'missedCheck']) &&
          ['named', 'unnamed', 'asked', 'implicit'].every(key => counts(r.edits[key], ['attempts', 'first']))));
  }

  function onSaveRows(repairSum) {
    const count = key => repairSum(r => r.checks[key]);
    // Four of eight projects name the file and four explicitly request tests.
    // Each split keeps its full denominator even for interrupted attempts.
    const split = (label, key) => [label, repairSum(r => r.checks[key] + '/' + r.attempts / 2), String];
    return {
      repairs: [
        ['Attempts', repairSum(r => r.attempts)],
        ['Saved an edit', repairSum(r => r.edited)],
        ['Passed public tests', repairSum(r => r.publicPassed)],
        ['Passed all ten tests', count('executable')],
        ['Verified final save', count('verified')],
        ['Missed requested check', count('missed')],
        ['Manual checks only', count('manual')],
        ['Completed requests', repairSum(r => r.first)],
      ],
      checks: [
        ['Agent check calls', repairSum(r => r.toolCounts.check)],
        ['Automatic passes', count('passed')],
        ['Automatic failures', count('failed')],
        ['Result unavailable', count('unavailable')],
        ['Results received', count('received')],
        ['Automatic runs', count('runs')],
      ],
      slices: [
        split('File named', 'named'), split('File unspecified', 'unnamed'),
        split('Tests requested', 'asked'), split('Tests unspecified', 'implicit'),
      ],
    };
  }

  function editRows(repairSum, compact) {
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
        ...(compact ? [['Targeted attempts', edits('partial')]] : []),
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
        [compact ? 'Role selected' : 'Tip shown', repairSum(r => r.shown)],
        ['Saved an edit', repairSum(r => r.edited)],
        ['Saved a targeted edit', edits('targeted')],
        ['Correct with targeted edit', edits('targetedPass')],
        ...(compact ? [
          ['Failed public tests', repairSum(r => r.publicFailed)],
          ['Passed public tests', repairSum(r => r.publicPassed)],
        ] : []),
        ['Passed all ten tests', edits('executable')],
        ['Passing check after save', edits('verified')],
        ['Missed required check', edits('missedCheck')],
        [compact ? 'Completed requests' : 'Correct repairs', repairSum(r => r.first)],
      ],
    };
  }

  function breakdown(reports, scope, round, study = 'workspace') {
    const native = study === 'native';
    const guides = native || study === 'guided' || study === 'steady';
    const precheck = study === 'precheck';
    const snippet = study === 'snippet';
    const onsave = study === 'onsave';
    const compact = study === 'compact';
    const repairStudy = repairStudies.has(study);
    const mixed = guides || repairStudy || ['desk', 'checked', 'linked', 'map'].includes(study);
    const groups = scope === 'all' ? Object.values(reports) : [reports[scope]];
    const selected = g => round === 'all' ? g : g.byRepeat.find(r => r.repeat === Number(round));
    const runs = study === 'map' && round === 'matched' ?
      groups.flatMap(g => g.byRepeat.filter(r => r.repeat <= 3)) :
      groups.map(selected);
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
    const includeRepairs = repairStudy && ['all', 'code'].includes(scope);
    const repairSum = field => sides.map(arm => field(selected(reports.code)[arm]));
    const detail = includeRepairs && !precheck ? (onsave ? onSaveRows(repairSum) : editRows(repairSum, compact)) : null;
    const repairCosts = includeRepairs && (precheck || snippet) ? [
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
          ...(!repairStudy || precheck ? [['Missed lookup', sum(r => r.noLookup)]] : []),
          [onsave ? 'Agent called check' : study === 'checked' ? 'Requested checks' : 'Ran checks', sum(r => r.checked)],
          ...(onsave ? [['Saw automatic result', sum(r => r.shown)]] : []),
        ] : [[study === 'sources' ? 'No lookup credit' : 'No content read', sum(r => r.noLookup)]]),
        ['Edited a file', sum(r => r.edited)],
        ['Call limit reached', sum(r => r.statuses.limit)],
        ['Client exits', sum(r => r.statuses.exit)],
        ...(mixed ? [
          ...(!onsave && !compact ? [['Avg. first input', firstInput(), n => n === null ? '—' : number(n)]] : []),
          ['Metered calls', sum(r => r.calls)],
          [study === 'map' || repairStudy ? 'Sessions with unknown usage' : 'Unverified calls', sum(r => r.unknownCalls)],
        ] : [['Model calls', sum(r => r.calls)]]),
        ['Fresh input tokens', sum(r => r.input)],
        ['Cache reads', sum(r => r.cacheRead)],
        ['Cache writes', sum(r => r.cacheWrite)],
        ['Output tokens', sum(r => r.output)],
        [mixed ? 'Known spend' : 'Trial spend', sum(r => r.variableCost), dollars],
        ...(repairStudy || ['linked', 'steady', 'native', 'map'].includes(study) ? [['Cost per pass', costPerPass(), dollars]] : []),
      ],
      repairCosts,
      // Use the grader’s rate for a single workload to keep its rounding
      // at the 30% threshold identical in the summary and the cards.
      savings: runs.length === 1 ? runs[0].savings : undefined,
      changes: includeRepairs ? [repairSum(r => r.gained)[1], repairSum(r => r.lost)[1]] : [],
      writes: detail?.writes ?? [],
      checks: detail?.checks ?? [],
      slices: detail?.slices ?? [],
      repairs: detail ? detail.repairs : includeRepairs ? [
        ['Attempts', repairSum(r => r.attempts)],
        ['Example shown', sum(r => r.shown)],
        ['Saved an edit', sum(r => r.edited)],
        ['Agent ran checks', repairSum(r => r.checked)],
        ['Failed public tests', sum(r => r.publicFailed)],
        ['Passed public tests', sum(r => r.publicPassed)],
        ['Correct repairs', repairSum(r => r.first)],
        ['Correct with example', sum(r => r.shownPassed)],
      ] : [],
      sources: study === 'map' || precheck || compact ? [
        ['Document required', sum(r => r.required)],
        ['Document verified', sum(r => r.required - r.missedSource)],
        ['Passed with document', sum(r => r.required ? r.filePassed : 0)],
        ['Document unconfirmed', sum(r => r.missedSource)],
        ['Original code read', sum(r => r.required ? 0 : r.consulted)],
      ] : [],
      subsets: mixed && !snippet && !onsave ? [
        ['Self-contained', passes('inlinePassed', 'inline'), String],
        ['Needs a file', passes('filePassed', 'fileTasks'), String],
      ] : [],
      feedback: study === 'checked' ? [
        ['Passed', sum(r => r.autoPass)],
        ['Failed', sum(r => r.autoFail)],
        ['Unavailable', sum(r => r.unavailable)],
      ] : [],
      guided: compact ? [
        ['Role selected', sum(r => r.shown)],
        ['Wrong role', sum(r => r.wrong)],
        ['No metered change', sum(r => r.attempts - r.shown)],
      ] : guides ? [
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
        [onsave ? 'Agent check calls' : 'Run checks', sum(r => r.toolCounts.check)],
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
    const two = repairStudies.has(study);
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
    const { usage, files, sources, repairs, repairCosts, savings, changes, writes, checks, slices, subsets,
      actions, feedback, outcomes, guided, pairs, delivery, spend } =
      breakdown(reports, scope.value, round.value, study);
    const note = document.getElementById('save-outcomes');
    note.textContent = outcomes;
    note.hidden = !outcomes;
    fill('workspace-usage', usage);
    if (files.length) fill('workspace-files', files);
    const repairStudy = repairStudies.has(study);
    if (repairStudy) document.getElementById(study + '-panel').hidden = !repairs.length;
    if (study === 'onsave') document.getElementById('onsave-detail').hidden = !repairs.length;
    if (study === 'snippet' || study === 'compact') document.getElementById(study + '-edits').hidden = !repairs.length;
    if (repairs.length) {
      fill(study + '-repairs', repairs);
      const costs = repairCosts.map(([name, calls, spends]) => [name,
        calls.map((n, i) => number(n) + ' · ' + dollars(spends[i])), String]);
      if (costs.length) fill(study + '-spend', costs);
      document.getElementById(study + '-changes').textContent = 'On the same tasks in the same repeats, ' + label + ' gained ' +
        number(changes[0]) + (changes[0] === 1 ? ' correct repair' : ' correct repairs') +
        ' and lost ' + number(changes[1]) + ' compared with Standard.';
      if (slices.length) {
        if (writes.length) fill(study + '-writes', writes);
        if (checks.length) fill('onsave-checks', checks);
        fill(study + '-slices', slices);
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
        study === 'onsave' || study === 'compact' ? 'Estimated cost per pass was ' + change(savings ?? 1 - b / a).toLowerCase() + '.' :
        'Estimated cost per pass ' + (Math.abs(b / a - 1) < 0.0005 ? 'changed by less than 0.1%.' :
          (b > a ? 'rose ' : 'fell ') + (Math.abs(b / a - 1) * 100).toFixed(1) + '%.');
      const split = ['all', '4'].includes(round.value) && Object.values(reports).some(g => g.splitPath);
      const caveat = study === 'compact' ? (scope.value === 'all' ?
        ' This combines all four workloads. The target applies to each workload separately.' :
        ' Every session counts, including those that kept the default role.') :
        scope.value === 'all' ? ' This includes controls and cannot establish a saving on repairs.' :
        study === 'onsave' ? (scope.value === 'code' ? ' Every attempt counts, including repairs with no saved edit.' :
          ' Controls have no editable file. Differences may reflect cache history or generation.') :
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
      if (pairs.length) fill('guide-matched', pairs);
      const audit = auditRows(selection);
      const total = audit.reduce((sum, [, [requests]]) => sum + requests, 0);
      const native = study === 'native';
      const compact = study === 'compact';
      document.getElementById('workspace-guided').caption.textContent =
        compact ? 'Role selection in project sessions' : native ? 'Hook reminders in project sessions' : 'Guide use in project sessions';
      document.getElementById('guide-audit').caption.textContent =
        compact ? 'Role selection on ' + total + ' separate requests' :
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

  return { checkedPair, linkedPair, mapPair, repairSubset, hasSnippet, hasOnSave, hasCompact, linkedAuditRows, auditRows, guidedDecision, compactDecision, nativeSourceStatus, breakdown, repeats, show, annotate };
})();
