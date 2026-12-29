(() => {
  'use strict';
  if (typeof modelStudy === 'undefined' || !modelStudy?.models?.length) return;
  const { models, languages, tasks } = modelStudy;
  const get = id => document.getElementById(id);
  const element = (tag, text, style) => {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (style) el.className = style;
    return el;
  };
  const number = n => n.toLocaleString('en-US');
  const price = n => n == null ? '—' : '$' + n.toFixed(7);
  const pct = n => (n * 100).toFixed(1) + '%';
  function change(saved) {
    if (saved === null) return 'No cost comparison';
    if (Math.abs(saved) < 1e-10) return 'Unchanged';
    return (100 * Math.abs(saved)).toFixed(2) + '% ' + (saved > 0 ? 'lower' : 'higher');
  }

  function options(id, values) {
    for (const entry of values) {
      if (entry.id === 'all') continue;
      const option = element('option', entry.name);
      option.value = entry.id;
      get(id).append(option);
    }
  }

  // Keep the same rectangles when filters change so browsers can animate
  // between the measured widths. The numeric labels update immediately.
  function chart(container, title, format) {
    const box = element('div', undefined, 'metric');
    const heading = element('h4', title);
    const delta = element('p', undefined, 'delta');
    box.append(heading, delta);
    container.append(box);
    const tracks = ['Original', 'Shorter'].map(label => {
      const value = element('span');
      const legend = element('div', undefined, 'bar');
      legend.append(element('span', label), value);
      const draw = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);
      const track = draw('svg');
      track.setAttribute('aria-hidden', 'true');
      track.setAttribute('focusable', 'false');
      const bar = draw('rect');
      bar.setAttribute('height', '100%');
      track.append(bar);
      box.append(legend, track);
      return { value, track, bar };
    });
    return (pair, key, max, summary, warn) => {
      delta.textContent = summary;
      delta.className = warn ? 'delta loss' : 'delta';
      tracks.forEach(({value, bar, track}, i) => {
        const n = pair[i][key];
        value.textContent = format(pair[i]);
        track.setAttribute('data-missing', String(n === null));
        bar.setAttribute('width', (n === null || !max ? 0 : 100 * n / max) + '%');
      });
    };
  }

  function breakdown(parent, model) {
    const details = element('details');
    details.append(element('summary', 'Input, output and failed attempts'));
    const table = element('table');
    table.setAttribute('aria-label', 'Attempt and token details for ' + model.name);
    const header = element('thead'), labels = element('tr'), body = element('tbody');
    for (const title of ['Measure', 'Original', 'Shorter']) {
      const th = element('th', title);
      th.scope = 'col';
      labels.append(th);
    }
    header.append(labels);
    table.append(header, body);
    details.append(table);
    parent.append(details);
    return pair => {
      function row(title, format) {
        const tr = element('tr'), th = element('th', title);
        th.scope = 'row';
        tr.append(th, ...pair.map(side => element('td', format(side))));
        return tr;
      }
      body.replaceChildren(
        row('Failures', side => side.attempts - side.passes),
        row('Of those, truncated', side => side.truncated),
        row('Input tokens', side => number(side.input)),
        row('Output tokens', side => number(side.output)),
        row('Estimated spend', side => price(side.spend)));
    };
  }

  function card(model, index) {
    const article = element('article');
    const heading = element('h3', model.name);
    heading.id = 'model-' + index;
    article.setAttribute('aria-labelledby', heading.id);
    const head = element('div', undefined, 'bar');
    const title = element('div');
    title.append(heading, element('code', model.model));
    const changes = element('div', undefined, 'badges');
    const lost = element('span'), gained = element('span'), clipped = element('span');
    changes.append(lost, gained, clipped);
    head.append(title, changes);
    const charts = element('div', undefined, 'charts');
    article.append(head, charts);
    const passes = chart(charts, 'First replies passed', side => side.passes + '/' + side.attempts);
    const tokens = chart(charts, 'Total tokens', side => number(side.tokens));
    const cost = chart(charts, 'Est. cost per correct answer', side => price(side.perSuccess));
    const details = breakdown(article, model);
    get('models').append(article);
    return (row, tokenMax, costMax) => {
      const { baseline, candidate } = row;
      const pair = [baseline, candidate];
      lost.textContent = row.lost + (row.lost === 1 ? ' pass lost' : ' passes lost');
      lost.className = row.lost ? 'loss' : '';
      gained.textContent = row.gained + ' gained';
      gained.className = row.gained ? 'gain' : '';
      const truncations = baseline.truncated + candidate.truncated;
      clipped.hidden = truncations === 0;
      clipped.textContent = truncations + ' truncated';
      passes(pair, 'accuracy', 1, pct(baseline.accuracy) + ' → ' + pct(candidate.accuracy),
        candidate.passes < baseline.passes);
      tokens(pair, 'tokens', tokenMax, change(1 - candidate.tokens / baseline.tokens),
        candidate.tokens > baseline.tokens);
      cost(pair, 'perSuccess', costMax, change(row.saved), row.saved === null || row.saved < 0);
      details(pair);
    };
  }

  options('language', languages);
  options('task', tasks);
  const controls = ['language', 'task', 'round'].map(get);
  const update = models.map(card);
  function render() {
    const [language, task, round] = controls.map(c => c.value);
    const selected = models.map(m => m.rows.find(r =>
      r.language === language && r.task === task && r.round === Number(round)));
    const valid = selected.every(r => r?.baseline && r.candidate);
    get('missing').hidden = valid;
    get('models').hidden = !valid;
    get('selection').textContent = '';
    if (!valid) return;
    const sides = selected.flatMap(r => [r.baseline, r.candidate]);
    const tokenMax = Math.max(...sides.map(s => s.tokens));
    const costMax = Math.max(...sides.map(s => s.perSuccess ?? 0));
    selected.forEach((row, i) => update[i](row, tokenMax, costMax));
    const attempts = selected[0].baseline.attempts;
    const losses = selected.filter(r => r.lost > 0).length;
    get('selection').textContent = attempts + ' attempts per prompt per model · ' +
      losses + ' of ' + selected.length + ' models lost at least one pass.';
  }
  for (const control of controls) control.addEventListener('change', render);
  get('reset').addEventListener('click', () => {
    for (const control of controls) control.selectedIndex = 0;
    render();
  });
  render();
  get('viewer').hidden = false;
})();
