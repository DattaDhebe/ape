(() => {
  const data = window.apeRepairs;
  if (!data) return;
  const id = name => document.getElementById('repair-' + name);
  const client = id('client'), group = id('group'), price = id('price');
  const integer = n => n.toLocaleString('en-US');
  const percent = n => (n * 100).toFixed(1) + '%';
  const money = n => n === null ? 'Undefined' : '$' + n.toFixed(6);
  const arms = ['Original', 'Hook on'];
  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }
  function metric(label, values, format, max = Math.max(0, ...values)) {
    const block = document.createElement('div');
    block.append(element('strong', label));
    values.forEach((value, i) => {
      const row = document.createElement('div');
      row.className = 'bar';
      row.append(element('span', arms[i]), element('b', format(value)));
      block.append(row);
      if (value !== null) {
        const bar = document.createElement('progress');
        bar.max = max || 1;
        bar.value = value;
        bar.setAttribute('aria-label', label + ' · ' + arms[i]);
        bar.setAttribute('aria-valuetext', format(value));
        if (i) bar.className = 'with-hook';
        block.append(bar);
      }
    });
    return block;
  }
  function render() {
    const agent = data[client.value];
    const key = group.value;
    const view = key === 'pooled' ? agent.pooled : key === 'r1' ? agent.rounds[0] :
      key === 'r2' ? agent.rounds[1] : agent.languages[key];
    const pair = [view.baseline, view.nearby];
    const values = f => pair.map(f);
    const full = price.value === 'full';
    const partial = pair.some(a => a.statuses.unmetered);
    const change = full ? view.fullSavings : view.savings;
    const name = client.selectedOptions[0].textContent;
    id('logo').src = 'icons/' + (client.value === 'codex' ? 'codex' : 'claudecode') + '-color.svg';
    id('title-value').textContent = name + ' · ' + group.selectedOptions[0].textContent;
    id('cost').textContent = change === null ? 'Cost comparison undefined' : change === 0 ?
      'No change in cost per success' : percent(Math.abs(change)) + (change > 0 ? ' lower' : ' higher') + ' cost per success';
    id('chart').replaceChildren(
      metric('First-pass accuracy', values(a => a.accuracy), percent, 1),
      metric(partial ? 'Known task tokens' : 'Total task tokens', values(a => a.tokens), integer),
      metric('Est. USD per success', values(a => full ? a.fullCostPerSuccess : a.costPerSuccess), money)
    );
    const a = view.baseline, b = view.nearby;
    id('outcomes').textContent = 'Correct deliveries went from ' + a.successes + ' to ' + b.successes +
      ' out of ' + a.attempts + '. Matched attempts gained ' + view.wins + ' and lost ' + view.losses +
      ' successes. We observed ' + b.hints + ' hints across ' + b.edits + ' saved changes with the hook.' +
      (partial ? ' An interrupted session makes the usage totals lower bounds and the cost comparison undefined.' : '');
    id('full').textContent = name + ' across both rounds and both cache prices · ' + agent.decision.label +
      '. The target requires at least 30% lower cost per success with first-pass accuracy maintained in each round and overall.';
    const known = a => a.extraCost + (a.input * data.rates.input + a.output * data.rates.output +
      a.cacheWrite * data.rates.cacheWrite + a.cacheRead * (full ? data.fullCacheRead : data.rates.cacheRead)) / 1e6;
    const rows = [
      ['Working fixes', a => a.working], ['Verified after edit', a => a.verified],
      ['Failed deliveries', a => a.attempts - a.successes],
      ['Limits reached', a => a.statuses.limit], ['Invalid responses', a => a.statuses.invalid],
      ['Client exits', a => a.statuses.exit], ['Incomplete usage', a => a.statuses.unmetered],
      ['Metered calls', a => a.calls], ['Fresh input', a => a.input],
      ['Cache reads', a => a.cacheRead], ['Cache writes', a => a.cacheWrite], ['Output', a => a.output],
      ['Est. USD on known usage', a => money(known(a))],
      ['Est. total USD', a => money(full ? a.fullCost : a.cost)],
    ];
    id('detail').tBodies[0].replaceChildren(...rows.map(([label, get]) => {
      const row = document.createElement('tr');
      const th = element('th', label);
      th.scope = 'row';
      row.append(th, ...values(get).map(v => element('td', typeof v === 'number' ? integer(v) : v)));
      return row;
    }));
  }
  for (const select of [client, group, price]) select.addEventListener('change', render);
  render();
  id('player').hidden = false;
})();
