(() => {
  'use strict';
  if (typeof sourceChecks === 'undefined' || !Array.isArray(sourceChecks) ||
      !['approved', 'reading', 'whole-read'].every(id => sourceChecks.find(set => set.id === id)?.rows?.length)) return;
  const get = id => document.getElementById(id);
  const languages = { en: 'English', es: 'Spanish', fr: 'French' };
  const groups = { document: 'Document', control: 'Negative control', repair: 'Code repair', inline: 'Inline data' };
  const outcomes = { extra: 'Extra file', wrong: 'Wrong file', missed: 'Missed file', correct: 'Correct file', none: 'Correctly chose no file' };
  const order = Object.keys(outcomes);
  const node = (tag, text) => {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    return el;
  };

  function outcome(row, key) {
    if (row.expected === null) return row[key] === null ? 'none' : 'extra';
    if (row[key] === null) return 'missed';
    return row[key] === row.expected ? 'correct' : 'wrong';
  }

  const inLanguage = row => !get('language').value || row.language === get('language').value;
  function summary(set, index) {
    const rows = set.rows.filter(inLanguage);
    const needed = rows.filter(row => row.expected !== null).length;
    const article = node('article');
    const table = node('table');
    const head = node('thead');
    const titles = node('tr');
    for (const title of ['Choice', set.before, set.label]) {
      const th = node('th', title);
      th.scope = 'col';
      titles.append(th);
    }
    head.append(titles);
    const body = node('tbody');
    for (const key of ['correct', 'missed', 'wrong', 'extra']) {
      const total = key === 'extra' ? rows.length - needed : needed;
      const tr = node('tr');
      const th = node('th', outcomes[key]);
      th.scope = 'row';
      tr.append(th);
      for (const side of ['before', 'after']) {
        const count = rows.filter(row => outcome(row, side) === key).length;
        const cell = node('td', total ? count + '/' + total : 'No cases');
        if (key === 'correct' && total) {
          const bar = node('progress');
          bar.max = total;
          bar.value = count;
          bar.setAttribute('aria-hidden', 'true');
          cell.append(bar);
        } else if (count) cell.className = 'error';
        tr.append(cell);
      }
      body.append(tr);
    }
    table.append(node('caption', 'Set ' + (index + 1) + ' · ' + set.label), head, body);
    article.append(table);
    return article;
  }

  function choice(title, path, result) {
    const item = node('div');
    const file = node('dd');
    file.append(node('code', path ?? 'No file'));
    if (result) {
      const badge = node('span', outcomes[result]);
      badge.className = 'change ' + (result === 'correct' || result === 'none' ? 'gain' : 'loss');
      file.append(badge);
    }
    item.append(node('dt', title), file);
    return item;
  }

  let index, set, matches;
  function show() {
    const row = matches[index];
    get('previous').disabled = index === 0;
    get('next').disabled = index + 1 >= matches.length;
    get('cases').hidden = !row;
    if (!row) {
      get('matched').textContent = 'No matching requests. Try another outcome, type or language.';
      return;
    }
    const workload = row.workload && row.workload !== 'code' ? ' · ' + row.workload : '';
    get('matched').textContent = (index + 1) + ' of ' + matches.length + ' · ' +
      languages[row.language] + ' · ' + groups[row.group] + workload + ' · ' + outcomes[outcome(row, 'after')];
    get('request').lang = row.language;
    get('request').textContent = row.request;
    get('choices').replaceChildren(choice('Expected', row.expected),
      choice(set.before, row.before, outcome(row, 'before')), choice(set.label, row.after, outcome(row, 'after')));
    get('attachment').hidden = !(set.id === 'reading' && row.group === 'control' && row.after === 'salon/stands.md');
    const whole = set.id === 'whole-read' && row.group === 'control';
    get('deferred').hidden = !(whole && row.after === 'photos/credits.md');
    get('cancelled').hidden = !(whole && row.after === 'coro/salas.txt');
  }

  function filter() {
    set = sourceChecks.find(test => test.id === get('screen').value);
    const result = get('result').value, group = get('group').value;
    matches = set.rows.filter(row => inLanguage(row) && (!group || row.group === group) &&
      (!result || outcome(row, 'after') === result));
    // Put unexpected choices first without changing the frozen rows.
    const rank = row => order.indexOf(outcome(row, 'after'));
    matches.sort((a, b) => rank(a) - rank(b));
    index = 0;
    show();
  }
  function refresh() {
    get('metrics').replaceChildren(...sourceChecks.map(summary));
    filter();
  }
  get('language').addEventListener('change', refresh);
  get('filters').addEventListener('change', filter);
  get('previous').addEventListener('click', () => { index--; show(); });
  get('next').addEventListener('click', () => { index++; show(); });
  get('reset').addEventListener('click', () => {
    for (const id of ['language', 'screen', 'result', 'group']) get(id).selectedIndex = 0;
    refresh();
  });
  refresh();
  get('missing').hidden = true;
  get('results').hidden = false;
  get('examples').hidden = false;
})();
