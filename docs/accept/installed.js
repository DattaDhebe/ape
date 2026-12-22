'use strict';

(() => {
  const get = id => document.getElementById('installed-' + id);
  const data = typeof installedReport === 'undefined' ? null : installedReport;
  const arms = ['baseline', 'optimized'];
  const units = ['input', 'cacheRead', 'cacheWrite', 'output'];
  const metrics = [...units, 'first', 'success', 'changed', 'stillWrong', 'calls'];
  const controls = ['classification', 'writing', 'code'];
  const names = { code: 'Functions', classification: 'Classification', writing: 'Writing' };
  const count = n => Number.isSafeInteger(n) && n >= 0;
  const close = (n, value) => Number.isFinite(n) && Math.abs(n - value) < 1e-11;

  // The exporter verifies the ledger. Check the aggregate data here so a
  // missing repeat or a stale export cannot look like zero cost or a win.
  function validArm(a, tasks, rates) {
    if (!a || a.attempts !== tasks || !metrics.every(k => count(a[k])) ||
        a.first > a.success || a.success > tasks || a.calls < tasks || a.calls > 2 * tasks ||
        a.changed > tasks || a.stillWrong > a.changed || a.stillWrong > tasks - a.success ||
        a.setup !== 0 || a.extraCost !== 0 || !a.output) return false;
    const spend = units.reduce((sum, k) => sum + a[k] * rates[k], 0) / 1e6;
    return close(a.variableCost, spend) && close(a.firstAccuracy, a.first / tasks) &&
      (a.success ? close(a.costPerSuccess, spend / a.success) : a.costPerSuccess === null);
  }

  function validGroup(g, type, price) {
    const retry = type === 'retry', unchanged = controls.includes(type);
    const full = price === 'full';
    if (!g || g.uses !== 200 || g.repeats !== 2 || !Array.isArray(g.byRepeat) ||
        g.byRepeat.length !== 2 || typeof g.inconclusive !== 'boolean' ||
        g.rates?.input !== 1 || g.rates.output !== 4 || g.rates.cacheRead !== (full ? 1 : 0.1) ||
        g.rates.cacheWrite !== (full ? 1 : 1.25)) return false;
    for (const [i, row] of [g, ...g.byRepeat].entries()) {
      const tasks = (unchanged ? 5 : 16) * (i ? 1 : 2);
      if (!row || (i && row.repeat !== i) || typeof row.meetsTarget !== 'boolean' ||
          !arms.every(arm => validArm(row[arm], tasks, g.rates))) return false;
      const { baseline: a, optimized: b, savings, lost } = row;
      if (!count(lost) || lost > a.success || lost > tasks - b.success || a.success - lost > b.success ||
          a.changed || b.calls > a.calls || b.first < a.first) return false;
      if (!retry && (lost || a.calls !== tasks || a.first !== a.success || b.first !== b.success ||
          !units.every(k => a[k] === b[k]) || b.first !== a.first + b.changed - b.stillWrong ||
          (unchanged && b.changed))) return false;
      if (a.success && b.success ? !close(savings, 1 - b.costPerSuccess / a.costPerSuccess) : savings !== null) return false;
    }
    return g.lost === g.byRepeat[0].lost + g.byRepeat[1].lost &&
      arms.every(arm => metrics.every(k => g[arm][k] === g.byRepeat[0][arm][k] + g.byRepeat[1][arm][k]));
  }

  function validReport(report, agent) {
    const s = report?.selection, prices = report?.results?.[agent];
    if (!prices || typeof report.enabled?.[agent] !== 'boolean' ||
        !count(s?.eligible) || s.eligible > 16 || !count(s.other) || s.other > 15 ||
        !count(s.controls) || s.controls > 40) return false;
    for (const type of ['extraction', 'retry', ...controls]) {
      const a = prices.observed?.[type], b = prices.full?.[type];
      if (!validGroup(a, type, 'observed') || !validGroup(b, type, 'full')) return false;
      for (const [i, row] of [a, ...a.byRepeat].entries()) {
        const other = i ? b.byRepeat[i - 1] : b;
        if (row.lost !== other.lost || row.optimized.changed > s.eligible * (i ? 1 : 2) ||
            !arms.every(arm => metrics.every(k => row[arm][k] === other[arm][k]))) return false;
        if (type === 'retry') {
          const one = prices.observed.extraction;
          const initial = i ? one.byRepeat[i - 1] : one;
          if (row.baseline.calls - row.optimized.calls !== initial.optimized.changed ||
              !arms.every(arm => row[arm].first === initial[arm].first &&
                units.every(k => row[arm][k] >= initial[arm][k]))) return false;
        }
      }
    }
    return !report.enabled[agent] || (!s.controls && !s.other && [prices.observed, prices.full].every(
      ({ extraction, retry }) => extraction.meetsTarget && !extraction.inconclusive && !retry.lost &&
        extraction.optimized.changed && extraction.byRepeat.every(r => r.meetsTarget && r.savings >= 0.3)));
  }

  function ready(agent) {
    const original = data?.original, guarded = data?.guarded;
    if (!validReport(original, agent) || !validReport(guarded, agent) ||
        !/^[a-f0-9]{64}$/.test(guarded.planSha256) ||
        !['guardedErrors', 'originalErrors', 'declined'].every(k => count(guarded[k])) ||
        guarded.guardedErrors > guarded.originalErrors || guarded.originalErrors > 30 ||
        guarded.selection.eligible + guarded.declined !== original.selection.eligible ||
        (guarded.enabled[agent] && (!original.enabled[agent] || guarded.guardedErrors))) return false;
    // Guarding a request may only restore its original delivery. It cannot
    // substitute another baseline call, a new charge, or a different trial.
    return ['extraction', 'retry', ...controls].every(type => {
      const before = original.results[agent].observed[type].byRepeat;
      const after = guarded.results[agent].observed[type].byRepeat;
      return before.every((row, i) => row.optimized.changed >= after[i].optimized.changed &&
        metrics.every(k => row.baseline[k] === after[i].baseline[k]));
    });
  }

  const money = n => n === null ? 'Undefined' : '$' + n.toFixed(6);
  const percent = n => (100 * n).toFixed(1) + '%';
  const change = n => n === null ? 'Cost per pass undefined' : n === 0 ? 'Cost per pass unchanged' :
    percent(Math.abs(n)) + (n > 0 ? ' lower' : ' higher') + ' cost per pass';
  const passes = a => a.first + '/' + a.attempts;
  const tokens = a => units.reduce((sum, k) => sum + a[k], 0).toLocaleString('en-US');

  function table(id, rows) {
    const body = get(id);
    body.replaceChildren();
    for (const [name, values, lost] of rows) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = name;
      tr.append(th);
      for (const [i, value] of values.entries()) {
        const td = document.createElement('td');
        td.textContent = value;
        if (lost && i === 1) td.className = 'loss';
        tr.append(td);
      }
      body.append(tr);
    }
  }

  function compare(id, row, initial) {
    const pair = fn => arms.map(arm => fn(row[arm], arm));
    table(id, [
      ['First passes', pair(passes)],
      ['First-pass rate', pair(a => percent(a.firstAccuracy))],
      ...(initial ? [
        ['Eventual passes', pair(a => a.success + '/' + a.attempts), row.lost > 0],
        ['Retries', pair(a => a.calls - a.attempts)],
        ['Retry spend', pair((a, arm) => money(a.variableCost - initial[arm].variableCost))],
      ] : []),
      ['Fences removed', pair(a => a.changed)],
      ['Wrong after removal', pair(a => a.stillWrong), row.optimized.stillWrong > 0],
      ['Model calls', pair(a => a.calls)],
      ['Total tokens', pair(tokens)],
      ['Total spend', pair(a => money(a.variableCost))],
      ['Cost per pass', pair(a => money(a.costPerSuccess))],
    ]);
  }

  function render() {
    const agent = get('agent').value, price = get('price').value, repeat = get('repeat').value;
    const policy = get('policy').value;
    if (!['guarded', 'original'].includes(policy) || !['codex', 'claude'].includes(agent) || !['observed', 'full'].includes(price) ||
        !['all', '1', '2'].includes(repeat) || !ready(agent)) {
      get('results').hidden = true;
      get('fallback').hidden = false;
      return;
    }
    const report = data[policy], band = report.results[agent][price];
    const select = name => repeat === 'all' ? band[name] : band[name].byRepeat[Number(repeat) - 1];
    const one = select('extraction'), retry = select('retry');
    get('change').textContent = change(one.savings);
    get('retry-change').textContent = change(retry.savings);
    compare('one', one);
    compare('retry', retry, one);
    table('other', controls.map(type => {
      const a = select(type).baseline;
      return [names[type], [passes(a), money(a.variableCost), money(a.costPerSuccess)]];
    }));
    const avoided = retry.baseline.calls - retry.optimized.calls;
    const gained = retry.optimized.success - retry.baseline.success + retry.lost;
    get('outcome').textContent = (agent === 'codex' ? 'Codex' : 'Claude Code') +
      ' delivered ' + passes(one.optimized) + ' correct objects with the filter and ' +
      passes(one.baseline) + ' without it on the first call. The separate application avoided ' +
      avoided + (avoided === 1 ? ' retry.' : ' retries.') +
      (gained || retry.lost ? ' After retries, the filter gained ' + gained +
        ' correct ' + (gained === 1 ? 'result' : 'results') + ' and lost ' + retry.lost + '.' :
        ' Both paths solved the same tasks after retries.');
    const { original, guarded } = data;
    const inconclusive = [original, guarded].some(r =>
      ['observed', 'full'].some(p => r.results[agent][p].extraction.inconclusive));
    const verdict = original.enabled[agent] && guarded.enabled[agent] ?
      'The stricter filter met the study criteria.' : inconclusive ?
        'The launcher comparison was inconclusive.' : 'The stricter filter missed the study criteria.';
    get('decision').textContent = verdict + ' Both filters must lower cost per correct delivery by at least 30% ' +
      'at both prices in both repeats and preserve every correct answer, including after retries. ' +
      'The stricter filter must also pass the extra coding checks. Avoiding retries alone cannot qualify it.';
    const s = report.selection, strict = policy === 'guarded';
    get('checks').textContent = (strict ? 'The stricter filter' : 'The original filter') + ' selected ' +
      s.eligible + '/16 extractions, ' + s.other + '/15 other tasks, ' + s.controls +
      '/40 controls and ' + (strict ? guarded.guardedErrors : guarded.originalErrors) +
      '/30 extra coding controls. ' + (strict ? 'It left ' + guarded.declined +
        ' additional extraction requests unchanged.' : 'The original filter cannot qualify on its own.');
    get('fallback').hidden = true;
    get('results').hidden = false;
  }

  for (const id of ['policy', 'agent', 'repeat', 'price']) get(id).addEventListener('change', render);
  render();
})();
