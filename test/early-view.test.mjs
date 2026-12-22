import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../docs/reporter/' + file, import.meta.url), 'utf8');
const html = read('index.html');
const script = read('tasks.js');
const suite = () => runInNewContext(read('tasks-data.js') + '\nsuiteReport');

function page(earlyReport, search = '?study=early', suiteReport = suite()) {
  const elements = {};
  for (const [, tag, name, attributes] of html.matchAll(/<(\w+)[^>]* id="task-([^"]+)"([^>]*)>/g)) {
    const el = elements[name] = { hidden: attributes.includes('hidden') };
    const content = html.split('id="task-' + name + '"')[1].split('</' + tag + '>')[0];
    if (tag === 'input' || tag === 'select') {
      el.addEventListener = (event, listener) => { el[event] = listener; };
      el.setAttribute = (key, value) => { el[key] = value; };
      el.removeAttribute = key => { delete el[key]; };
    }
    if (tag === 'input') el.value = attributes.match(/value="([^"]*)"/)?.[1];
    if (tag === 'select') el.value = content.match(/<option value="([^"]+)"/)[1];
    if (tag === 'table') {
      el.headers = Array.from(content.matchAll(/<th scope="col">([^<]+)</g), m => ({ textContent: m[1] }));
      el.tHead = { rows: [{ cells: el.headers }] };
      el.rows = [];
      el.tBodies = [{
        replaceChildren() { el.rows.length = 0; },
        insertRow() {
          const row = [];
          el.rows.push(row);
          return {
            setAttribute() {},
            append(cell) { row.push(cell); },
            insertCell() { const cell = {}; row.push(cell); return cell; },
          };
        },
      }];
      el.values = () => el.rows.map(row => row.map(c => c.textContent));
    }
  }
  const document = { getElementById: id => elements[id.slice(5)], createElement: () => ({}) };
  runInNewContext(script, { document, suiteReport, earlyReport, URLSearchParams, location: { search } });
  return elements;
}

// Exercise both an abstaining setup and an activated setup independently of
// the real study outcomes. The existing public scorecards supply usage fields.
function synthetic() {
  const data = suite();
  for (const band of Object.values(data.results)) for (const agent of Object.values(band)) {
    for (const [name, group] of Object.entries(agent)) for (const row of [group, ...group.byRepeat]) {
      const n = row === group ? 2 : 1;
      const early = name === 'code' ? 0 : 2 * n;
      const { baseline: a, optimized: b } = row;
      Object.assign(a, { early: 0, earlyRuns: 0, earlyOnly: 0, repeated: 0, manual: a.checks });
      Object.assign(b, { early, earlyRuns: early, earlyOnly: early / 2, repeated: early / 2, manual: b.checks, checks: b.checks + early });
      if (!early) Object.assign(row, { inconclusive: true, meetsTarget: false });
    }
  }
  return data;
}

test('study links, method and labels agree, even when one file is missing', () => {
  assert.ok(html.indexOf('src="early-data.js"') > 0 && html.indexOf('src="early-data.js"') < html.indexOf('src="tasks.js?v=paired"'));
  assert.match(html, /id="task-early-link" href="\?study=early#tasks"/);
  assert.match(html, /id="task-suite-link" href="\?study=suite#tasks"/);
  const missing = page();
  assert.ok(!missing.picker.hidden && !missing.fallback.hidden && missing.results.hidden && missing.filters.hidden);
  assert.ok(!missing['suite-link'].hidden && missing['early-link'].hidden);
  assert.ok(!missing['early-intro'].hidden && !missing['early-plan'].hidden && missing['suite-intro'].hidden);
  for (const search of ['', '?study=suite', '?study=unknown']) {
    const original = page(synthetic(), search);
    assert.ok(!original['early-link'].hidden && original['suite-link'].hidden);
    assert.ok(original['early-method'].hidden && !original['suite-plan'].hidden && original['early-intro'].hidden);
    assert.equal(original.reports.headers[2].textContent, 'Compact');
    assert.equal(original.reports.rows.length, 6);
  }
  const invalid = synthetic();
  delete invalid.results.cold.codex.code.byRepeat[1].optimized.manual;
  const partial = page(invalid);
  assert.ok(partial.results.hidden && !partial.fallback.hidden);
  partial.workload.value = 'writing';
  partial.workload.change();
  assert.ok(!partial.results.hidden && partial.fallback.hidden);
});

