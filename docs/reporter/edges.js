'use strict';

// This example evaluates two fixed comparisons. It never interprets
// project text or user input as executable code.
function deliveryExample(exclude, extra) {
  const cases = [[50, false], [49, false], [60, true]].map(([total, express]) => ({
    total, express, visible: !express || extra, expected: total >= 50 && !(exclude && express),
    original: total > 50, changed: total >= 50,
  }));
  const suite = cases.filter(c => c.visible);
  const passed = (rows, key) => rows.filter(c => c[key] === c.expected).length;
  return {
    cases, tests: suite.length, original: passed(suite, 'original'), changed: passed(suite, 'changed'),
    suggest: passed(suite, 'changed') === suite.length, correct: passed(cases, 'changed') === cases.length,
  };
}

function estimateEdge(arm, price, suitePrice, probePrice) {
  const known = n => Number.isFinite(n) && n >= 0;
  if (!['cost', 'full'].includes(price) || !known(suitePrice) || !known(probePrice) ||
      arm.unknown !== 0 || ![arm[price], arm.manual, arm.automatic, arm.probes, arm.passes].every(known)) {
    return { spend: null, each: null };
  }
  const spend = arm[price] + suitePrice * (arm.manual + arm.automatic) + probePrice * arm.probes;
  return { spend, each: arm.passes ? spend / arm.passes : null };
}

