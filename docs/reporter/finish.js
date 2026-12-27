'use strict';

// A fixed example, with no project access or permission to run tests.
function finishExample({ counts, done, before, after, current }) {
  if (!counts) return { reason: 'The user needs an explanation. Counts alone would miss part of the request.' };
  if (!done) return { reason: 'Another part of the task is still open.' };
  if (!before) return { reason: 'The host lacks evidence of a failing test before the edit.' };
  if (!after) return { reason: 'The final suite did not pass. The agent can inspect the failure.' };
  if (!current) return { reason: 'The file changed after the check. The result no longer covers the saved version.' };
  const line = (stage, passed) => 'Project tests (' + stage + ' save) ' + (passed === 2 ? 'PASS' : 'FAIL') +
    '. 2 total, ' + passed + ' passed, ' + (2 - passed) + ' failed, 0 skipped, 0 cancelled, 0 todo.';
  return { reason: 'The verified counts answer the complete request. The host can return these two lines.',
    text: 'Host · ' + line('before', 1) + '\nManual · ' + line('after', 2) };
}

function finishPrice(arm, rate, fee) {
  const valid = n => Number.isFinite(n) && n >= 0;
  const unknown = { spend: null, each: null };
  if (!['cost', 'full'].includes(rate) || arm.unknown !== 0 ||
      ![arm[rate], fee, arm.automatic, arm.manual, arm.passes].every(valid)) return unknown;
  const spend = arm[rate] + fee * (arm.automatic + arm.manual);
  return valid(spend) ? { spend, each: arm.passes ? spend / arm.passes : null } : unknown;
}

