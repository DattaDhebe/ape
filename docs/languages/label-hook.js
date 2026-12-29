'use strict';

(() => {
  const get = id => document.getElementById(id);
  const count = n => n.toLocaleString('en-US');
  const usd = n => n === null ? '—' : '$' + n.toFixed(7);
  const sum = values => values.reduce((total, n) => total + n, 0);
  const { rows, selected, falsePositives } = labelTrial;

  get('verdict').textContent = 'The hook stays off by default. It matched ' + sum(selected) +
    ' of 24 requests (' + selected[0] + ' English, ' + selected[1] + ' Spanish, ' + selected[2] +
    ' French) and ' + sum(falsePositives) + ' of 36 controls. Each language needed at least 4 of 8 matches.';

  function change(savings) {
    if (savings === null) return 'Cannot compare estimated cost per success.';
    if (Math.abs(savings) < 1e-12) return 'Estimated cost per success is unchanged.';
    const amount = Math.abs(savings * 100);
    return 'Estimated cost per success is ' + (amount < 0.005 ? '<0.01' : amount.toFixed(2)) +
      '% ' + (savings > 0 ? 'lower' : 'higher') + ' with the hook.';
  }

  function render() {
    const row = rows.find(r => r.agent === get('agent').value && r.language === get('language').value &&
      r.repeat === Number(get('repeat').value) && r.price === get('price').value);
    const { baseline, optimized } = row;
    const { pairs, before, after } = row.silent;
    get('silent').textContent = 'On the ' + pairs + ' pairs without a reminder, estimated spend was ' +
      usd(before) + ' → ' + usd(after) + '. Earlier requests in the same group can affect cache reuse.';
    get('headline').textContent = change(row.savings) + (row.inconclusive ? ' Comparison inconclusive.' : '');
    get('pairs').textContent = row.gained + (row.gained === 1 ? ' pass' : ' passes') + ' gained · ' +
      row.lost + ' lost · Reminder added in ' +
      row.selected + ' of ' + optimized.attempts + ' attempts with the hook.' +
      (row.interrupted ? ' Missing usage interrupted cache reuse. Totals include recorded usage only.' : '');

    function detail(label, key, format = count) {
      const tr = document.createElement('tr');
      const title = document.createElement('th');
      title.scope = 'row';
      title.textContent = label;
      tr.append(title);
      for (const arm of [baseline, optimized]) {
        const cell = document.createElement('td');
        cell.textContent = format(arm[key], arm);
        if (key === 'first' || (key === 'costPerSuccess' && arm[key] !== null)) {
          const bar = document.createElement('progress');
          bar.max = key === 'first' ? arm.attempts : Math.max(baseline[key], optimized[key]) || 1;
          bar.value = arm[key];
          bar.setAttribute('aria-hidden', 'true');
          cell.append(bar);
        }
        tr.append(cell);
      }
      return tr;
    }
    const ratio = (n, arm) => n + ' / ' + arm.attempts;
    get('ledger').replaceChildren(
      detail('First passes', 'first', ratio), detail('Final passes', 'success', ratio),
      detail('Total tokens', 'tokens'), detail('Estimated spend', 'variableCost', usd),
      detail('Cost per success', 'costPerSuccess', usd));
    get('failures').replaceChildren(
      detail('Wrong label', 'wrong'), detail('Correct in Markdown', 'wrappedCorrect'),
      detail('Wrong in Markdown', 'wrappedWrong'), detail('Other output', 'other'),
      detail('Incomplete', 'incomplete'));
    get('usage').replaceChildren(
      detail('Metered calls', 'calls'), detail('Fresh input', 'input'), detail('Cache reads', 'cacheRead'),
      detail('Cache writes', 'cacheWrite'), detail('Output', 'output'), detail('Unmetered attempts', 'unknown'));
  }

  const request = get('request');
  function preview() {
    get('preview').textContent = singleLabel(request.value) ?
      'The hook would add this reminder.\n\n' + reminder : 'The hook would leave this request alone.';
    get('candidate').textContent = choiceRequest(request.value) ?
      'Matched a request for one answer with alternatives.' : 'No match. The original request stays unchanged.';
  }
  request.addEventListener('input', preview);
  get('reset').addEventListener('click', () => {
    request.value = request.defaultValue;
    preview();
  });
  for (const id of ['agent', 'language', 'repeat', 'price']) get(id).addEventListener('change', render);
  preview();
  render();
})();
