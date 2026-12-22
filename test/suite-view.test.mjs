import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../docs/reporter/' + file, import.meta.url), 'utf8');
const html = read('index.html');
const script = read('tasks.js');
const workloads = ['code', 'extraction', 'classification', 'writing'];

// Exercise the browser code without relying on a browser or a model in CI.
function page(suiteReport) {
  const elements = {};
  for (const [, tag, name, attributes] of html.matchAll(/<(\w+)[^>]* id="task-([^"]+)"([^>]*)>/g)) {
    assert.ok(!elements[name], 'Duplicate ID for ' + name);
    const el = elements[name] = { hidden: attributes.includes('hidden'), textContent: '' };
    if (tag === 'select') {
      el.options = Array.from(html.split('id="task-' + name + '"')[1].split('</select>')[0]
        .matchAll(/<option value="([^"]+)"/g), m => m[1]);
      el.value = el.options[0];
      el.addEventListener = (event, listener) => { el[event] = listener; };
    }
    if (tag === 'table') {
      el.rows = [];
      el.tBodies = [{
        replaceChildren() { el.rows.length = 0; },
        insertRow() {
          const row = [];
          el.rows.push(row);
          return {
            setAttribute(key, value) { row[key] = value; },
            append(cell) { assert.equal(cell.scope, 'row'); row.push(cell); },
            insertCell() { const cell = {}; row.push(cell); return cell; },
          };
        },
      }];
      el.values = () => el.rows.map(row => row.map(c => c.textContent));
    }
  }
  const document = { getElementById: id => elements[id.slice(5)], createElement: () => ({}) };
  runInNewContext(script, { document, suiteReport });
  return elements;
}

function synthetic() {
  const results = {};
  for (const price of ['observed', 'cold']) {
    results[price] = {};
    for (const agent of ['codex', 'claude']) {
      const data = results[price][agent] = {};
      for (const key of workloads) {
        const code = key === 'code';
        const splits = code ? ['beforeAndAfter', 'afterOnly', 'named', 'unnamed'] :
          ['selfContained', 'focus', 'green', 'mixed'];
        function compare(repeat) {
          const n = repeat ? 1 : 2;
          const attempts = n * (code ? 6 : 4);
          const requested = attempts - (code ? 0 : n);
          const tests = requested + (code ? 3 * n : 0);
          const cost = (price === 'observed' ? 0.01 : 0.02) * (agent === 'codex' ? 1 : 2);
          const setup = scale => ({
            attempts, first: attempts, requested, checks: tests, sessions: requested, delivered: tests,
            failed: code ? 3 * n : n, reportBytes: tests * scale * 1000, input: 2345 * n, cacheRead: 321 * n,
            cacheWrite: 0, output: 60 * n, executable: code ? attempts : 0, before: code ? n * 3 : 0,
            after: code ? attempts : 0, statuses: { limit: 0, exit: 0 }, calls: attempts + tests,
            costPerSuccess: cost * scale, variableCost: cost * scale * attempts, unknownCalls: 0,
            split: Object.fromEntries(splits.map(k => [k, { first: n * (code ? 3 : 1), attempts: n * (code ? 3 : 1) }])),
          });
          return { repeat, baseline: setup(1), optimized: setup(0.5), savings: 0.5,
            meetsTarget: true, inconclusive: false, reasons: [] };
        }
        data[key] = { ...compare(), byRepeat: [compare(1), compare(2)] };
      }
    }
  }
  return { results };
}

test('the reporter page handles missing data without displaying partial results', () => {
  assert.ok(html.includes('id="tasks"'));
  assert.ok(html.indexOf('src="tasks-data.js"') > 0 && html.indexOf('src="tasks-data.js"') < html.indexOf('src="tasks.js"'));
  assert.match(html, /283d7dc100488385003b0a3a009454b116340efd\/eval\/agent\/suite\/plan.json/);
  const empty = page();
  assert.ok(empty.filters.hidden && empty.results.hidden && !empty.fallback.hidden);
  const data = synthetic();
  delete data.results.cold.codex.code.byRepeat[1].baseline.split;
  const view = page(data);
  assert.ok(view.results.hidden && !view.fallback.hidden);
  view.agent.value = 'claude';
  view.agent.change();
  assert.ok(!view.results.hidden && view.fallback.hidden);
});

test('all 48 selections replace the task, verification, usage and repeat tables', () => {
  const data = synthetic();
  const ui = page(data);
  assert.deepEqual(ui.workload.options, workloads);
  assert.deepEqual(ui.agent.options, ['codex', 'claude']);
  assert.deepEqual(ui.price.options, ['observed', 'cold']);
  assert.deepEqual(ui.repeat.options, ['all', '1', '2']);
  const select = (name, value) => { ui[name].value = value; ui[name].change(); };
  for (const agent of ui.agent.options) for (const price of ui.price.options) {
    select('agent', agent);
    select('price', price);
    for (const task of workloads) for (const repeat of ui.repeat.options) {
      select('workload', task);
      select('repeat', repeat);
      const group = data.results[price][agent][task];
      const r = repeat === 'all' ? group : group.byRepeat[Number(repeat) - 1];
      const { baseline: a, optimized: b } = r;
      assert.equal(ui.results.hidden, false);
      assert.equal(ui.change.textContent, '50.0% lower');
      assert.match(ui.verdict.textContent, /met the target/);
      assert.deepEqual(ui.summary.values()[0], ['Estimated cost per pass',
        '$' + a.costPerSuccess.toFixed(6), '$' + b.costPerSuccess.toFixed(6)]);
      assert.equal(ui.summary.values()[1][1], a.first + '/' + a.attempts);
      assert.equal(ui.summary.values()[5][2], String(b.calls));
      assert.equal(ui.usage.values()[0][1], a.input.toLocaleString('en-US'));
      assert.equal(ui.reports.values()[0][2], b.requested + '/' + b.requested);
      assert.equal(ui.reports.values()[5][2], b.reportBytes.toLocaleString('en-US'));
      assert.equal(ui.subsets.rows.length, task === 'code' ? 7 : 4);
      assert.equal(ui.rounds.rows.length, 2);
      assert.equal(ui.rounds.rows.filter(row => row['aria-current']).length, Number(repeat !== 'all'));
    }
  }
});

test('uncertain costs, regressions and inconsistent prices remain visible', () => {
  const data = synthetic();
  const row = data.results.observed.codex.code;
  data.results.cold.codex.code.meetsTarget = false;
  assert.match(page(data).verdict.textContent, /missed the target/);
  Object.assign(row, { meetsTarget: false, savings: -0.13 });
  row.optimized.first--;
  row.optimized.executable--;
  row.optimized.split.named.first--;
  const lost = page(data);
  assert.equal(lost.change.textContent, '13.0% higher');
  assert.match(lost.verdict.textContent, /First passes fell.*Fewer repairs.*subgroup/);
  assert.equal(lost.subsets.rows[2][2].className, 'declined');
  Object.assign(row, { savings: null, inconclusive: true });
  Object.assign(row.baseline, { first: 0, costPerSuccess: null });
  Object.assign(row.optimized, { unknownCalls: 1, costPerSuccess: null, requested: 0 });
  const view = page(data);
  assert.equal(view.change.textContent, 'Undefined');
  assert.match(view.verdict.textContent, /inconclusive.*could not be priced.*no correct.*no requested/);
  assert.deepEqual(view.summary.values()[0].slice(1), ['Undefined', 'Undefined']);
  assert.equal(view.usage.values()[4][2], '1');
});
