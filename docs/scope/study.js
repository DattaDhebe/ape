(() => {
  'use strict';
  if (typeof folderStudy === 'undefined') return;
  const get = id => document.getElementById(id);
  const element = (tag, text, css) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (css) node.className = css;
    return node;
  };
  const names = { code: 'Code repairs', extraction: 'Extraction', classification: 'Classification', writing: 'Writing' };
  const number = n => n.toLocaleString('en-US');
  const usd = n => n === null ? 'Undefined' : '$' + n.toFixed(6);
  const passes = a => a.passes + ' of ' + a.attempts;
  const pairs = r => 'Matched first passes · ' + r.gained + ' gained · ' + r.lost + ' lost';
  const decision = r => r.inconclusive ? 'Inconclusive' : r.meetsStretch ? '50% stretch met' :
    r.meetsTarget ? '30% target met' : 'Target missed';
  const badge = r => 'badge ' + (r.inconclusive ? 'uncertain' : r.meetsTarget ? 'met' : 'missed');
  function change(n) {
    if (n === null) return 'Undefined';
    if (n === 0) return 'No change';
    const amount = Math.abs(n) * 100;
    return (amount < 0.01 ? 'Under 0.01' : amount.toFixed(2)) + (n > 0 ? '% less' : '% more');
  }

  function caveat(r, selected = []) {
    const notes = [];
    if (r.baseline.missing || r.optimized.missing) {
      notes.push('Calls missing usage · Original ' + r.baseline.missing + ' · Scoped ' + r.optimized.missing +
        '. Known spend is a lower bound.');
    }
    if (!r.baseline.passes || !r.optimized.passes) notes.push('At least one setup had no successful tasks.');
    if (r.cacheMismatch) notes.push('An interruption broke matched cache history in this comparison.');
    if (r.workload === 'all') {
      const missing = selected.filter(x => x !== r && (!x.baseline.passes || !x.optimized.passes));
      if (missing.length) notes.push('Cost per success is undefined for ' +
        missing.map(x => names[x.workload].toLowerCase()).join(', ') + '. At least one setup had zero passes.');
    }
    if (r.inconclusive && !notes.length) notes.push('At least one repeat was inconclusive or the repeats disagreed.');
    if (r.lost) notes.push('A lost first pass rules out the target.');
    if (!r.inconclusive && !r.meetsTarget && !r.lost) {
      notes.push(r.savings < 0.3 || r.fullSavings < 0.3 ?
        'At least one price scenario fell below 30% savings.' : 'At least one workload missed the target.');
    }
    return notes.join(' ');
  }

  function table(r, fields) {
    const table = element('table');
    const head = element('tr');
    for (const label of ['Metric', 'Original', 'Scoped']) {
      const cell = element('th', label);
      cell.scope = 'col';
      head.append(cell);
    }
    table.append(head);
    for (const [label, format] of fields) {
      const tr = element('tr');
      const title = element('th', label);
      title.scope = 'row';
      tr.append(title, element('td', format(r.baseline)), element('td', format(r.optimized)));
      table.append(tr);
    }
    return table;
  }

  function usage(r, full) {
    return table(r, [
      ['Metered calls', a => number(a.calls)],
      ['Unmetered calls', a => number(a.missing)],
      ['Fresh input', a => number(a.input)],
      ['Cache reads', a => number(a.cacheRead)],
      ['Cache writes', a => number(a.cacheWrite)],
      ['Output', a => number(a.output)],
      ['Known spend', a => usd(full ? a.fullKnownCost : a.knownCost)],
    ]);
  }

  function workload(r, full) {
    const card = element('section', undefined, 'panel');
    const heading = element('div', undefined, 'row');
    heading.append(element('h3', names[r.workload]), element('span', decision(r), badge(r)));
    const facts = table(r, [
      ['First passes', passes],
      ['Cost per success', a => usd(full ? a.fullCostPerSuccess : a.costPerSuccess)],
    ]);
    const cost = element('p', undefined, 'estimate');
    cost.append(element('span', 'Estimated cost change'), element('strong', change(full ? r.fullSavings : r.savings)));
    const details = element('details');
    details.append(element('summary', 'Calls, tokens and estimated spend'), usage(r, full));
    card.append(heading, facts, cost, element('p', pairs(r)));
    const note = caveat(r);
    if (note) card.append(element('p', note, 'note'));
    card.append(details);
    return card;
  }

  function render() {
    const selected = folderStudy.filter(r => r.agent === get('client').value && String(r.repeat) === get('repeat').value);
    const full = get('pricing').value === 'full';
    const all = selected.find(r => r.workload === 'all');
    for (const [name, arm] of [['original', all.baseline], ['scoped', all.optimized]]) {
      get(name + '-cost').textContent = usd(full ? arm.fullCostPerSuccess : arm.costPerSuccess);
      get(name + '-bar').max = arm.attempts;
      get(name + '-bar').value = arm.passes;
      get(name + '-passes').textContent = passes(arm) + ' first passes (' +
        (100 * arm.passes / arm.attempts).toFixed(1) + '%)';
    }
    get('change').textContent = change(full ? all.fullSavings : all.savings);
    get('decision').textContent = decision(all);
    get('decision').className = badge(all);
    get('pairs').textContent = pairs(all);
    get('caution').textContent = caveat(all, selected);
    get('caution').hidden = !get('caution').textContent;
    get('totals').replaceChildren(usage(all, full));
    get('workloads').replaceChildren(...selected.filter(r => r !== all).map(r => workload(r, full)));
  }

  for (const id of ['client', 'repeat', 'pricing']) get(id).addEventListener('change', render);
  render();
  get('fallback').hidden = true;
  get('study').hidden = false;
})();