function finishPage(doc, rows) {
  const get = id => doc.getElementById(id);
  function node(tag, text, cls) {
    const el = doc.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }
  const choices = ['counts', 'done', 'before', 'after', 'current'];
  function example() {
    const { reason, text } = finishExample(Object.fromEntries(choices.map(id => [id, get(id).checked])));
    const verdict = get('verdict');
    verdict.textContent = text ? 'Skip the next model call' : 'Keep the next model call';
    verdict.className = text ? 'success' : 'warning';
    get('reason').textContent = reason;
    get('observed').hidden = !text;
    get('observed').textContent = text || '';
  }
  for (const id of choices) get(id).addEventListener('change', example);
  get('reset').addEventListener('click', () => {
    for (const id of choices) get(id).checked = true;
    example();
  });
  example();
  get('demo-fallback').hidden = true;
  get('demo').hidden = get('reset').hidden = false;
  if (!Array.isArray(rows) || rows.length !== 90) return;

  const usd = n => n === null ? 'Unknown' : '$' + n.toFixed(5);
  const num = n => n.toLocaleString('en-US');
  const total = a => a.input + a.cacheRead + a.cacheWrite + a.output;
  function panel(client, selected, repair, rate, fee) {
    const find = (from, to) => selected.find(t => t.from === from && t.to === to);
    const combined = find('baseline', 'optimized');
    const checks = find('baseline', 'receipts');
    const direct = find('receipts', 'optimized');
    if (!combined || !checks || !direct) return node('p', 'Missing results for ' + client);
    const arms = [combined.baseline, checks.optimized, combined.optimized];
    const prices = arms.map(t => finishPrice(t, rate, fee));
    const card = node('article'), table = node('table'), head = node('thead'), header = node('tr');
    for (const label of ['Measure', 'Alone', 'Receipts', 'Local']) {
      const cell = node('th', label);
      cell.scope = 'col';
      header.append(cell);
    }
    head.append(header);
    const body = node('tbody');
    table.append(node('caption', client), head, body);
    let section = body;
    function metric(label, fmt, cls) {
      const tr = node('tr', undefined, cls), th = node('th', label);
      th.scope = 'row';
      tr.append(th, ...arms.map((a, i) => node('td', fmt(a, prices[i]))));
      section.append(tr);
    }
    const count = (label, key) => metric(label, a => num(a[key]));
    metric('First passes', a => a.passes + '/' + a.attempts);
    metric('Accuracy', a => (100 * a.passes / a.attempts).toFixed(1) + '%', 'key');
    if (repair) count('Working fixes', 'working');
    const measured = (a, value) => (a.unknown ? '≥' : '') + num(value);
    metric('Model calls', a => measured(a, a.calls));
    if (arms.some(a => a.unknown)) count('Missing charges', 'unknown');
    metric('Tokens', a => measured(a, total(a)), 'key');
    metric('Est. spend', (_, p) => usd(p.spend));
    metric('Per success', (a, p) => a.passes ? usd(p.each) : 'No passes', 'key');
    card.append(table);
    function compare(title, row) {
      const before = finishPrice(row.baseline, rate, fee).each;
      const after = finishPrice(row.optimized, rate, fee).each;
      const delta = before && after !== null ? 100 * (after / before - 1) : null;
      const change = delta === null ? 'Per success undefined' :
        Math.abs(delta) < 0.05 ? 'Per success unchanged' :
          Math.abs(delta).toFixed(1) + '% ' + (delta < 0 ? 'less' : 'more') + ' per success';
      const note = node('div', undefined, 'change');
      note.append(node('b', title), node('span', change), node('p', 'Passes gained ' + row.gained +
        ' · lost ' + row.lost + (repair ? ' · working fixes lost ' + row.lostFixes : '')));
      card.append(note);
    }
    compare('Alone → Local', combined);
    compare('Alone → Receipts', checks);
    compare('Receipts → Local', direct);
    const more = node('details');
    const breakdown = node('table'), extra = node('tbody');
    breakdown.append(node('caption', client + ' usage'), head.cloneNode(true), extra);
    section = extra;
    count('Fresh input', 'input');
    count('Cache reads', 'cacheRead');
    count('Cache writes', 'cacheWrite');
    count('Output', 'output');
    const suites = repair || arms.some(a => a.manual > 0);
    if (suites) count('Manual tests', 'manual');
    if (repair) {
      count('Auto tests', 'automatic');
      count('Local replies', 'finishes');
      count('Both seen', 'observed');
      if (combined.group === 'code') {
        metric('Per working fix', (a, p) => !a.working ? 'No fixes' :
          usd(p.spend === null ? null : p.spend / a.working));
      }
    }
    more.append(node('summary', suites ? 'Token and test details' : 'Token details'), breakdown);
    if (repair) more.append(node('p', '“Both seen” counts successful repairs where the model saw both results. ' +
      'A result sent directly to the user can satisfy the request without another model call.'));
    card.append(more);
    return card;
  }
  function render() {
    const group = get('group').value, round = Number(get('repeat').value);
    const rate = get('pricing').value, input = get('fee');
    const fee = input.value.trim() === '' ? NaN : Number(input.value);
    const tables = get('tables');
    if (!Number.isFinite(fee) || fee < 0 || fee > 1000000) {
      get('scope').textContent = 'Enter a test price between $0 and $1,000,000.';
      tables.replaceChildren();
      return;
    }
    const selected = rows.filter(t => t.group === group && t.repeat === round);
    const repair = group === 'all' || group === 'code';
    const local = selected.filter(r => r.from === 'baseline' && r.to === 'optimized')
      .reduce((sum, r) => sum + r.optimized.finishes, 0);
    const message = !repair ? 'This workload received neither change.' : local === 0 ?
      'No local replies in this selection.' :
      'The host returned counts directly ' + local + (local === 1 ? ' time.' : ' times.');
    get('scope').textContent = message + ' Compare Receipts with Local to see the effect of allowing direct replies. ' +
      'Earlier calls and cache hits can also differ. Prices are estimates.';
    tables.replaceChildren(...[['codex', 'Codex'], ['claude', 'Claude Code']].map(([id, name]) =>
      panel(name, selected.filter(t => t.agent === id), repair, rate, fee)));
  }
  for (const id of ['group', 'pricing', 'repeat']) get(id).addEventListener('change', render);
  get('fee').addEventListener('input', render);
  render();
  get('fallback').hidden = true;
  get('study').hidden = false;
}

if (typeof module === 'object') module.exports = { finishExample, finishPrice, finishPage };
if (typeof document === 'object') finishPage(document, globalThis.APE_FINISH);
