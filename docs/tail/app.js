'use strict';

function groups(rows) {
  return ['cold', 'same', 'switch'].map(key => {
    const list = rows.filter(p => p.transition === key);
    const total = arm => list.reduce((n, p) => n + p[arm].input, 0);
    return { key, count: list.length, before: total('before'), after: total('after') };
  });
}

function show(data, tail, view) {
  const { get, el } = view.renderComparison(data);
  const names = { code: 'Code repair', classification: 'Classification', extraction: 'Extraction', writing: 'Writing' };
  const number = n => n.toLocaleString('en-US');
  const label = { cold: 'First call', same: 'Same role', switch: 'Role changed' };
  const strip = get('strip');
  function inspect(pair, selected) {
    for (const button of strip.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button === selected));
    const title = el('strong', 'Round ' + pair.repeat + ' · ' + pair.position + ' · ' + names[pair.workload] +
      ' · ' + pair.language.toUpperCase() + ' · ' + label[pair.transition]);
    function summary(name, row) {
      return el('p', name + ' · ' + number(row.input) + ' fresh + ' + number(row.cacheRead) + ' cached · ' +
        number(row.output) + ' output · ' + (row.success ? 'Passed' : 'Failed'));
    }
    get('detail').replaceChildren(title, summary('Before', pair.before), summary('After', pair.after));
  }
  function sequence() {
    const pairs = data.pairs.filter(p => p.agent === get('agent').value);
    strip.replaceChildren();
    for (const repeat of [1, 2]) {
      const line = el('div');
      const items = pairs.filter(p => p.repeat === repeat).sort((a, b) => a.position - b.position);
      for (const pair of items) {
        const button = el('button', pair.position);
        button.type = 'button';
        button.dataset.short = String(pair.selected);
        button.dataset.switch = String(pair.transition === 'switch');
        button.setAttribute('aria-label', 'Round ' + repeat + ', call ' + pair.position + ', ' +
          (pair.selected ? 'short' : 'standard') + ' role, ' + label[pair.transition]);
        button.addEventListener('click', () => inspect(pair, button));
        line.append(button);
      }
      strip.append(el('h3', 'Round ' + repeat), line);
    }
    strip.querySelector('[data-switch="true"]').click();
    get('transitions').replaceChildren(...groups(pairs).map(row => {
      const tr = el('tr');
      const th = el('th', label[row.key]);
      th.scope = 'row';
      tr.append(th, ...[row.count, row.before, row.after].map(n => el('td', number(n))));
      return tr;
    }));
  }
  get('agent').addEventListener('change', sequence);
  sequence();

  const original = get('original'), answer = get('answer');
  function assess() {
    const text = window.apeUnchanged(original.value, answer.value);
    const notice = get('noticeText');
    notice.dataset.match = String(!!text);
    notice.textContent = text || 'No exact match detected. Check the answer against the requirements.';
  }
  for (const text of [original, answer]) text.addEventListener('input', assess);
  for (const id of ['change', 'copy']) get(id).addEventListener('click', () => {
    original.value = original.defaultValue;
    answer.value = id === 'copy' ? answer.defaultValue : answer.defaultValue.replace('xs.length', 'xs.length - 1');
    assess();
  });
  assess();

  const request = get('request');
  const buttons = [...get('examples').querySelectorAll('button')];
  function preview() {
    const example = data.examples.find(e => e.request === request.value);
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(data.examples[i] === example)));
    const topic = tail.select(request.value);
    const wrong = example && example.expected !== topic;
    const decision = get('decision');
    decision.dataset.wrong = String(!!wrong);
    decision.replaceChildren(el('strong', topic ? 'Selected · ' + names[topic] : 'Keep standard instructions'));
    if (wrong) decision.append(el('p', 'Incorrect selection. The rule for a draw was agreed in a meeting and is missing here.'));
    get('instructions').hidden = !topic;
    get('role').textContent = topic ? tail.role : '';
    get('reminder').textContent = topic ? tail.reminders[topic] : '';
  }
  request.addEventListener('input', preview);
  buttons.forEach((button, i) => button.addEventListener('click', () => {
    request.value = data.examples[i].request;
    request.scrollTop = 0;
    preview();
  }));
  buttons[0].click();
}

if (typeof module === 'object') module.exports = { groups };
else show(window.apeTailData, window.apeTail, window.apeComparison);
