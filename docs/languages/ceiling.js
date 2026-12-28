'use strict';
(() => {
  const el = id => document.getElementById(id);
  const number = n => n.toLocaleString('en-US');
  const money = n => n === null ? '—' : '$' + n.toFixed(7);
  const relative = n => n === null ? 'comparison undefined' :
    n === 0 ? 'unchanged' : Math.abs(n * 100).toFixed(1) + '% ' + (n > 0 ? 'lower' : 'higher');
  const node = (tag, text) => {
    const item = document.createElement(tag);
    if (text !== undefined) item.textContent = text;
    return item;
  };

  function chart(label, values, format, maximum) {
    const card = node('article');
    card.append(node('h3', label));
    const max = maximum ?? Math.max(...values, 0.00000001);
    for (const [i, value] of values.entries()) {
      const group = node('div');
      group.append(node('span', el(i ? 'after' : 'before').textContent), node('strong', format(value)));
      const bar = node('progress');
      bar.max = max;
      bar.value = value ?? 0;
      bar.hidden = value === null;
      bar.setAttribute('aria-hidden', 'true');
      group.append(bar);
      card.append(group);
    }
    return card;
  }

  function render() {
    const gloss = el('choose-gloss').getAttribute('aria-current') === 'true';
    const group = (gloss ? window.apeGloss : window.apeCeiling).filter(r =>
      r.agent === el('agent').value && r.task === el('task').value && r.language === el('language').value);
    const row = group.find(r => r.repeat === Number(el('repeat').value));
    const pooled = group.find(r => !r.repeat);
    const full = el('price').value === 'full';
    const a = row.baseline, b = row.optimized;
    const pair = name => [a[name], b[name]];
    const ratio = n => number(n) + ' / ' + number(a.attempts);
    const per = full ? 'fullPerSuccess' : 'perSuccess';
    const spend = full ? 'fullSpend' : 'spend';
    const saving = full ? row.fullSavings : row.savings;
    el('headline').textContent = 'Estimated cost per success is ' +
      (saving === null ? 'not comparable' : relative(saving)) + '. Total tokens are ' +
      relative(1 - b.tokens / a.tokens) + '.';
    el('charts').replaceChildren(
      chart('Correct on first try', pair('first'), ratio, a.attempts),
      chart('Correct after retries', pair('success'), ratio, a.attempts),
      chart('All tokens', pair('tokens'), number),
      chart('Estimated cost per success', pair(per), money));
    el('pairs').textContent = 'Matched first attempts gained ' + row.firstGained + ' and lost ' +
      row.firstLost + ' passes. Final results gained ' + row.gained + ' and lost ' + row.lost + '.';
    el('verdict').textContent = pooled.firstLost || pooled.lost ?
      'The change failed the accuracy check. Across both rounds it lost ' + pooled.firstLost +
      ' first-pass and ' + pooled.lost + ' final successes. The original setup stays in place.' :
      row.task === 'all' ?
      'The combined view is descriptive. Choose one task to see the decision across rounds and prices.' :
      row.inconclusive ? 'Inconclusive across the two rounds or both prices.' :
      row.target ? 'This group met the ' + (row.stretch ? '50% stretch' : '30%') + ' threshold in this small sample.' :
      'This group fell short of the 30% goal across the rounds and prices.';

    const detail = (label, key, format = number) => {
      const tr = node('tr');
      const title = node('th', label);
      title.scope = 'row';
      tr.append(title, ...pair(key).map(value => node('td', format(value))));
      return tr;
    };
    el('ledger').replaceChildren(
      detail('Tasks', 'attempts'), detail('First replies at limit or incomplete', 'limited'),
      detail('Wrong values accepted on first try', 'firstWrongValue'),
      detail('Retries', 'retries'), detail('Successful retries', 'recovered'),
      detail('Wrong values accepted on retry', 'retryWrongValue'), detail('All calls', 'calls'),
      detail('Fresh input', 'input'), detail('Cache reads', 'cacheRead'), detail('Cache writes', 'cacheWrite'),
      detail('First reply output', 'firstOutput'), detail('All output', 'output'),
      detail('All tokens', 'tokens'), detail('Of which retries', 'retryTokens'),
      detail('Estimated spend', spend, money),
      detail('Of which retries', full ? 'fullRetrySpend' : 'retrySpend', money),
      detail('Cost per success', per, money));
  }
  for (const id of ['agent', 'task', 'language', 'repeat', 'price']) el(id).addEventListener('change', render);
  function choose() {
    if (location.hash && !['#limits', '#gloss'].includes(location.hash) && el('description').textContent) return;
    const gloss = location.hash === '#gloss';
    el('choose-gloss').setAttribute('aria-current', String(gloss));
    el('choose-limits').setAttribute('aria-current', String(!gloss));
    el('before').textContent = gloss ? 'Original' : '128 tokens';
    el('after').textContent = gloss ? 'Trial' : '16 tokens';
    el('csv').href = gloss ? 'gloss.csv' : 'ceiling.csv';
    el('description').textContent = gloss ?
      'The application adds a short bilingual note only to the first Kiswahili call. English and Arabic are unchanged controls. Both setups allow 128 output tokens.' :
      'The first reply can use up to 128 or 16 output tokens. Both setups retry a failed format check once. Every retry has the same 128-token limit.';
    render();
  }
  window.addEventListener('hashchange', choose);
  choose();
})();
