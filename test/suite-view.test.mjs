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
    if (tag === 'input' || tag === 'select') {
      el.addEventListener = (event, listener) => { el[event] = listener; };
      el.setAttribute = (key, value) => { el[key] = value; };
      el.removeAttribute = key => { delete el[key]; };
    }
    if (tag === 'input') el.value = attributes.match(/value="([^"]*)"/)?.[1];
    if (tag === 'select') {
      el.options = Array.from(html.split('id="task-' + name + '"')[1].split('</select>')[0]
        .matchAll(/<option value="([^"]+)"/g), m => m[1]);
      el.value = el.options[0];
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
            success: attempts, extraCost: 0, setup: 0,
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
  assert.ok(html.indexOf('src="tasks-data.js"') > 0 && html.indexOf('src="tasks-data.js"') < html.indexOf('src="tasks.js?v=paired"'));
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
  assert.deepEqual(ui.price.options, ['observed', 'cold', 'custom']);
  assert.deepEqual(ui.repeat.options, ['all', '1', '2']);
  const select = (name, value) => { ui[name].value = value; ui[name].change(); };
  for (const agent of ui.agent.options) for (const price of ['observed', 'cold']) {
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
  Object.assign(row.baseline, { first: 0, success: 0, costPerSuccess: null });
  Object.assign(row.optimized, { unknownCalls: 1, costPerSuccess: null, requested: 0 });
  const view = page(data);
  assert.equal(view.change.textContent, 'Undefined');
  assert.match(view.verdict.textContent, /inconclusive.*could not be priced.*no correct.*no requested/);
  assert.deepEqual(view.summary.values()[0].slice(1), ['Undefined', 'Undefined']);
  assert.equal(view.usage.values()[4][2], '1');
  choosePrice(view, 'custom');
  assert.ok(!view.results.hidden);
  assert.equal(view.change.textContent, 'Undefined');
  assert.deepEqual(view.summary.values()[0].slice(1), ['Undefined', 'Undefined']);
  assert.match(view.verdict.textContent, /could not be priced.*no correct/);
  assert.match(view.verdict.textContent, /study prices/i);
});

const rateFields = ['input', 'cacheRead', 'cacheWrite', 'output'];
function choosePrice(ui, price) {
  ui.price.value = price;
  ui.price.change();
}

function enter(ui, key, value) {
  const field = ui['rate-' + key];
  field.value = value;
  field.input();
}

test('custom rates price every token class, fixed charges and failed attempts without changing the study decision', () => {
  const data = synthetic();
  for (const band of Object.values(data.results)) {
    const group = band.codex.code;
    for (const row of [group, ...group.byRepeat]) {
      const n = row === group ? 2 : 1;
      Object.assign(row.baseline, { first: 4 * n, success: 4 * n, cacheWrite: 101 * n, extraCost: 0.001 * n });
      Object.assign(row.optimized, { first: 5 * n, success: 5 * n, cacheWrite: 505 * n, extraCost: 0.002 * n });
    }
  }
  const original = structuredClone(data);
  const ui = page(data);
  const summary = ui.summary.values();
  assert.ok(ui.rates.hidden);
  choosePrice(ui, 'custom');
  assert.deepEqual(rateFields.map(key => ui['rate-' + key].value), ['1', '0.10', '1.25', '4']);
  assert.ok(!ui.rates.hidden && ui['rate-warning'].hidden && !ui.results.hidden);
  const prices = [2.5, 0.75, 7.125, 13];
  rateFields.forEach((key, i) => enter(ui, key, String(prices[i])));
  const cost = (writes, fee) => (2345 * 2.5 + 321 * 0.75 + writes * 7.125 + 60 * 13) / 1e6 + fee;
  const full = cost(101, 0.001), compact = cost(505, 0.002);
  const money = n => '$' + n.toFixed(6);
  const rise = ((compact / 5 / (full / 4) - 1) * 100).toFixed(1) + '%';
  assert.equal(ui.change.textContent, rise + ' higher');
  assert.match(ui.verdict.textContent, /study prices/i);
  assert.match(ui.verdict.textContent, /met the target/);
  assert.deepEqual(ui.summary.values()[0].slice(1), [money(full / 4), money(compact / 5)]);
  assert.deepEqual(ui.summary.values()[1].slice(1), ['8/12', '10/12']);
  assert.deepEqual(ui.summary.values()[4].slice(1), [money(2 * full), money(2 * compact)]);
  assert.deepEqual(ui.rounds.values().map(r => r[3]), ['−' + rise, '−' + rise]);
  ui.repeat.value = '1';
  ui.repeat.change();
  assert.deepEqual(ui.summary.values()[4].slice(1), [money(full), money(compact)]);
  ui.repeat.value = 'all';
  ui.repeat.change();
  choosePrice(ui, 'cold');
  assert.ok(ui.rates.hidden);
  assert.equal(ui.summary.values()[0][1], '$0.020000');
  choosePrice(ui, 'observed');
  assert.deepEqual(ui.summary.values(), summary);
  assert.deepEqual(data, original);
});

test('invalid rates suppress results until fixed or a study price is selected', () => {
  const ui = page(synthetic());
  choosePrice(ui, 'custom');
  for (const value of ['', ' ', '-1', '+1', '1,000', '1e2', 'NaN', 'Infinity', '1.0000001', '1000000.000001']) {
    enter(ui, 'cacheWrite', value);
    assert.ok(ui.results.hidden && !ui['rate-warning'].hidden, 'Rejected ' + value);
    enter(ui, 'cacheWrite', '1000000');
    assert.ok(!ui.results.hidden && ui['rate-warning'].hidden);
  }
  enter(ui, 'output', '1.2.3');
  assert.ok(ui.results.hidden && !ui['rate-warning'].hidden);
  choosePrice(ui, 'observed');
  assert.ok(ui.rates.hidden && !ui.results.hidden && ui['rate-warning'].hidden);
  assert.equal(ui.change.textContent, '50.0% lower');
});

test('free and sub-millionth costs display distinctly and a zero baseline has no savings ratio', () => {
  const ui = page(synthetic());
  choosePrice(ui, 'custom');
  for (const key of rateFields) enter(ui, key, '0');
  assert.ok(!ui.results.hidden && ui['rate-warning'].hidden);
  assert.deepEqual(ui.summary.values()[0].slice(1), ['$0.000000', '$0.000000']);
  assert.equal(ui.change.textContent, 'Undefined');
  assert.deepEqual(ui.rounds.values().map(r => r[3]), ['Undefined', 'Undefined']);
  enter(ui, 'input', '0.000001');
  assert.deepEqual(ui.summary.values()[0].slice(1), ['<$0.000001', '<$0.000001']);
  assert.equal(ui.change.textContent, 'Unchanged');
});

test('free tokens retain fixed fees and partial fee data suppresses custom prices', () => {
  const data = synthetic();
  const group = data.results.observed.codex.code;
  group.baseline.extraCost = 0.012;
  for (const row of group.byRepeat) row.baseline.extraCost = 0.006;
  const ui = page(data);
  choosePrice(ui, 'custom');
  for (const key of rateFields) enter(ui, key, '0');
  assert.deepEqual(ui.summary.values()[0].slice(1), ['$0.001000', '$0.000000']);
  assert.equal(ui.change.textContent, '100.0% lower');
  delete group.byRepeat[1].baseline.extraCost;
  const incomplete = page(data);
  choosePrice(incomplete, 'custom');
  assert.ok(incomplete.results.hidden && !incomplete.fallback.hidden);
  choosePrice(incomplete, 'observed');
  assert.ok(!incomplete.results.hidden && incomplete.fallback.hidden);
});
