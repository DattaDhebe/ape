'use strict';

(() => {
  const get = id => document.getElementById(id);
  const hasRepeat = typeof cacheRepeat !== 'undefined';
  const studies = [{ title: 'First study', path: 'warm-path', data: warmTrial,
    schedule: 'One cold start for every 24 requests. Later tasks can reuse input from earlier sessions.' }];
  if (hasRepeat) studies.push({ title: 'Replication', path: 'cache-repeat', data: cacheRepeat,
    schedule: 'Six cold starts for 24 new requests. Each group of four starts with an empty cache.' });
  const requested = globalThis.location?.search && new URLSearchParams(location.search).get('study') === 'repeat';
  const picker = get('study');
  get('repeat-option').disabled = !hasRepeat;
  picker.value = requested && hasRepeat ? 'repeat' : 'first';
  picker.disabled = !hasRepeat;

  function selectStudy() {
    const second = hasRepeat && picker.value === 'repeat';
    const { title, path, schedule } = studies[second ? 1 : 0];
    const repo = 'https://github.com/DattaDhebe/ape/';
    get('schedule').textContent = (hasRepeat ? '' : 'Replication data unavailable. Showing the first study. ') + schedule;
    get('csv').href = './' + path + '.csv';
    get('csv').textContent = title + ' CSV ↓';
    get('method-link').href = repo + 'tree/main/eval/agent/' + path;
    get('result-link').href = repo + 'blob/main/eval/agent/' + path + '/results.md';
    const label = second ? 'the replication' : 'the first study';
    get('method-link').textContent = 'Reproduce ' + label + ' ↗';
    get('result-link').textContent = 'Read ' + label + ' results ↗';
  }
  const names = { baseline: 'Original', installed: 'APE', optimized: 'APE + stable' };
  const count = n => n.toLocaleString('en-US');
  const usd = n => n === null ? '—' : '$' + n.toFixed(7);
  const share = (n, total) => total ? (100 * n / total).toFixed(1) + '%' : '—';
  const rates = price => [
    ['Fresh input', 'input', 1], ['Cache reads', 'cacheRead', price / 100],
    ['Cache writes', 'cacheWrite', 1.25], ['Output', 'output', 4]
  ];

  function estimate(arm, price) {
    const units = rates(price).reduce((sum, [, key, rate]) => sum + arm[key] * rate, 0);
    const spend = arm.unknown ? null : units / 1e6 + arm.extraCost;
    return { spend, perSuccess: spend === null || !arm.success ? null : spend / arm.success };
  }

  function change(before, after) {
    if (!before || after === null) return '—';
    const diff = (after / before - 1) * 100;
    if (Math.abs(diff) < 1e-10) return 'Unchanged';
    const amount = Math.abs(diff) < 0.005 ? '<0.01' : Math.abs(diff).toFixed(2);
    return amount + '% ' + (diff < 0 ? 'lower' : 'higher');
  }

  function node(tag, text, className) {
    const item = document.createElement(tag);
    if (text !== undefined) item.textContent = text;
    if (className) item.className = className;
    return item;
  }

  function tableRow(label, cells, sublabel) {
    const title = node('th', label);
    title.scope = 'row';
    if (sublabel) title.append(node('small', sublabel));
    const tr = node('tr');
    tr.append(title, ...cells);
    return tr;
  }

  function bar(value, max) {
    const progress = node('progress');
    progress.setAttribute('aria-hidden', 'true');
    progress.max = max || 1;
    progress.value = value ?? 0;
    progress.hidden = value === null;
    return progress;
  }

  function uncertainty(row, price, replication) {
    if (row.interrupted) return 'Inconclusive. Missing usage interrupted cache reuse. Totals include recorded usage only.';
    if (row.undefinedRound) return 'Inconclusive. At least one round has no defined savings. A pooled estimate can hide this.';
    if ((price === 10 && row.inconsistent) || (price === 100 && row.fullInconsistent)) {
      return replication
        ? 'Inconclusive. The rounds disagree on the direction of savings, the change in passes or the 30% check.'
        : 'Inconclusive. The rounds disagree on the 30% savings and accuracy check. Inspect each round separately.';
    }
    return '';
  }

  function showResults(row, arms, labels, costs, price) {
    const [a, b] = costs.map(c => c.perSuccess);
    const comparison = row.interrupted ? '—' : change(a, b);
    get('headline').textContent = comparison === '—' ? 'Change undefined' : comparison;
    get('pairs').textContent = arms[0].attempts + ' paired attempts · ' + row.gained +
      (row.gained === 1 ? ' pass' : ' passes') + ' gained · ' + row.lost + ' lost';
    get('pairs').className = row.lost ? 'loss' : '';
    const warnings = [];
    for (const [i, arm] of arms.entries()) {
      if (!arm.success) warnings.push(labels[i] + ' had zero successes. Cost per success is undefined.');
      if (arm.unknown) warnings.push(labels[i] + ' has missing usage. Spend and cost per success are undefined.');
    }
    if (a === 0) warnings.push('The starting cost was zero, so percentage change is undefined.');
    const caution = uncertainty(row, price, picker.value === 'repeat');
    if (caution) warnings.push(caution);
    get('warning').textContent = warnings.join(' ');
    get('cost-bars').replaceChildren(...costs.flatMap(({ perSuccess }, i) => {
      const line = node('div', undefined, 'bar');
      line.append(node('span', labels[i]), node('strong', usd(perSuccess)));
      return [line, bar(perSuccess, Math.max(a ?? 0, b ?? 0))];
    }));
    const detail = (label, format) => tableRow(label, arms.map((arm, i) => node('td', format(arm, costs[i]))));
    get('ledger').replaceChildren(
      detail('First passes', arm => arm.first + ' / ' + arm.attempts),
      detail('Final passes', arm => arm.success + ' / ' + arm.attempts),
      detail('Failures', arm => count(arm.attempts - arm.first)),
      detail('Accuracy', arm => share(arm.first, arm.attempts)),
      detail(arms.some(a => a.unknown) ? 'Known tokens' : 'All tokens', arm => count(arm.tokens)),
      detail('Total spend', (_, cost) => usd(cost.spend)),
      detail('Per success', (_, cost) => usd(cost.perSuccess)));
  }

  // For a fixed set of attempts the dollar gap is linear in the cache read price.
  function crossover(free, full, labels) {
    if ([...free, ...full].some(c => c.perSuccess === null)) return 'Cost per success cannot be compared at any read price for this selection.';
    const gap = ([a, b]) => b.perSuccess - a.perSuccess;
    const start = gap(free), end = gap(full);
    const lower = diff => labels[diff < 0 ? 1 : 0];
    if (Math.abs(start) < 1e-12 && Math.abs(end) < 1e-12) return 'Cost per success is equal at every read price.';
    if (Math.abs(start) < 1e-12 || Math.abs(end) < 1e-12) {
      const atZero = Math.abs(start) < 1e-12;
      return 'The setups tie when reads are ' + (atZero ? 'free' : 'full price') + '. ' +
        lower(atZero ? end : start) + ' costs less per success at all other read prices.';
    }
    if (start * end > 0) return lower(start) + ' costs less per success across the full range of read prices.';
    const threshold = 100 * start / (start - end);
    return 'The setups break even near ' + threshold.toFixed(2) + '% of the fresh input rate. ' +
      lower(start) + ' costs less per success below that point and ' + lower(end) + ' costs less above it.';
  }

  function showSensitivity(arms, labels, price, interrupted) {
    const at = p => arms.map(arm => estimate(arm, p));
    const prices = [...new Set([0, 10, price, 100])].sort((a, b) => a - b);
    get('sensitivity').replaceChildren(...prices.map(p => {
      const [a, b] = at(p);
      const name = p + '%' + (p === 0 ? ' (free)' : p === 100 ? ' (full)' : p === 10 ? ' (default)' : '');
      const tr = tableRow(name, ['perSuccess', 'spend'].map(key => node('td', interrupted ? '—' : change(a[key], b[key]))));
      if (price === p) tr.setAttribute('aria-current', 'true');
      return tr;
    }));
    get('crossover').textContent = interrupted ? 'The interrupted cache prevents a fair comparison.' : crossover(at(0), at(100), labels);
    get('rounds').textContent = (price === 10 || price === 100 ? '' : 'The selected rate is exploratory. ') +
      'Only the 10% and 100% prices count toward qualification.';
  }

  function showUsage(arms, labels, price, interrupted) {
    const parts = rates(price);
    const max = Math.max(...parts.flatMap(([, key]) => arms.map(arm => arm[key])));
    const reads = arms.map(arm => share(arm.cacheRead, arm.input + arm.cacheRead + arm.cacheWrite));
    get('reuse').textContent = interrupted ? 'Usage is incomplete. Counts include recorded tokens only.' :
      'Share of input read from cache · ' + labels[0] + ' ' + reads[0] + ' → ' + labels[1] + ' ' + reads[1] +
      '. Total tokens · ' + change(arms[0].tokens, arms[1].tokens) + '.';
    get('usage').replaceChildren(...parts.map(([label, key, rate]) => {
      const cells = arms.map(arm => {
        const cell = node('td');
        const amounts = node('div', undefined, 'amounts');
        amounts.append(node('strong', count(arm[key])), node('small', usd(arm.unknown ? null : arm[key] * rate / 1e6)));
        cell.append(amounts, bar(arm[key], max));
        return cell;
      });
      return tableRow(label, cells, '$' + rate.toFixed(2) + ' / million');
    }), tableRow('Other fees', arms.map(arm => node('td', usd(arm.extraCost)))),
    tableRow('Metered calls', arms.map(arm => node('td', count(arm.calls)))),
    tableRow('Missing usage', arms.map(arm => node('td', count(arm.unknown)))));
  }

  function showStudies(rows, selected, labels, price) {
    if (!hasRepeat) return;
    get('studies').hidden = false;
    const filters = ['agent', 'workload', 'language', 'repeat'].map(id =>
      get(id).selectedOptions?.[0].textContent ?? get(id).value);
    get('selection').textContent = filters.concat(labels.join(' → '), price + '% read price').join(' · ');
    get('replication').replaceChildren(...rows.map((r, i) => {
      const a = r.baseline, b = r.optimized;
      const cost = node('td', r.interrupted ? '—' : change(estimate(a, price).perSuccess, estimate(b, price).perSuccess));
      if (uncertainty(r, price, i === 1)) cost.append(node('small', 'Inconclusive'));
      const line = tableRow(studies[i].title, [
        node('td', a.first + ' → ' + b.first + ' of ' + a.attempts),
        node('td', r.lost + ' / ' + r.gained), cost,
      ]);
      if (selected === i) line.setAttribute('aria-current', 'true');
      return line;
    }));
  }

  function render() {
    const agent = get('agent').value;
    const [from, to] = get('comparison').value.split('-');
    const selected = hasRepeat && picker.value === 'repeat' ? 1 : 0;
    const rows = studies.map(({ data }) => data.rows.find(r => r.agent === agent && r.from === from && r.to === to &&
      r.workload === get('workload').value && r.language === get('language').value &&
      r.repeat === Number(get('repeat').value)));
    const row = rows[selected];
    const arms = [row.baseline, row.optimized];
    const labels = [names[from], names[to]];
    const price = Number(get('price').value);
    const client = agent === 'codex' ? 'Codex' : 'Claude Code';
    const stable = agent === 'codex' ? 'Codex starts each session with an empty home folder at the same path.' :
      'the local Claude Code process omits a variable attribution header.';
    get('context').textContent = (from === 'baseline' ? 'APE adds its standard instructions to the existing project rule. ' :
      'Both setups include the standard APE instructions. ') + (to === 'optimized' ? 'With stable context, ' + stable : '');
    get('rate').textContent = price + '% of fresh · $' + (price / 100).toFixed(2) + ' / million';
    get('price').setAttribute('aria-valuetext', price + '% of the fresh input rate');
    get('discount').setAttribute('aria-pressed', String(price === 10));
    get('full').setAttribute('aria-pressed', String(price === 100));
    for (const prefix of ['', 'tokens-']) {
      get(prefix + 'before').textContent = labels[0];
      get(prefix + 'after').textContent = labels[1];
    }
    showResults(row, arms, labels, arms.map(arm => estimate(arm, price)), price);
    showStudies(rows, selected, labels, price);
    showSensitivity(arms, labels, price, row.interrupted);
    const span = xs => !xs ? 'no tested price' : xs[0] === xs[1] ? xs[0] + '%' : xs[0] + '% to ' + xs[1] + '%';
    const { reason, target, stretch } = row.prices;
    get('threshold').textContent = reason === 'loss' ?
      'No price qualifies for this selection because at least one previously correct answer failed.' :
      reason === 'unknown' ? 'A missing cost or zero passes prevents the savings check for this selection.' :
      (target ? 'The 30% goal holds at read prices of ' + span(target) + ' of the fresh input rate. ' +
        (stretch ? 'The 50% goal holds at ' + span(stretch) + '. ' : 'No tested rate reaches 50%. ') :
        'No tested rate reaches 30%. ') +
      'Checked in whole percentage points' + (row.repeat ? ' for this round.' : ' in both rounds and overall.');
    showUsage(arms, labels, price, row.interrupted);
    const { data, title } = studies[selected];
    get('verdict').textContent = title + ' · Across all workloads, APE + stable ' +
      (data.qualified[agent] ? 'qualified' : 'did not qualify') + ' for ' + client + '.';
  }

  picker.addEventListener('change', () => {
    selectStudy();
    render();
    if (globalThis.history && location.protocol !== 'file:') {
      const url = new URL(location.href);
      if (picker.value === 'repeat') url.searchParams.set('study', 'repeat');
      else url.searchParams.delete('study');
      history.replaceState(null, '', url);
    }
  });
  selectStudy();
  for (const id of ['agent', 'comparison', 'workload', 'language', 'repeat']) get(id).addEventListener('change', render);
  get('price').addEventListener('input', render);
  for (const [id, price] of [['discount', 10], ['full', 100]]) {
    get(id).addEventListener('click', () => {
      get('price').value = price;
      render();
    });
  }
  render();
})();
