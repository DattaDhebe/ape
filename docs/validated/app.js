'use strict';

function compare(data, { agent, language = 'all', workload = 'all', repeat = 'all', cache = 10 }) {
  const rows = data.pairs.filter(p => p.agent === agent && (workload === 'all' || p.workload === workload) &&
    (language === 'all' || p.language === language) && (repeat === 'all' || p.repeat === Number(repeat)));
  const rate = { ...data.rates, cacheRead: cache / 100 };
  function summarize(arm) {
    const sum = field => rows.reduce((n, row) => n + Number(row[arm][field]), 0);
    const tokens = Object.keys(rate).reduce((n, key) => n + sum(key), 0);
    const spend = Object.entries(rate).reduce((n, [key, price]) => n + sum(key) * price, 0) / 1e6 + sum('extraCost');
    const success = sum('success');
    return { attempts: rows.length, tokens, input: sum('input'), spend, costPerSuccess: success ? spend / success : null,
      first: sum('first'), success, calls: sum('calls'), cacheRead: sum('cacheRead') };
  }
  const before = summarize('before'), after = summarize('after');
  return { before, after, selected: rows.filter(p => p.selected).length,
    gained: rows.filter(p => !p.before.first && p.after.first).length,
    lost: rows.filter(p => p.before.first && !p.after.first).length };
}

function change(before, after) {
  if (!before || after === null) return '—';
  const difference = (after / before - 1) * 100;
  if (!difference) return 'No change';
  const amount = Math.abs(difference);
  return (amount < 0.05 ? '<0.1' : amount.toFixed(1)) + '% ' + (difference < 0 ? 'lower' : 'higher');
}

function renderComparison(data) {
  const get = id => document.getElementById(id);
  const el = (tag, text) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const dollars = n => n === null ? '—' : '$' + n.toFixed(6);
  const count = n => n.toLocaleString('en-US');


  function card(agent, title, options) {
    const { before: a, after: b, selected, gained, lost } = compare(data, { agent, ...options });
    const box = el('section');
    box.className = 'panel';
    box.append(el('h2', title), el('p', `Shorter role used on ${selected} of ${a.attempts} attempts`));
    const chart = el('div');
    chart.className = 'chart';
    const label = el('h3', 'Estimated cost per success');
    const delta = el('strong', change(a.costPerSuccess, b.costPerSuccess));
    const max = Math.max(a.costPerSuccess ?? 0, b.costPerSuccess ?? 0);
    chart.append(label, delta);
    for (const [name, row] of [['Before', a], ['After', b]]) {
      const bar = el('progress');
      bar.setAttribute('aria-hidden', 'true');
      bar.max = max || 1;
      bar.value = row.costPerSuccess ?? 0;
      chart.append(el('span', name), bar, el('b', dollars(row.costPerSuccess)));
    }
    const changes = el('div');
    changes.className = 'changes';
    for (const [key, name] of [['tokens', 'Total tokens'], ['spend', 'Est. spend']]) {
      const detail = el('div');
      detail.append(el('span', name), el('b', change(a[key], b[key])));
      detail.dataset.increase = String(b[key] > a[key]);
      changes.append(detail);
    }
    box.append(chart, changes);
    const table = el('table');
    table.setAttribute('aria-label', title + ' benchmark results');
    const header = table.createTHead().insertRow();
    for (const text of ['Measure', 'Before', 'After']) {
      const th = el('th', text);
      th.scope = 'col';
      header.append(th);
    }
    const body = table.createTBody();
    for (const [key, text, format] of [
      ['first', 'First try', n => n + ' / ' + a.attempts],
      ['success', 'Final passes', n => n + ' / ' + a.attempts],
      ['calls', 'Model calls', count],
      ['tokens', 'Total tokens', count],
      ['input', 'Fresh input', count],
      ['cacheRead', 'Cached reads', count],
      ['spend', 'Est. spend', dollars],
    ]) {
      const tr = body.insertRow();
      const th = el('th', text);
      th.scope = 'row';
      tr.append(th, el('td', format(a[key])), el('td', format(b[key])));
    }
    box.append(table, el('p', `First-try results · ${gained} gained, ${lost} lost`));
    if (!a.success || !b.success) {
      box.append(el('p', 'Cost per success is undefined for a run with no passes.'));
    }
    if (!selected) box.append(el('p', 'These requests kept the standard role. Other calls can still change cache reuse.'));
    return box;
  }

  const ids = ['workload', 'language', 'repeat', 'cache'];
  function update() {
    const options = Object.fromEntries(ids.map(id => [id, get(id).value]));
    get('rate').textContent = '$' + (options.cache / 100).toFixed(2);
    get('cache').setAttribute('aria-valuetext', get('rate').textContent + ' per million reads');
    get('results').replaceChildren(card('codex', 'Codex', options), card('claude', 'Claude Code', options));
  }
  for (const id of ids) get(id).addEventListener('input', update);
  get('reset').addEventListener('click', () => {
    for (const id of ids) get(id).value = id === 'cache' ? '10' : 'all';
    update();
  });
  update();

  return { get, el };
}

function start(data, intent) {
  const { get, el } = renderComparison(data);
  const names = { code: 'Code repair', extraction: 'Extraction', classification: 'Classification', writing: 'Writing' };
  const request = get('request');
  const buttons = [...get('examples').querySelectorAll('button')];
  function preview() {
    const example = data.examples.find(e => e.request === request.value);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(data.examples[i] === example)));
    const topic = intent(request.value)?.topic ?? null;
    const wrong = example && example.expected !== topic;
    const description = topic ? 'Proposed role · ' + names[topic] : 'Keep standard instructions';
    const decision = get('decision');
    decision.dataset.wrong = String(!!wrong);
    decision.replaceChildren(el('strong', description));
    if (wrong) {
      const reason = topic ? 'False selection. The outcome of the call is still unknown.'
        : 'Missed task. The expected role was ' + names[example.expected].toLowerCase() + '.';
      decision.append(el('p', reason));
    }
    get('instructions').hidden = !topic;
    get('role').textContent = topic ? data.roles[topic] : '';
  }
  request.addEventListener('input', preview);
  buttons.forEach((button, i) => button.addEventListener('click', () => {
    request.value = data.examples[i].request;
    request.scrollTop = 0;
    preview();
  }));
  buttons[1].click();
}

if (typeof module === 'object') module.exports = { compare, change };
else if (window.apeValidated) start(window.apeValidated, window.apeIntent);
else window.apeComparison = { compare, change, renderComparison };