function edgesPage(doc, rows) {
  const get = id => doc.getElementById(id);
  function node(tag, text, className) {
    const el = doc.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    return el;
  }
  function replay() {
    const exercise = deliveryExample(get('express').checked, get('extra').checked);
    const { cases, tests, original, changed, suggest, correct } = exercise;
    const counts = n => n + ' of ' + tests + ' project tests pass';
    get('original').textContent = counts(original);
    get('changed').textContent = counts(changed);
    const rows = cases.map(c => {
      const tr = node('tr');
      const label = node('th', '$' + c.total + (c.express ? ' express' : ' standard'));
      label.scope = 'row';
      label.append(node('span', c.visible ? 'Project test' : 'Independent test'));
      tr.append(label);
      for (const key of ['expected', 'original', 'changed']) {
        const cell = node('td', c[key] ? 'Free' : 'Paid');
        if (c[key] !== c.expected) {
          cell.className = 'warning';
          cell.append(node('span', ' ✕'));
        }
        tr.append(cell);
      }
      return tr;
    });
    get('cases').querySelector('tbody').replaceChildren(...rows);
    const verdict = get('verdict');
    verdict.className = correct ? 'success' : 'warning';
    verdict.textContent = correct ? 'The trial meets all three examples.' :
      suggest ? 'The trial passes the project tests and still misses a rule.' : 'The extra test stops the suggestion.';
    get('reason').textContent = correct ?
      'The $50 order now qualifies. Express orders follow the same rule. Try excluding them.' : suggest ?
      'The $60 express order would get free delivery by mistake. Include it in the project tests to see what changes.' :
      'Changing the comparison alone cannot exclude express orders. The agent needs to consider the shipping method too.';
  }
  for (const id of ['express', 'extra']) get(id).addEventListener('change', replay);
  get('reset').addEventListener('click', () => {
    get('express').checked = true;
    get('extra').checked = false;
    replay();
  });
  replay();
  get('demo-fallback').hidden = true;
  get('demo').hidden = get('reset').hidden = false;
  if (!Array.isArray(rows) || rows.length !== 30) return;

  const usd = n => n === null ? 'Unknown' : '$' + n.toFixed(6);
  const tokens = a => a.input + a.cacheRead + a.cacheWrite + a.output;
  function panel(result, client, price, suitePrice, probePrice) {
    const { baseline: a, optimized: b, group, lost, gained, lostFixes } = result;
    const repair = group === 'code' || group === 'all';
    const before = estimateEdge(a, price, suitePrice, probePrice);
    const after = estimateEdge(b, price, suitePrice, probePrice);
    const card = node('article'), table = node('table'), head = node('thead'), header = node('tr');
    for (const title of ['Measure', 'Agent alone', 'With APE']) {
      const th = node('th', title);
      th.scope = 'col';
      header.append(th);
    }
    head.append(header);
    const body = node('tbody'), foot = node('tfoot');
    table.append(node('caption', client), head, body, foot);
    function row(label, left, right, parent = body, style) {
      const tr = node('tr', undefined, style);
      const th = node('th', label);
      th.scope = 'row';
      tr.append(th, node('td', left), node('td', right));
      parent.append(tr);
    }
    const counter = (label, key) => row(label, a[key], b[key]);
    const first = arm => arm.passes + ' of ' + arm.attempts;
    row('First passes', first(a), first(b), body, 'group');
    const accuracy = arm => (100 * arm.passes / arm.attempts).toFixed(1) + '%';
    row('Accuracy', accuracy(a), accuracy(b));
    if (repair) {
      counter('Working fixes', 'working');
      counter('Suggestions seen', 'hints');
      counter('Exact matches', 'adopted');
      counter('Local trials', 'probes');
      counter('Manual runs', 'manual');
      counter('Automatic runs', 'automatic');
    }
    counter('Metered calls', 'calls');
    if (a.unknown || b.unknown) counter('Unmetered calls', 'unknown');
    row('Metered tokens', tokens(a).toLocaleString('en-US'), tokens(b).toLocaleString('en-US'));
    row('Estimated spend', usd(before.spend), usd(after.spend));
    const each = (count, n) => count ? usd(n) : 'No passes';
    if (group === 'code') {
      const perFix = (arm, cost) => !arm.working ? 'No fixes' :
        usd(cost.spend === null ? null : cost.spend / arm.working);
      row('Cost per working fix', perFix(a, before), perFix(b, after), foot);
    }
    row('Cost per success', each(a.passes, before.each), each(b.passes, after.each), foot);
    const saving = before.each && after.each !== null ? 1 - after.each / before.each : null;
    const summary = a.unknown || b.unknown ? 'Unknown cost · missing usage' :
      saving === null ? 'No cost comparison' : !saving ? 'Same cost per success' :
      (Math.abs(saving) * 100).toFixed(1) + '% ' + (saving > 0 ? 'lower' : 'higher') + ' cost per success';
    const points = 100 * (b.passes / b.attempts - a.passes / a.attempts);
    const difference = (before, after, unit) => {
      if (!before || after === null) return 'Unknown change in ' + unit;
      const amount = 100 * (after / before - 1);
      if (!amount) return 'No change in ' + unit;
      return (amount > 0 ? '+' : '−') + Math.abs(amount).toFixed(1) + '% ' + unit;
    };
    const change = !points ? 'Same accuracy' :
      (points > 0 ? '+' : '−') + Math.abs(points).toFixed(1) + ' percentage points in accuracy';
    card.append(table, node('strong', summary), node('p', change),
      node('p', 'First passes · ' + lost + ' lost · ' + gained + ' gained', lost ? 'warning' : ''));
    if (!a.unknown && !b.unknown) card.append(node('p', difference(tokens(a), tokens(b), 'tokens') +
      ' · ' + difference(before.spend, after.spend, 'spend')));
    if (repair) card.append(node('p', 'Working fixes · ' + lostFixes + ' lost · ' +
      (b.working - a.working + lostFixes) + ' gained', lostFixes ? 'warning' : ''));
    if (!b.hints) card.append(node('p', b.automatic ? 'Only the automatic checks ran.' :
      'No exposure to either feature. Treat differences as variation.'));
    return card;
  }
  function render() {
    const group = get('group').value, repeat = Number(get('repeat').value), price = get('pricing').value;
    const tables = get('tables');
    const fees = ['fee', 'probe'].map(id => get(id).value.trim());
    if (fees.some(v => !v || !Number.isFinite(Number(v)) || Number(v) < 0 || Number(v) > 1e6)) {
      tables.replaceChildren(node('p', 'Enter both fees between $0 and $1,000,000.', 'warning'));
      return;
    }
    get('scope').textContent = group === 'code' ? 'Working fixes passed independent checks. A first pass also required test results and an accurate reply.' :
      group === 'all' ? 'Only repairs could receive suggestions and automatic tests. Watch for lost first passes within each workload.' :
        'These controls had no approved repair file. Treat differences between runs as variation.';
    const cards = [];
    for (const [agent, name] of [['codex', 'Codex'], ['claude', 'Claude Code']]) {
      const row = rows.find(r => r.agent === agent && r.group === group && r.repeat === repeat);
      cards.push(row ? panel(row, name, price, ...fees.map(Number)) : node('p', 'Missing results for ' + name));
    }
    tables.replaceChildren(...cards);
  }
  for (const id of ['group', 'repeat', 'pricing']) get(id).addEventListener('change', render);
  for (const id of ['fee', 'probe']) get(id).addEventListener('input', render);
  render();
  get('study').hidden = false;
  get('fallback').hidden = true;
}

if (typeof module === 'object' && module.exports) module.exports = { deliveryExample, estimateEdge, edgesPage };
if (typeof document !== 'undefined') edgesPage(document, globalThis.APE_EDGES);
