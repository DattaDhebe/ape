(() => {
  const byId = id => document.getElementById(id);
  const project = byId('repair-project');
  const versions = byId('repair-versions');
  const names = { focused: 'Focused tests', both: 'Both suites', installed: 'Both with APE' };
  function element(tag, value) {
    const e = document.createElement(tag);
    if (value !== undefined) e.textContent = value;
    return e;
  }
  function compare(after, before) {
    const delta = Math.abs(1 - after / before) * 100;
    return after === before ? 'the same number of' : delta.toFixed(1) + '% ' + (after < before ? 'fewer' : 'more');
  }
  function render() {
    const rows = regressionRows.filter(r => {
      if (project.value && r.language !== project.value) return false;
      const edit = r.revision.length === 1;
      return { all: true, edits: edit, controls: !edit, passing: r.independent }[versions.value];
    });
    const total = fn => rows.reduce((acc, row) => acc + Number(fn(row)), 0);
    const missed = key => total(r => r[key] && !r.independent);
    const caught = missed('focused') - missed('installed');
    const good = total(r => r.independent);
    const retained = total(r => r.installed && r.independent);
    const finding = missed('focused') ? 'The extra suite caught ' + caught + ' of ' +
      missed('focused') + ' false passes.' : 'The focused tests had no false passes in this group.';
    byId('repair-findings').textContent = rows.length + ' revisions. ' + finding +
      ' APE accepted ' + retained + ' of ' + good + (good === 1 ? ' revision' : ' revisions') +
      ' that passed independent checks.';
    const costs = Object.fromEntries(Object.keys(names).map(k => [k, total(r => r.tokens[k])]));
    const max = Math.max(...Object.values(costs));
    const cards = [];
    for (const [k, name] of Object.entries(names)) {
      const card = element('article');
      card.append(element('h3', name));
      for (const [label, value, ceiling] of [['False passes', missed(k), rows.length],
        ['Output tokens', costs[k], max]]) {
        const line = element('div');
        line.className = 'bar';
        line.append(element('span', label), element('strong', value.toLocaleString('en-US')));
        const bar = element('progress');
        bar.max = ceiling;
        bar.value = value;
        bar.setAttribute('aria-label', name + ' · ' + label);
        bar.setAttribute('aria-valuetext', String(value));
        card.append(line, bar);
      }
      cards.push(card);
    }
    byId('repair-bars').replaceChildren(...cards);
    byId('repair-comparison').textContent = 'APE printed ' + compare(costs.installed, costs.both) +
      ' tokens compared with both suites run normally and ' + compare(costs.installed, costs.focused) +
      ' tokens compared with the focused tests alone.';
  }
  project.addEventListener('change', render);
  versions.addEventListener('change', render);
  render();
})();
