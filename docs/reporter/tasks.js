(() => {
  const get = id => document.getElementById('task-' + id);
  const study = typeof location !== 'undefined' && new URLSearchParams(location.search).get('study');
  const early = study === 'early', paired = study === 'paired', status = study === 'status';
  const contract = study === 'contract', volume = study === 'volume', readback = study === 'readback';
  const attached = paired || readback;
  get('picker').hidden = false;
  if (early || attached || status || contract || volume) {
    for (const id of ['suite-name', study + '-link', 'suite-intro', 'suite-plan']) get(id).hidden = true;
    get('suite-link').hidden = false;
    for (const part of ['name', 'intro', 'plan', 'method']) get(study + '-' + part).hidden = false;
    get('caption').textContent = 'Estimated cost per correct task with ' +
      (readback ? 'test counts on reads and saves' : volume ? 'coding setup and the first 12 pass lines' :
        contract ? 'the task selector' : status ? 'a shorter role and save reminders' :
        paired ? 'paired checks and shorter reports' : 'early test results');
    if (volume) {
      get('report-rule').textContent = 'Every matched first pass must hold. Both setups must receive requested results and large reports. ';
      get('reports-caption').textContent = 'Test reports and pass lines';
    }
    if (contract) {
      get('report-rule').textContent = 'Each task needs the evidence it requested. A hint for the wrong workload fails the comparison. ';
    }
    if (readback) get('report-rule').textContent = 'No matched first pass may be lost. Both setups must receive requested reports. ';
    if (attached || status) get('reports-caption').textContent = status ? 'Saves, reminders and test results' : 'Test activity and results received';
    for (const id of ['summary', 'reports', 'subsets', 'usage', 'rounds']) {
      const cells = get(id).tHead.rows[0].cells;
      cells[1].textContent = status || contract || volume ? 'Standard' : 'On demand';
      cells[2].textContent = readback ? 'Automatic' : volume ? 'APE' : contract ? 'Selector' : status ? 'Reminders' : paired ? 'Paired' : 'Early';
    }
  }
  // Never substitute one study for another when a data file is missing.
  const report = readback ? typeof readbackReport !== 'undefined' && readbackReport :
    volume ? typeof volumeReport !== 'undefined' && volumeReport :
    contract ? typeof contractReport !== 'undefined' && contractReport :
    status ? typeof statusReport !== 'undefined' && statusReport :
    paired ? typeof pairedReport !== 'undefined' && pairedReport :
    early ? typeof earlyReport !== 'undefined' && earlyReport :
    typeof suiteReport !== 'undefined' && suiteReport;
  if (!report?.results) return;
  const labels = {
    beforeAndAfter: 'Tests before and after', afterOnly: 'Tests after only',
    named: 'File named', unnamed: 'File unspecified',
    selfContained: 'Self-contained', focus: '6 passed', green: volume ? '144 passed' : '55 passed',
    mixed: volume ? '144 passed, 1 failed' : '55 passed, 1 failed',
    fromFile: 'Project file required', testReport: 'Test report required',
  };
  const groups = code => code ? ['beforeAndAfter', 'afterOnly', 'named', 'unnamed', ...(volume ? ['focus', 'green'] : [])] :
    contract ? ['selfContained', 'fromFile', 'testReport'] : ['selfContained', 'focus', 'green', 'mixed'];
  const count = n => Number.isSafeInteger(n) && n >= 0;
  const amount = n => Number.isFinite(n) && n >= 0;
  const number = n => n.toLocaleString('en-US');
  const dollars = n => n === null ? 'Undefined' : n > 0 && n < 1e-6 ? '<$0.000001' : '$' + n.toFixed(6);
  const percent = n => (n * 100).toFixed(1) + '%';
  const passes = part => part.first + '/' + part.attempts;
  const arms = ['baseline', 'optimized'];
  const units = ['input', 'cacheRead', 'cacheWrite', 'output'];
  const pricesFor = [...units, 'calls', 'checks'];
  const eligible = r => r.split.beforeAndAfter?.attempts ?? (r.attempts - r.split.selfContained.attempts);

  function pairedCounts(r, automatic) {
    return ['manual', 'attached', 'seen', 'prior', 'post', 'extra', 'repeated', 'strict', 'ready']
      .every(k => count(r[k])) && r.manual + r.attached === r.checks &&
      r.prior + r.post === r.seen && r.seen <= r.attached && r.seen <= r.delivered &&
      r.delivered - r.seen <= r.manual && r.ready === r.sessions && r.ready <= r.attempts &&
      r.ready <= r.delivered && r.strict <= r.first && r.extra <= r.attached &&
      r.repeated <= Math.min(r.attempts, r.manual, r.attached) &&
      (automatic || !r.attached && r.strict === r.first);
  }

  // Client clipping occurs after the reporter builds its output. Count the
  // two operations independently, even when several checks ran in one session.
  function volumeCounts(r, arm, code) {
    const parts = groups(code).map(k => r.split[k]);
    const total = key => parts.reduce((n, part) => n + part[key], 0);
    const factor = code ? 3 : 1;
    return ['clipped', 'lines', 'eligibleLines', 'omitted', 'bytes'].every(k => count(r[k])) &&
      r.clipped <= (arm === 'baseline' ? r.delivered : 0) && r.failed <= r.delivered &&
      r.omitted === (arm === 'optimized' ? r.eligibleLines : 0) &&
      r.lines >= r.eligibleLines + 6 * r.delivered && r.lines - r.eligibleLines <= 12 * r.delivered &&
      r.lines <= 146 * r.delivered && r.clipped * 132 <= r.eligibleLines &&
      r.reportBytes <= r.bytes && r.requested <= r.sessions && r.sessions <= r.delivered &&
      r.delivered <= r.checks && r.sessions <= r.attempts - r.unknownCalls &&
      r.requested <= r.attempts - (r.split.selfContained?.attempts ?? 0) &&
      r.first === r.success && r.first <= r.attempts - r.unknownCalls &&
      parts.every(p => p.first <= p.attempts) && total('attempts') === factor * r.attempts &&
      total('first') === factor * r.first;
  }

  function readbackCounts(r, code) {
    const parts = groups(code).map(k => r.split[k]);
    const total = key => parts.reduce((n, part) => n + part[key], 0);
    return ['finishedWorking', 'verified', 'missedStart', 'missedEnd', 'late', 'publicOnly', 'bytes',
      'multiple', 'multiplePassed', 'multipleLimits', 'multipleCalls', 'ambiguousSaves']
      .every(k => count(r[k])) && r.first === r.success && r.first <= r.attempts - r.unknownCalls &&
      r.late <= r.delivered && r.delivered <= r.checks && r.failed <= r.delivered &&
      r.reportBytes <= r.bytes && r.requested <= r.sessions && r.sessions <= r.attempts &&
      r.multiple <= (code ? r.attempts : 0) && r.multiplePassed + r.multipleLimits <= r.multiple &&
      r.multiplePassed <= r.first && r.multipleCalls <= r.calls && r.multipleLimits <= r.statuses.limit &&
      r.ambiguousSaves <= r.attached - r.seen &&
      r.finishedWorking === r.verified + r.missedStart + r.missedEnd && r.finishedWorking <= r.executable &&
      r.verified === (code ? r.first : 0) && r.executable + r.publicOnly <= (code ? r.attempts : 0) &&
      parts.every(p => p.first <= p.attempts) && total('attempts') === (code ? 2 : 1) * r.attempts &&
      total('first') === (code ? 2 : 1) * r.first;
  }

  function contractCounts(r, arm, workload) {
    const code = workload === 'code';
    const known = r.attempts - r.unknownCalls;
    const parts = groups(code).map(k => r.split[k]);
    const total = key => parts.reduce((n, part) => n + part[key], 0);
    return count(report.falseSelections) && report.falseSelections <= 40 &&
      ['activated', 'wrong', 'sources'].every(k => count(r[k])) &&
      r.activated <= (arm === 'baseline' ? 0 : r.attempts) && r.wrong <= r.activated &&
      (count(r.initialInput) && r.initialInput <= r.input + r.cacheRead + r.cacheWrite ||
        r.initialInput === null && r.unknownCalls > 0) &&
      parts.every(p => p.first <= p.attempts) && total('attempts') === r.attempts * (code ? 2 : 1) &&
      total('first') === r.first * (code ? 2 : 1) &&
      r.sources <= (code ? 0 : r.split.fromFile.attempts) &&
      r.requested <= (code ? r.attempts : r.split.testReport.attempts) &&
      r.sources + r.requested <= known && r.requested <= r.sessions && r.sessions <= r.delivered &&
      (code || (r.sources >= r.split.fromFile.first && r.requested >= r.split.testReport.first)) &&
      ['right', 'wrong', 'other'].every(k => count(r.labels?.[k])) &&
      r.labels.right + r.labels.wrong + r.labels.other === (workload === 'classification' ? known : 0) &&
      (workload !== 'classification' || r.first <= r.labels.right);
  }

  // Keep an incomplete download from displaying a partial comparison.
  function ready(row, workload) {
    const code = workload === 'code';
    if (status || contract) {
      const a = row?.baseline, b = row?.optimized;
      if (!count(a?.only) || !count(b?.only) || a.only > a.first || b.only > b.first ||
          a.first - a.only !== b.first - b.only || a.first + b.only > a.attempts || a.attempts !== b.attempts) return false;
    }
    if (volume || readback) {
      const a = row?.baseline, b = row?.optimized;
      if (!a || !b || !count(row.lost) || !count(row.gained) || row.lost > a.first || row.gained > b.first ||
          a.first - row.lost !== b.first - row.gained || a.first + row.gained > a.attempts ||
          a.attempts !== b.attempts || row.meetsTarget && (row.lost || volume && (!a.eligibleLines || !b.eligibleLines))) return false;
    }
    return typeof row?.inconclusive === 'boolean' && typeof row.meetsTarget === 'boolean' &&
      Array.isArray(row.reasons) && (row.savings === null || Number.isFinite(row.savings)) &&
      arms.every(arm => {
        const r = row[arm];
        return r && ['attempts', 'first', 'unknownCalls', 'calls', 'requested', 'checks', 'sessions',
          'delivered', 'failed', 'reportBytes', 'input', 'cacheRead', 'cacheWrite', 'output',
          'executable', 'before', 'after'].every(k => count(r[k])) && r.attempts > 0 &&
          r.first <= r.attempts && amount(r.variableCost) && count(r.statuses?.exit) && count(r.statuses.limit) &&
          (r.unknownCalls || !r.first ? r.costPerSuccess === null && row.savings === null : amount(r.costPerSuccess)) &&
          groups(code).every(k => count(r.split?.[k]?.first) && count(r.split[k].attempts)) &&
          (!volume || volumeCounts(r, arm, code)) &&
          (!contract || contractCounts(r, arm, workload)) &&
          (!status || ((r.initialInput === null && r.unknownCalls || count(r.initialInput)) &&
            count(r.writes) && count(r.notes) && count(r.reminded) && r.reminded <= r.attempts &&
            r.reminded <= r.notes && r.notes <= r.writes && (code || !r.writes) && (arm === 'optimized' || !r.notes))) &&
          (!attached || pairedCounts(r, code && arm === 'optimized')) &&
          (!readback || readbackCounts(r, code)) &&
          (!early || ['early', 'earlyRuns', 'manual', 'earlyOnly', 'repeated'].every(k => count(r[k])) &&
            r.early <= r.earlyRuns && r.earlyRuns <= (arm === 'optimized' ? eligible(r) : 0) &&
            r.manual + r.earlyRuns === r.checks &&
            r.earlyOnly + r.repeated <= r.early);
      });
  }

  function savings(n) {
    if (n === null) return 'Undefined';
    if (n === 0) return '0.0%';
    const value = Math.abs(n) < 0.0005 ? (Math.abs(n) * 100).toPrecision(1) + '%' : percent(Math.abs(n));
    return (n < 0 ? '−' : '') + value;
  }

  function decision(groups, row, custom) {
    const { baseline: a, optimized: b } = row;
    const reasons = [];
    if (a.unknownCalls || b.unknownCalls) reasons.push('Some model calls could not be priced.');
    if (!a.first || !b.first) reasons.push('At least one setup had no correct completions.');
    if (!a.requested || !b.requested) reasons.push('A setup received no requested test reports.');
    if (volume) {
      if (groups[0].byRepeat.some(r => !r.baseline.eligibleLines || !r.optimized.eligibleLines)) {
        reasons.push('A repeat lacked a matching report above 12 passes in at least one setup.');
      }
      if (groups[0].lost) reasons.push('APE lost at least one matched first pass across the two repeats.');
    }
    if (contract) {
      if (report.falseSelections) reasons.push('The separate control check failed. Automatic hints stay off.');
      if (b.wrong) reasons.push('A hint targeted the wrong workload.');
      if (!b.activated) reasons.push('No hint was selected here. Identical opening requests can still have different cache histories, so differences cannot show a hint’s effect.');
    }
    if (early && !b.early) reasons.push('No session received early results, so this selection cannot show their effect.');
    if (readback) {
      if (groups[0].lost) reasons.push('At least one matched first pass was lost.');
      if (!b.split.beforeAndAfter) reasons.push('This read-only workload received no automatic checks. Differences cannot establish their effect.');
      else if (groups[0].byRepeat.some(r => !r.optimized.prior || !r.optimized.post)) {
        reasons.push('At least one repeat lacked a delivered read or save result.');
      }
    }
    if (paired && b.split.beforeAndAfter && groups[0].byRepeat.some(r => !r.optimized.seen)) {
      reasons.push('In at least one repeat the model received no automatic test results.');
    }
    if (status && b.split.beforeAndAfter && groups[0].byRepeat.some(r => !r.optimized.notes)) {
      reasons.push('A repeat delivered no save reminders.');
    }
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
    if (custom && a.costPerSuccess === 0) reasons.push('Zero baseline cost leaves savings undefined.');
    const scope = custom ? 'At the original study prices across both repeats' : 'Across both prices and repeats';
    return [scope + ', this workload ' + verdict + '.', ...reasons].join(' ');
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

  function prices() {
    const rates = {};
    for (const key of pricesFor) {
      const value = get('rate-' + key).value.trim();
      if (!/^(?:\d{1,7}(?:\.\d{0,6})?|\.\d{1,6})$/.test(value) || Number(value) > 1e6) return null;
      rates[key] = Number(value);
    }
    return rates;
  }

  // These studies have zero setup fees. Reprice each repeat and the pooled
  // counts separately. Never average percentages or alter the study verdict.
  function charge(r, rates) {
    const fees = r.calls * rates.calls + r.checks * rates.checks;
    const variableCost = r.extraCost + fees + units.reduce((sum, k) => sum + r[k] * rates[k], 0) / 1e6;
    return { fees, variableCost };
  }

  function reprice(row, rates) {
    const cost = r => {
      const { fees, variableCost } = charge(r, rates);
      const costPerSuccess = r.unknownCalls || !r.first ? null : variableCost / r.first;
      return { ...r, fees, variableCost, costPerSuccess };
    };
    const baseline = cost(row.baseline), optimized = cost(row.optimized);
    const a = baseline.costPerSuccess, b = optimized.costPerSuccess;
    const savings = a && b !== null ? 1 - b / a : null;
    return { ...row, baseline, optimized, savings };
  }

  function breakdown(key, row, price, custom) {
    const panel = get('breakdown');
    panel.hidden = true;
    const parts = typeof contractParts !== 'undefined' && contractParts?.[key];
    if (!parts || typeof parts.interrupted !== 'boolean') return;
    const rates = custom ?? { input: 1, output: 4, calls: 0, checks: 0,
      cacheRead: price === 'cold' ? 1 : 0.1, cacheWrite: price === 'cold' ? 1 : 1.25 };
    const fields = { tasks: 'attempts', passed: 'first', unknown: 'unknownCalls' };
    for (const arm of arms) {
      const total = row[arm], { selected, fallback } = parts[arm] || {};
      if (!selected || !fallback || selected.tasks !== row.optimized.activated ||
          ![selected, fallback].every(g => g.passed + g.unknown <= g.tasks && amount(g.extraCost)) ||
          ![...Object.keys(fields), ...pricesFor].every(k => count(selected[k]) && count(fallback[k]) &&
            selected[k] + fallback[k] === total[fields[k] || k]) ||
          selected.extraCost + fallback.extraCost !== total.extraCost) return;
    }
    const spend = r => charge(r, rates).variableCost;
    const entries = [];
    for (const [group, name] of [['selected', 'Selected'], ['fallback', 'Unchanged']]) {
      const [a, b] = arms.map(arm => parts[arm][group]);
      entries.push([name + ' passes', [a, b].map(r => r.tasks ? r.passed + '/' + r.tasks : 'No tasks'), b.passed < a.passed],
        [name + ' spend', [a, b].map(r => dollars(spend(r)))]);
    }
    table('parts', entries);
    const { selected, fallback } = parts.baseline;
    const ideal = !parts.interrupted && !row.baseline.unknownCalls && !row.optimized.unknownCalls &&
      typeof coverage === 'function' && coverage({
        tasks: row.baseline.attempts, passed: row.baseline.first, spend: spend(selected) + spend(fallback),
        selected: selected.tasks, selectedPassed: selected.passed, selectedSpend: spend(selected),
        uses: 200, baselineSetup: 0, optimizedSetup: 0,
      });
    get('ceiling').textContent = Number.isFinite(ideal?.bestSavings) ?
      'The hypothetical limit is ' + percent(Math.max(0, ideal.bestSavings)) + ' savings at this price. This assumes every selected task passed for free and all other costs and outcomes stayed at Standard levels.' :
      'The hypothetical savings limit is unavailable for this selection.';
    panel.hidden = false;
  }

  // Exploratory timing only. Keep the two overlapping groups out of the
  // study verdict. Missing or impossible counts suppress this panel alone.
  function recovery(agent, repeat, total, rates) {
    const panel = get('recovery');
    panel.hidden = true;
    if (!Array.isArray(report.recovery) || !total || total.unknownCalls) return;
    const entries = report.recovery.filter(r => r?.agent === agent &&
      r.repeat === (repeat === 'all' ? 'both' : Number(repeat)));
    if (entries.length !== 2) return;
    const rows = ['early', 'delayed'].map(key => entries.find(r => r.timing === key));
    if (!rows.every(r => r && r.attempts === total.attempts && count(r.activations) &&
        r.activations <= total.attempts && count(r.passed) && r.passed <= Math.min(r.activations, total.first) &&
        r.activations - r.passed <= total.attempts - total.first &&
        count(r.uncredited) && r.uncredited <= r.activations &&
        amount(r.extraCost) && r.extraCost <= total.extraCost &&
        pricesFor.every(k => count(r[k]) && r[k] <= total[k]) &&
        r.calls + r.activations <= total.calls && r.checks + r.activations <= total.checks &&
        (r.calls ? r.activations && r.output >= r.calls : !r.checks && !r.extraCost && units.every(k => !r[k])))) return;
    const spend = charge(total, rates).variableCost;
    const costs = rows.map(r => charge(r, rates).variableCost);
    table('recovery-cost', [
      ['Repairs affected', rows.map(r => r.activations + '/' + r.attempts)],
      ['Of those, completed correctly', rows.map(r => number(r.passed))],
      ['Unconfirmed results at that save', rows.map(r => number(r.uncredited))],
      ['Later model calls', rows.map(r => number(r.calls))],
      ['Later test runs', rows.map(r => number(r.checks))],
      ['Estimated cost after that edit', costs.map(dollars)],
      ['Share of repair spend', costs.map(n => spend ? percent(n / spend) : 'Undefined')],
    ]);
    panel.hidden = false;
  }

  function render() {
    const price = get('price').value;
    const custom = price === 'custom';
    const rates = custom ? prices() : null;
    get('rates').hidden = !custom;
    get('rate-warning').hidden = !custom || !!rates;
    const workload = get('workload').value;
    const agent = get('agent').value;
    const repeat = get('repeat').value;
    const code = workload === 'code';
    if (contract) get('reports-caption').textContent = workload === 'classification' ?
      'Hints, evidence and label outcomes' : 'Hints and evidence received';
    const group = p => report.results[p]?.[agent]?.[workload];
    const both = [group('observed'), group('cold')];
    const valid = r => ready(r, workload) && (!custom || arms.every(k => amount(r[k].extraCost) && r[k].setup === 0));
    const complete = both.every(g => valid(g) && Array.isArray(g.byRepeat) &&
      g.byRepeat.length === 2 && g.byRepeat.every((r, i) => r?.repeat === i + 1 && valid(r)) &&
      (!(volume || readback) || ['lost', 'gained'].every(k => g[k] === g.byRepeat[0][k] + g.byRepeat[1][k])));
    get('fallback').hidden = complete;
    get('results').hidden = !complete;
    if (!complete) {
      get('fallback').textContent = 'Results are incomplete for this agent and workload. See the study for details.';
      return;
    }
    if (custom && !rates) {
      get('results').hidden = true;
      return;
    }
    const g = custom ? { ...reprice(both[0], rates), byRepeat: both[0].byRepeat.map(r => reprice(r, rates)) } : group(price);
    const row = repeat === 'all' ? g : g.byRepeat[Number(repeat) - 1];
    const { baseline: a, optimized: b, savings: change } = row;
    get('change').textContent = change === null ? 'Undefined' : !change ? 'Unchanged' :
      savings(Math.abs(change)) + (change > 0 ? ' lower' : ' higher');
    get('verdict').textContent = decision(both, row, custom);
    const pair = format => [format(a), format(b)];
    const counts = (name, key) => [name, pair(r => number(r[key]))];
    if (readback) {
      get('readback-outcome').hidden = false;
      get('readback-outcome').textContent = 'On the same tasks, Automatic gained ' + row.gained +
        (row.gained === 1 ? ' first pass' : ' first passes') + ' and lost ' + row.lost + '.';
      get('readback-comparison').hidden = !code;
      get('recovery').hidden = true;
      if (code) {
        table('readback-repairs', [
          counts('Saved code passed all tests', 'executable'),
          ['Of those, did not finish', pair(r => number(r.executable - r.finishedWorking))],
          counts('Missed early verification', 'missedStart'),
          counts('Missed only final check', 'missedEnd'),
          counts('Fully verified and complete', 'verified'),
          counts('Sessions with multiple saves', 'multiple'),
          counts('Of those, fully complete', 'multiplePassed'),
          counts('Of those, hit the call limit', 'multipleLimits'),
          counts('Model calls in multiple-save sessions', 'multipleCalls'),
        ]);
        const unit = rates ?? { input: 1, cacheRead: price === 'cold' ? 1 : 0.1,
          cacheWrite: price === 'cold' ? 1 : 1.25, output: 4, calls: 0, checks: 0 };
        recovery(agent, repeat, b, unit);
        const fees = [...new Set([0, 0.0005, 0.001, 0.005, 0.01, unit.checks])].sort((x, y) => x - y);
        table('readback-prices', fees.map(fee => {
          const priced = reprice(row, { ...unit, checks: fee });
          return ['$' + fee, [dollars(priced.baseline.costPerSuccess), dollars(priced.optimized.costPerSuccess),
            savings(priced.savings)], false, fee === unit.checks];
        }));
      }
    }
    if (volume) {
      get('volume-outcome').hidden = false;
      const spend = a.unknownCalls || b.unknownCalls ? 'Total spend is unknown.' :
        a.variableCost === b.variableCost ? 'Total spend was unchanged.' :
          'Estimated spend went from ' + dollars(a.variableCost) + ' to ' + dollars(b.variableCost) + '.';
      get('volume-outcome').textContent = 'On the same tasks, APE gained ' + row.gained +
        (row.gained === 1 ? ' first pass' : ' first passes') + ' and lost ' + row.lost + '. ' + spend;
      get('volume-comparison').hidden = false;
      table('volume-lines', [
        counts('Passes in test totals', 'lines'),
        counts('Pass lines beyond 12 per report', 'eligibleLines'),
        counts('Pass lines omitted by APE', 'omitted'),
        ['Pass lines from reporter', pair(r => number(r.lines - r.omitted))],
      ]);
      table('volume-prices', ['all', '1', '2'].map((key, i) => [i ? key : 'Both',
        both.map(group => savings((i ? group.byRepeat[i - 1] : group).savings)), false, repeat === key]));
    }
    if (contract) breakdown([agent, workload, repeat].join('/'), row, price, rates);
    table('summary', [
      ['Estimated cost per pass', pair(r => dollars(r.costPerSuccess))],
      ['First passes', pair(passes), b.first < a.first],
      ...(attached && code ? [[readback ? 'Manual-only passes' : 'Passes without automatic results', pair(r => r.strict + '/' + r.attempts),
        b.strict < a.strict]] : []),
      ...(status || contract ? [counts('Passed only in this setup', 'only')] : []),
      ...(volume || readback ? [['Passed only in this setup', [number(row.lost), number(row.gained)]]] : []),
      ['First-pass accuracy', pair(r => percent(r.first / r.attempts))],
      ['Failed tasks', pair(r => number(r.attempts - r.first))],
      ['Known spend', pair(r => dollars(r.variableCost))],
      counts('Metered calls', 'calls'),
      ...(custom && (rates.calls || rates.checks) ? [
        counts('Test requests', 'checks'),
        ['Extra fees in spend', pair(r => dollars(r.fees))],
      ] : []),
    ]);
    table('reports', [
      ...(contract ? [
        ['Sessions with a hint', pair(r => r.activated + '/' + r.attempts)],
        counts('Hints for the wrong workload', 'wrong'),
        ...(!code ? [['Requested files seen', pair(r => r.sources + '/' + r.split.fromFile.attempts)]] : []),
        ['Requested reports seen', pair(r => r.requested + '/' + (code ? r.attempts : r.split.testReport.attempts))],
      ] : [['Requested reports seen', pair(r => r.requested + '/' + (r.attempts - (r.split.selfContained?.attempts ?? 0)))]]),
      ...(status && code ? [
        counts('Successful saves', 'writes'), counts('Save reminders received', 'notes'),
        counts('Sessions with a reminder', 'reminded'),
      ] : []),
      counts('Sessions with a report', paired ? 'ready' : 'sessions'),
      ...(attached ? [
        counts('Agent test calls', 'manual'),
        ...(code ? [
          counts('Automatic test runs', 'attached'),
          counts('Automatic results received', 'seen'),
          counts(readback ? 'First-read results received' : 'Before-save results received', 'prior'),
          counts('After-save results received', 'post'),
          ...(readback ? [counts('Results too late for early credit', 'late')] : []),
          ...(readback ? [counts('Uncredited repeated save results', 'ambiguousSaves')] : []),
        ] : []),
      ] : early ? [
        ['Early runs / eligible tasks', pair(r => r.earlyRuns + '/' + eligible(r))],
        counts('Early results received', 'early'),
        counts('One-call finishes with early results', 'earlyOnly'),
        counts('Rechecks after early results', 'repeated'),
        counts('Agent test calls', 'manual'),
        counts('Total recorded test runs', 'checks'),
      ] : [counts('Test tool calls', 'checks')]),
      counts('Reports received', 'delivered'),
      ...(volume ? [
        ['Received without clipping', pair(r => number(r.delivered - r.clipped))],
        counts('Clipped by the client', 'clipped'),
      ] : []),
      counts('Reports showing failures', 'failed'),
      counts(volume ? 'Report bytes before clipping' : 'Report bytes', 'reportBytes'),
      ...(contract && workload === 'classification' ? [
        ['Exact correct label', pair(r => number(r.labels.right))],
        ['Wrong allowed label', pair(r => number(r.labels.wrong))],
        ['Other or empty reply', pair(r => number(r.labels.other))],
      ] : []),
    ]);
    const names = volume && code ? { ...labels, focus: '8 tests', green: '146 tests' } : labels;
    const subsets = groups(code).map(k =>
      [names[k], pair(r => passes(r.split[k])), b.split[k].first < a.split[k].first]);
    if (code) subsets.push(
      ['Fixes passing all ten tests', pair(r => number(r.executable)), b.executable < a.executable],
      counts('Failed check before first save when requested', 'before'),
      counts('Passed check after final save', 'after'));
    table('subsets', subsets);
    get('scoring').textContent = code ?
      'Each repair appears once per pair of requirements. A pass needs both public tests, eight hidden tests and the requested checks.' :
      (contract ? 'Each repeat covers three self-contained cases, two requesting project files and one requesting test results. ' :
        'Each repeat includes a self-contained task and three requesting test reports. ') + {
        extraction: 'Extraction requires exact JSON values and types.',
        classification: 'Classification requires the exact label.',
        writing: 'Writing requires a majority of three blinded AI reviewers on each of four criteria.',
      }[workload];
    if (contract && workload === 'classification') {
      get('scoring').textContent += ' A correct label alone can still fail if the requested evidence was missing.';
    }
    if (volume && code) {
      get('scoring').textContent += ' The suite sizes include both public tests. The order of checks reflects when tests ran, even if the agent received several results together.';
    }
    if (readback && code) {
      get('scoring').textContent += ' Early credit requires seeing the failure by the call proposing the edit. Manual-only passes count only checks requested by the agent.';
    }
    if ((paired || status || contract) && code) {
      get('scoring').textContent += ' Before and after refer to when the tests ran. The agent could see both results together after saving.';
    }
    table('usage', [
      ...(status || contract ? [['Opening input tokens', pair(r => r.initialInput === null ? 'Unknown' : number(r.initialInput))]] : []),
      counts('Fresh input tokens', 'input'), counts('Cache read tokens', 'cacheRead'),
      counts('Cache write tokens', 'cacheWrite'), counts('Output tokens', 'output'),
      ...(volume || readback ? [
        ['All tokens', pair(r => number(units.reduce((n, k) => n + r[k], 0)))],
        counts('All tool reply bytes', 'bytes'),
      ] : []),
      ...(attached && code ? [
        counts('Agent test calls plus automatic runs', 'checks'),
        counts('Extra runs on after-only tasks', 'extra'),
        counts('Sessions rechecked by agent', 'repeated'),
      ] : []),
      counts('Unverified calls', 'unknownCalls'),
      ['Call limit reached', pair(r => number(r.statuses.limit))],
      ['Client exits', pair(r => number(r.statuses.exit))],
    ]);
    table('rounds', g.byRepeat.map(r => [String(r.repeat),
      [passes(r.baseline), passes(r.optimized), savings(r.savings)],
      r.optimized.first < r.baseline.first, repeat === String(r.repeat)]));
  }
  for (const key of ['price', 'workload', 'agent', 'repeat']) get(key).addEventListener('change', render);
  for (const key of pricesFor) get('rate-' + key).addEventListener('input', render);
  get('filters').hidden = false;
  render();
})();