test('early totals, repeat checks and fallback sessions across 48 filter combinations', () => {
  const data = synthetic();
  const ui = page(data, '?study=early', null);
  for (const key of ['summary', 'reports', 'subsets', 'usage', 'rounds']) {
    assert.deepEqual(ui[key].headers.slice(1, 3).map(c => c.textContent), ['On demand', 'Early']);
  }
  for (const [price, band] of Object.entries(data.results)) for (const [agent, tasks] of Object.entries(band)) {
    for (const [workload, group] of Object.entries(tasks)) for (const row of [group, ...group.byRepeat]) {
      const repeat = row === group ? 'all' : String(row.repeat);
      for (const [name, value] of Object.entries({ price, agent, workload, repeat })) ui[name].value = value;
      ui.repeat.change();
      assert.ok(!ui.results.hidden && ui.fallback.hidden);
      const { baseline: a, optimized: b } = row;
      const n = repeat === 'all' ? 6 : 3;
      assert.deepEqual(ui.reports.values().slice(2, 8), [
        ['Early runs / eligible tasks', '0/' + n, b.earlyRuns + '/' + n],
        ['Early results received', '0', String(b.early)],
        ['One-call finishes with early results', '0', String(b.earlyOnly)],
        ['Rechecks after early results', '0', String(b.repeated)],
        ['Agent test calls', String(a.manual), String(b.manual)],
        ['Total recorded test runs', String(a.checks), String(b.checks)],
      ]);
      assert.equal(ui.verdict.textContent.includes('No session received early results'), !b.early);
      assert.equal(ui.summary.values()[5][2], String(b.calls));
    }
  }
});

test('an early run without verified delivery still counts as work', () => {
  const data = synthetic();
  const group = data.results.observed.codex.extraction;
  for (const row of [group, ...group.byRepeat]) {
    Object.assign(row.optimized, { early: 0, earlyOnly: 0, repeated: 0, unknownCalls: 1, costPerSuccess: null });
    Object.assign(row, { savings: null, inconclusive: true, meetsTarget: false });
  }
  const ui = page(data);
  ui.workload.value = 'extraction';
  ui.workload.change();
  assert.ok(!ui.results.hidden);
  assert.equal(ui.change.textContent, 'Undefined');
  assert.match(ui.verdict.textContent, /inconclusive.*No session received early results/);
  assert.equal(ui.reports.values()[2][2], '4/6');
  assert.equal(ui.reports.values()[3][2], '0');
  ui.price.value = 'custom';
  ui.price.change();
  assert.ok(!ui.results.hidden);
  assert.equal(ui.change.textContent, 'Undefined');
  assert.equal(ui.summary.values()[0][2], 'Undefined');
  assert.match(ui.verdict.textContent, /study prices.*inconclusive.*No session received early results/i);
  assert.deepEqual(ui.rounds.values().map(r => r[3]), ['Undefined', 'Undefined']);
});

test('custom rates keep the early study pass counts and reprice both setups for every selection', () => {
  const data = synthetic();
  const ui = page(data, '?study=early', null);
  ui.price.value = 'custom';
  ui.price.change();
  assert.ok(!ui.rates.hidden && !ui.results.hidden);
  for (const [field, value] of Object.entries({ input: '3', cacheRead: '0.28', cacheWrite: '5.6', output: '10' })) {
    ui['rate-' + field].value = value;
    ui['rate-' + field].input();
  }
  for (const [agent, tasks] of Object.entries(data.results.observed)) {
    for (const [workload, group] of Object.entries(tasks)) for (const row of [group, ...group.byRepeat]) {
      ui.agent.value = agent;
      ui.workload.value = workload;
      ui.repeat.value = row === group ? 'all' : String(row.repeat);
      ui.repeat.change();
      assert.ok(!ui.results.hidden && ui['rate-warning'].hidden);
      assert.match(ui.verdict.textContent, /study prices/i);
      const summary = ui.summary.values();
      for (const [i, side] of [row.baseline, row.optimized].entries()) {
        // Calculate in cents per million to check the dollar conversion independently.
        const cents = side.input * 300 + side.cacheRead * 28 + side.cacheWrite * 560 + side.output * 1000;
        const spend = cents / 100000000 + side.extraCost;
        assert.equal(summary[4][i + 1], '$' + spend.toFixed(6));
        assert.equal(summary[0][i + 1], side.first ? '$' + (spend / side.first).toFixed(6) : 'Undefined');
        assert.equal(summary[1][i + 1], side.first + '/' + side.attempts);
        assert.equal(ui.reports.values()[3][i + 1], String(side.early));
      }
    }
  }
});
