'use strict';

(() => {
  const { comparison, data } = window.apeOpeningResults;
  const find = id => document.getElementById(id);
  const labels = { baseline: 'Original', counts: 'APE guide', optimized: 'First read' };
  const number = value => value.toLocaleString('en-US');
  const usd = value => value == null ? 'Undefined' : '$' + (Math.round(value * 1e6) / 1e6).toFixed(6);
  const pct = value => (100 * Math.abs(value)).toFixed(1) + '%';
  const passes = row => row.first + '/' + row.attempts + ' · ' + pct(row.first / row.attempts);
  const lower = (row, value) => (row.unknown ? '≥ ' : '') + value;
  const el = (name, text) => {
    const node = document.createElement(name);
    if (text != null) node.textContent = text;
    return node;
  };

  function metric(title, keys, rows, field, format, limit) {
    const card = el('article');
    card.append(el('h3', title));
    const max = limit ?? Math.max(0, ...rows.map(r => r[field] ?? 0));
    for (const [i, row] of rows.entries()) {
      const value = row[field];
      const name = labels[keys[i]];
      const valueText = format(row);
      card.append(el('p', name), el('b', valueText));
      if (value != null && max > 0) {
        const bar = el('progress');
        bar.max = max;
        bar.value = value;
        bar.setAttribute('aria-label', name + ' · ' + title);
        bar.setAttribute('aria-valuetext', valueText);
        card.append(bar);
      }
    }
    return card;
  }

  function account(name, row) {
    const block = el('div');
    block.append(el('h3', labels[name] + ' · usage'));
    const ledger = el('dl');
    const add = (key, value) => ledger.append(el('dt', key), el('dd', String(value)));
    add('Metered model calls', row.calls);
    add('Sessions with usage gaps', row.unknown);
    add('Fresh input', number(row.input));
    add('Cache reads', number(row.cacheRead));
    add('Cache writes', number(row.cacheWrite));
    add('Output', number(row.output));
    add('Estimated spend', lower(row, usd(row.knownCost)));
    add('Host reads', row.hostReads);
    add('Confirmed first reads', row.firstReceipts);
    add('Model reads or searches', row.modelReads);
    add('Call limits / exits', row.limits + ' / ' + row.exits);
    if (row.repairs) add('Repair attempts', row.repairs);
    block.append(ledger);
    return block;
  }

  function repairSteps(name, row) {
    const section = el('div');
    section.append(el('strong', labels[name] + ' · ' + row.repairs + (row.repairs === 1 ? ' repair' : ' repairs')));
    for (const [label, n] of [['Saved file', row.saved], ['Passed visible tests', row.visible],
      ['Passed independent checks', row.executable], ['Met delivery requirements', row.delivered]]) {
      const stat = el('div');
      stat.append(el('span', label), el('strong', String(n)));
      const progress = el('progress');
      progress.max = row.repairs;
      progress.value = n;
      progress.setAttribute('aria-label', labels[name] + ' · ' + label);
      progress.setAttribute('aria-valuetext', n + ' of ' + row.repairs);
      section.append(stat, progress);
    }
    return section;
  }

  function render() {
    const keys = find('versus').value.split('-');
    const agent = find('client').value;
    const [before, after] = keys;
    const options = { agent, before, after, price: find('pricing').value,
      workload: find('workload').value || undefined, language: find('locale').value || undefined,
      repeat: Number(find('round').value) || undefined };
    const view = comparison(data, options);
    const rows = [view.before, view.after];
    const [a, b] = rows;
    find('deltas').replaceChildren(
      metric('First-pass accuracy', keys, rows, 'first', passes, a.attempts),
      metric('Total tokens', keys, rows, 'tokens', row => lower(row, number(row.tokens))),
      metric('Estimated USD per pass', keys, rows, 'costPerSuccess', row => usd(row.costPerSuccess)));
    const notes = [];
    if (a.unknown || b.unknown) notes.push('Missing usage leaves only minimum token and spend totals. Cost per pass is undefined for the affected setup.');
    if (!a.first || !b.first) notes.push('At least one setup had zero passes, so the savings percentage is undefined.');
    if (view.interrupted) notes.push('The pause changed the cache history for this comparison. Treat it as inconclusive.');
    if (view.savings != null) {
      const delta = view.savings;
      notes.push('Estimated cost per pass ' + (Math.abs(delta) < 1e-12 ? 'was unchanged.' :
        (delta > 0 ? 'fell ' : 'rose ') + pct(delta) + '.'));
    }
    notes.push('First passes lost ' + view.lost + ' · gained ' + view.gained + '.');
    if (a.executable > b.executable) notes.push('Fewer repairs passed independent tests.');
    if (after === 'optimized') {
      notes.push('The selector chose a file for ' + view.selected + ' of ' + a.attempts + ' requests.');
    }
    if (!options.repeat) {
      const rounds = [1, 2].map(repeat => comparison(data, { ...options, repeat }));
      const show = n => n === null ? 'undefined' : (n * 100).toFixed(1) + '%';
      notes.push('Savings per pass in rounds 1 and 2 were ' + rounds.map(r => show(r.savings)).join(' and ') + '.');
      if (rounds.some(r => r.undefinedPrice) || rounds.some(r => r.savings >= 0.3) && rounds.some(r => r.savings < 0.3)) {
        notes.push('The two rounds do not establish a consistent decision at 30%.');
      }
    }
    const notice = find('outcome');
    notice.dataset.review = String(!!view.lost || view.interrupted || view.undefinedPrice || view.savings < 0);
    const count = a.attempts === 1 ? '1 matched pair' : a.attempts + ' matched pairs';
    notice.replaceChildren(el('strong', count + ' · ' + (options.repeat ? 'one round' : 'two rounds')),
      el('p', notes.join(' ')), el('p', 'Automatic reads stay off. The selector missed both writing sources. Small subgroups cannot qualify a release.'));
    find('repairDetails').hidden = !a.repairs;
    if (a.repairs) {
      find('repairs').replaceChildren(repairSteps(before, a), repairSteps(after, b));
      find('repairNote').textContent = a.unknown || b.unknown
        ? 'Only confirmed outcomes count. The paused repair has no final file grade and counts as a failed delivery.'
        : 'A passing file can still miss the required before or after test report.';
    }
    find('accounts').replaceChildren(account(before, a), account(after, b));
  }

  find('sessionViews').addEventListener('change', render);
  render();
  find('sessionViews').hidden = false;
})();
