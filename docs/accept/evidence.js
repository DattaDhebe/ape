'use strict';

(() => {
  const el = id => document.getElementById(id);
  const number = n => n.toLocaleString('en-US');
  const money = n => n === null ? 'Undefined' : '$' + n.toFixed(6);
  const data = window.apeHandoff;
  if (!data) {
    el('change').textContent = 'Results unavailable';
    return;
  }
  function render() {
    const study = data[el('model').value].find(s => s.agent + '-' + s.workload === el('group').value);
    const view = study[el('rate').value];
    const choice = el('round').value;
    const row = choice === 'all' ? view : view.rounds[Number(choice) - 1];
    const { savings, baseline: a, optimized: b } = row;
    const invalid = a.unknown || b.unknown;
    el('change').textContent = savings === null ? 'Undefined' : savings === 0 ? 'Unchanged' :
      Math.abs(100 * savings).toFixed(1) + '% ' + (savings > 0 ? 'lower' : 'higher');
    el('accuracy').textContent = invalid ? 'Some provider charges are unknown. Recorded costs are lower bounds.' :
      savings === null ? 'At least one setup had no correct answers.' :
      !row.gained && !row.lost ? 'Both setups solved the same tasks after retries.' :
      'After retries, APE gained ' + row.gained + ' correct results and lost ' + row.lost + '.';
    el('mistakes').textContent = b.changed ?
      'APE removed ' + b.changed + (b.changed === 1 ? ' fence. ' : ' fences. ') +
        (b.changedWrong ? b.changedWrong + ' of those replies contained incorrect values.' :
          'Every unwrapped reply passed the exact answer check.') :
      'APE left every reply unchanged. There were no eligible Markdown fences to remove.';
    el('rule').textContent = (study.inconclusive ? 'Inconclusive.' : study.stretch ? 'Met the 50% stretch target.' :
      study.meets ? 'Met the 30% target.' : 'Missed the 30% target.') +
      ' The decision uses all repeats and both prices. It requires at least 30% savings, actual use of the filter and no drop in first or eventual passes in every comparison.';
    el('caption').textContent = a.tasks + ' tasks per setup';
    el('stats').replaceChildren();
    const tokens = t => Object.values(t.tokens).reduce((x, y) => x + y, 0);
    for (const [label, format] of [
      ['First passes', t => t.first], ['Eventual passes', t => t.success],
      ['Wrong values accepted', t => t.acceptedWrong], ['Retries', t => t.retries],
      ['Model calls', t => t.calls], ['Known tokens', t => number(tokens(t))],
      ['Retry spend', t => money(t.retrySpend)], ['Known spend', t => money(t.known)],
      ['Cost per pass', t => money(t.cost)],
    ]) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = label;
      tr.append(th);
      for (const arm of [a, b]) {
        const cell = document.createElement('td');
        cell.textContent = format(arm);
        tr.append(cell);
      }
      el('stats').append(tr);
    }
  }
  for (const id of ['model', 'group', 'round', 'rate']) el(id).addEventListener('change', render);
  render();
})();
