(() => {
  if (typeof rowResults === 'undefined') return;
  const get = id => document.getElementById(id);
  const number = n => n === null ? 'Unknown' : n.toLocaleString('en-US');
  const change = n => n === null ? 'Undefined' : (n < 0 ? '−' : '') + Math.abs(n * 100).toFixed(1) + '%';
  const cost = n => n === null ? 'Undefined' : '$' + n.toFixed(6);
  const fraction = r => r.first + '/' + r.attempts;
  const label = id => get(id).selectedOptions[0].textContent;
  const values = (r, code) => [
    ['First passes', fraction(r)], ['Flat records', fraction(r.split.flat)],
    ['Unchanged controls', fraction(r.split.nested)],
    ...code ? [['Working repairs', number(r.executable)], ['Test runs', number(r.checks)]] : [],
    ['Initial input tokens', number(r.initialInput)],
    ['Fresh input', number(r.input)], ['Cache reads', number(r.cacheRead)],
    ['Cache writes', number(r.cacheWrite)], ['Output tokens', number(r.output)],
    ['Metered calls', number(r.calls)], ['Unpriced calls', number(r.unknownCalls)],
    ['Limit or exit', number(r.statuses.limit + r.statuses.exit)], ['Cost per pass', cost(r.costPerSuccess)],
  ];
  function show() {
    get('comparison').hidden = true;
    get('waiting').hidden = false;
    const agent = get('client').value, task = get('workload').value;
    const repeat = get('repeat').value, price = get('price').value;
    const groups = ['observed', 'cold'].map(p => rowResults[p]?.[agent]?.[task]);
    if (groups.some(g => g?.byRepeat?.length !== 2 || g.omitted?.length !== 4)) return;
    const group = rowResults[price][agent][task];
    const row = repeat === 'all' ? group : group.byRepeat[repeat];
    const { baseline: a, optimized: b } = row;
    const verdict = groups.some(g => g.inconclusive) ? 'inconclusive' :
      groups.every(g => g.meetsTarget) ? 'met the target' : 'missed the target';
    const notes = [];
    if (a.unknownCalls || b.unknownCalls) notes.push('At least one call has unknown cost.');
    if (!a.first || !b.first) notes.push('A setup had no correct completions.');
    if (b.first && !b.split.flat.first) notes.push('All APE passes came from unchanged attachments.');
    if (b.first < a.first) notes.push('First-attempt accuracy fell.');
    if (b.executable < a.executable) notes.push('Fewer files passed all ten tests.');
    if (row.savings < 0) notes.push('Each correct task cost more.');
    if (repeat === 'all') {
      const available = group.omitted.filter(Number.isFinite);
      if (available.length >= 2) notes.push('Leaving out one project at a time gave savings from ' +
        change(Math.min(...available)) + ' to ' + change(Math.max(...available)) + '. ' +
        available.length + ' of 4 comparisons had defined savings.');
      else notes.push('Fewer than two comparisons had defined savings after leaving one project out.');
    }
    get('change').textContent = change(row.savings);
    get('conclusion').textContent = notes.join(' ');
    get('rule').textContent = 'Across both repeats and prices, the result for this agent and workload ' +
      (verdict === 'inconclusive' ? 'was ' : '') + verdict + '. First and eventual passes are equal. Each attempt included any retries inside the session.';
    get('caption').textContent = [label('client'), label('workload'), label('repeat')].join(' · ');
    const original = values(a, task === 'code'), compact = values(b, task === 'code');
    get('metrics').replaceChildren();
    for (const [i, [key, value]] of original.entries()) {
      const tr = get('metrics').insertRow();
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = key;
      tr.append(heading);
      tr.insertCell().textContent = value;
      tr.insertCell().textContent = compact[i][1];
    }
    get('waiting').hidden = true;
    get('comparison').hidden = false;
  }
  for (const id of ['client', 'workload', 'repeat', 'price']) get(id).onchange = show;
  show();
})();
