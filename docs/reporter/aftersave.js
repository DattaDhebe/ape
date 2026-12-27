'use strict';

(function () {
  const integer = n => n.toLocaleString('en-US');
  const price = n => n === null ? 'Unknown' : '$' + n.toLocaleString('en-US', { minimumFractionDigits: 6, maximumFractionDigits: 6 });
  function compare(row, key) {
    const { baseline, optimized } = row;
    const per = arm => arm.passes && arm[key] !== null ? arm[key] / arm.passes : null;
    const a = per(baseline), b = per(optimized);
    const savings = a && b !== null ? 1 - b / a : null;
    const change = savings === null ? 'Savings undefined' : Math.abs(savings) < 0.0005 ? 'Under 0.1% change' :
      (100 * Math.abs(savings)).toFixed(1) + (savings > 0 ? '% lower cost' : '% higher cost');
    const notes = [];
    if (row.interrupted) notes.push('Incomplete usage for this client.');
    if (row.unsafe) notes.push('An incorrect fix was confirmed in the full study.');
    if (row.lostFixes) notes.push('Working files lost in paired attempts · ' + row.lostFixes + '.');
    if (row.lost) notes.push('Some previously correct answers were lost.');
    if (!optimized.finishes) notes.push('No local reply in this selection.');
    const values = [baseline, optimized];
    const metrics = [
      ['Correct on the first try', x => x.passes, x => x.passes + '/' + x.attempts + ' · ' +
        (100 * x.passes / x.attempts).toFixed(1) + '%', baseline.attempts],
      ['Metered tokens', x => x.tokens, x => integer(x.tokens)],
      ['Estimated cost per success', per, x => !x.passes ? 'No passes' : price(per(x))],
    ].map(([label, value, format, scale]) => {
      const max = scale ?? Math.max(...values.map(value));
      return { label, max, tracks: values.map(v => ({ value: value(v), text: format(v) })) };
    });
    const detail = [
      ['Est. spend', x => price(x[key])], ['Model calls', x => x.calls], ['Fresh input', x => integer(x.input)],
      ['Cache reads', x => integer(x.cacheRead)], ['Cache writes', x => integer(x.cacheWrite)],
      ['Output', x => integer(x.output)], ['Working files', x => x.working],
      ['Successful saves', x => x.saves], ['Agent test runs', x => x.manual], ['Host test runs', x => x.automatic],
      ['Local replies', x => x.finishes], ['Incorrect local fixes', x => x.badFinishes],
      ['Call limit hit', x => x.limits], ['Failed exits', x => x.exits], ['Unpriced calls', x => x.unknown],
    ].map(([name, value]) => [name, ...values.map(value)]);
    return { change, savings, notes: notes.join(' '), metrics, detail };
  }
  if (typeof module !== 'undefined') module.exports = { compare };
  if (typeof document === 'undefined') return;
  const byId = id => document.getElementById(id);
  const group = byId('group'), repeat = byId('repeat'), priceKey = byId('price');
  const make = (tag, text, name) => {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (name) el.className = name;
    return el;
  };
  function panel(row) {
    const { change, savings, notes, metrics, detail } = compare(row, priceKey.value);
    const title = row.agent === 'codex' ? 'Codex' : 'Claude Code';
    const article = make('article');
    const heading = make('div', undefined, 'headline');
    const reason = !row.baseline.passes ? 'No correct deliveries before' :
      !row.optimized.passes ? 'No correct deliveries after' : 'Usage is incomplete';
    heading.append(make('strong', change, savings < 0 ? 'higher' : ''), savings === null ? reason : 'per correct task');
    article.append(make('h3', title), heading);
    for (const { label, max, tracks } of metrics) {
      const block = make('div', undefined, 'metric');
      block.append(make('h4', label));
      tracks.forEach(({ value, text }, i) => {
        const line = make('div', undefined, 'track');
        const bar = make('progress');
        bar.max = max || 1;
        bar.value = value ?? 0;
        bar.setAttribute('aria-hidden', 'true');
        if (value === null) bar.className = 'unavailable';
        line.append(i ? 'After' : 'Before', bar, make('b', text));
        block.append(line);
      });
      article.append(block);
    }
    const selected = row.repeat !== 0;
    const target = row.threshold ? (row.stretch ? '50%' : '30%') + ' threshold met' : '30% goal missed';
    article.append(make('p', 'Correct answers gained · ' + row.gained + '   /   lost · ' + row.lost, 'pairs'),
      make('p', target + (selected ? ' for this round. ' : ' across rounds. ') + notes));
    const details = make('details');
    details.append(make('summary', title + ' usage and checks'));
    const table = make('table');
    const body = make('tbody');
    table.append(body);
    for (const [i, cells] of [['Measure', 'Before', 'After'], ...detail].entries()) {
      const tr = make('tr');
      cells.forEach((cell, j) => {
        const el = make(i && j ? 'td' : 'th', cell);
        if (el.tagName === 'TH') el.scope = i ? 'row' : 'col';
        tr.append(el);
      });
      body.append(tr);
    }
    details.append(table);
    article.append(details);
    return article;
  }
  function draw() {
    const rows = globalThis.APE_AFTERSAVE.filter(row =>
      row.group === group.value && row.repeat === Number(repeat.value));
    const scope = rows.every(row => !row.optimized.automatic) ?
      'Neither client ran automatic tests here. Differences can arise between repeated sessions.' :
      'Only repairs that allow a short test result can finish locally. Each lost answer passed before and failed after.';
    byId('scope').textContent = scope;
    byId('comparison').replaceChildren(...rows.map(panel));
  }
  for (const choice of [group, repeat, priceKey]) choice.addEventListener('change', draw);
  draw();
})();
