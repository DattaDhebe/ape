const usd = value => value === null ? 'Unknown' : '$' + value.toFixed(6);
const passes = arm => arm.passes + ' of ' + arm.attempts;

function estimate(arm, rate) {
  const cost = arm[rate];
  const spend = arm.unknown || !Number.isFinite(cost) || cost < 0 ? null : cost;
  return { spend, each: spend === null || !arm.passes ? null : spend / arm.passes };
}

function change(before, after) {
  if (before.spend === null || after.spend === null) return 'Savings unknown due to missing usage';
  if (before.each === null || after.each === null) return 'Savings undefined with zero passes';
  if (!before.each) return 'Savings undefined at zero original cost';
  const savings = 1 - after.each / before.each;
  if (Math.abs(savings) < 1e-12) return 'No change in cost per success';
  const amount = Math.abs(savings) * 100;
  const percent = amount < 0.01 ? 'Under 0.01' : amount.toFixed(2);
  return percent + (savings > 0 ? '% lower' : '% higher') + ' cost per success';
}

export function setupStudy(document, results) {
  const get = id => document.getElementById(id);
  function element(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function comparison(result, name, rate) {
    const { baseline, optimized, lost, gained } = result;
    const before = estimate(baseline, rate);
    const after = estimate(optimized, rate);
    const view = element('div');
    const table = element('table');
    const caption = element('caption', name);
    const header = element('tr');
    for (const text of ['Metric', 'Original', 'Deferred']) {
      const th = element('th', text);
      th.scope = 'col';
      header.append(th);
    }
    table.append(caption, header);
    function row(title, original, deferred) {
      const tr = element('tr');
      const label = element('th', title);
      label.scope = 'row';
      tr.append(label, element('td', original), element('td', deferred));
      table.append(tr);
    }
    row('First passes', passes(baseline), passes(optimized));
    row('Metered model calls', baseline.calls, optimized.calls);
    if (baseline.unknown || optimized.unknown) row('Missing usage', baseline.unknown, optimized.unknown);
    row('Estimated spend', usd(before.spend), usd(after.spend));
    row('Cost per success', baseline.passes ? usd(before.each) : 'No passes',
      optimized.passes ? usd(after.each) : 'No passes');
    const outcome = element('strong', change(before, after));
    const pairs = element('p', 'Matched first passes · ' + lost + ' lost · ' + gained + ' gained');
    if (lost) pairs.className = 'warning';
    const { lookups, eligible } = optimized;
    const reads = element('p', eligible
      ? 'Expected file read or searched in ' + lookups + ' of ' + eligible + ' deferred attempts that needed it.'
      : 'No request in this group needed a reference.');
    if (lookups < eligible) reads.className = 'warning';
    view.append(table, outcome, pairs, reads);
    if (result.agent === 'claude' && result.repeat !== 1) {
      const warning = element('p', 'Inconclusive. An interrupted repair in the second round reset the original cache. ' +
        'That attempt failed and its total cost is unknown.');
      warning.className = 'warning';
      view.append(warning);
    }
    return view;
  }

  function update() {
    const group = get('group').value;
    const repeat = Number(get('repeat').value);
    const rate = get('pricing').value === 'full' ? 'full' : 'cost';
    const panels = [];
    for (const [agent, name] of [['codex', 'Codex'], ['claude', 'Claude Code']]) {
      const row = results.find(r => r.agent === agent && r.group === group && r.repeat === repeat);
      panels.push(row ? comparison(row, name, rate) : element('p', 'Missing results for ' + name + '.'));
    }
    get('comparison').replaceChildren(...panels);
  }
  for (const id of ['group', 'pricing', 'repeat']) get(id).addEventListener('change', update);
  update();
  get('study-view').hidden = false;
  get('study-fallback').hidden = true;
}

if (typeof document !== 'undefined') {
  const { results } = await import('./results.mjs');
  setupStudy(document, results);
}
