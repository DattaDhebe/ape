import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../docs/reporter/' + file, import.meta.url), 'utf8');
const html = read('index.html');
const script = read('tasks.js');

// Run the actual view against the IDs, headings and defaults in the page.
function page(contractReport, other, contractParts) {
  const elements = {};
  for (const [, tag, id, attrs] of html.matchAll(/<(\w+)[^>]* id="task-([^"]+)"([^>]*)>/g)) {
    const content = html.split('id="task-' + id + '"')[1].split('</' + tag + '>')[0];
    const el = elements[id] = {
      hidden: attrs.includes('hidden'),
      addEventListener(event, action) { this[event] = action; },
    };
    if (tag === 'input') el.value = attrs.match(/value="([^"]+)"/)[1];
    if (tag === 'select') el.value = content.match(/<option value="([^"]+)"/)[1];
    if (tag !== 'table') continue;
    const cells = Array.from(content.matchAll(/<th scope="col">([^<]+)</g), m => ({ textContent: m[1] }));
    el.tHead = { rows: [{ cells }] };
    const rows = [];
    el.tBodies = [{
      replaceChildren() { rows.length = 0; },
      insertRow() {
        const row = [];
        rows.push(row);
        return {
          setAttribute() {},
          append(cell) { row.push(cell); },
          insertCell() { const cell = {}; row.push(cell); return cell; },
        };
      },
    }];
    el.values = () => Object.fromEntries(rows.map(([key, ...values]) =>
      [key.textContent, values.map(c => c.textContent)]));
  }
  const document = { getElementById: id => elements[id.slice(5)], createElement: () => ({}) };
  runInNewContext(read('../compare/coverage.js') + '\n' + script, { document, contractReport, contractParts,
    suiteReport: other, earlyReport: other,
    URLSearchParams, location: { search: '?study=contract' } });
  return elements;
}

// A correct label can still lack requested evidence. Exercise both pricing
// bands without relying on model output or archived private data.
function synthetic() {
  const results = {};
  for (const price of ['observed', 'cold']) {
    const band = results[price] = {};
    for (const agent of ['codex', 'claude']) {
      const groups = band[agent] = {};
      for (const [workload, selected] of Object.entries({ code: 3, extraction: 2, classification: 2, writing: 0 })) {
        function compare(repeat) {
          const n = repeat ? 1 : 2;
          const code = workload === 'code';
          function arm(candidate) {
            const activated = candidate ? selected * n : 0;
            const first = 3 * n;
            const part = (passes, attempts) => ({ first: passes * n, attempts: attempts * n });
            const split = code ? { named: part(1, 3), unnamed: part(2, 3), beforeAndAfter: part(1, 3), afterOnly: part(2, 3) }
              : { selfContained: part(1, 3), fromFile: part(1, 2), testReport: part(1, 1) };
            const input = (agent === 'codex' ? 5000 : 4000) * n * (activated ? 1 : 2);
            const cacheRead = 600 * n, output = 50 * n;
            const variableCost = (input + cacheRead * (price === 'cold' ? 1 : 0.1) + output * 4) / 1e6;
            return {
              activated, wrong: 0, first, attempts: 6 * n, only: n, split, sources: code ? 0 : n,
              requested: (code ? 4 : 1) * n, sessions: (code ? 4 : 2) * n, checks: 7 * n, delivered: 6 * n,
              failed: 3 * n, reportBytes: 2048 * n, executable: code ? first : 0, before: code ? n : 0, after: code ? first : 0,
              statuses: { exit: 0, limit: 0 }, unknownCalls: 0, calls: 18 * n, initialInput: input / 2,
              input, output, cacheRead, cacheWrite: 0, extraCost: 0, setup: 0, variableCost, costPerSuccess: variableCost / first,
              labels: workload === 'classification' ? { right: 4 * n, wrong: n, other: n } : { right: 0, wrong: 0, other: 0 },
            };
          }
          const baseline = arm(false), optimized = arm(true);
          return { repeat, baseline, optimized, savings: 1 - optimized.costPerSuccess / baseline.costPerSuccess,
            inconclusive: false, meetsTarget: !!selected, reasons: [] };
        }
        groups[workload] = { ...compare(), byRepeat: [compare(1), compare(2)] };
      }
    }
  }
  return { results, falseSelections: 1, qualifies: { codex: false, claude: false } };
}

test('task hints has an independent data source and clear control failure', () => {
  assert.match(html, /src="contract-data\.js" defer>[\s\S]*src="tasks\.js/);
  assert.match(html, /id="task-contract-link" href="\?study=contract#tasks"/);
  assert.match(html, /f79c8139f667c2daad07c4304509d868a33785ac\/eval\/agent\/contract\/plan\.json/);
  const missing = page(undefined, synthetic());
  assert.ok(!missing.picker.hidden && !missing.fallback.hidden && missing.filters.hidden && missing.results.hidden);
  const ui = page(synthetic());
  for (const part of ['name', 'intro', 'method', 'plan']) assert.ok(!ui['contract-' + part].hidden);
  assert.ok(ui['contract-link'].hidden && ui['status-name'].hidden && ui['suite-name'].hidden);
  assert.deepEqual(ui.summary.tHead.rows[0].cells.map(c => c.textContent), ['Measure', 'Standard', 'Selector']);
  assert.match(ui.verdict.textContent, /this workload met the target/);
  assert.match(ui.verdict.textContent, /control check failed.*Automatic hints stay off/);
});

test('every combination reconciles paired outcomes, requested evidence, hint counts and repriced costs', () => {
  const data = synthetic(), ui = page(data);
  const rates = { input: 2, output: 5, cacheRead: 0.4, cacheWrite: 3, calls: 0.002, checks: 0.001 };
  for (const [k, n] of Object.entries(rates)) ui['rate-' + k].value = String(n);
  for (const price of ['observed', 'cold', 'custom']) {
    const band = data.results[price === 'custom' ? 'observed' : price];
    for (const [agent, groups] of Object.entries(band)) {
      for (const [workload, g] of Object.entries(groups)) {
        for (const row of [g, ...g.byRepeat]) {
          ui.price.value = price;
          ui.agent.value = agent;
          ui.workload.value = workload;
          ui.repeat.value = row === g ? 'all' : String(row.repeat);
          ui.repeat.change();
          assert.ok(ui.fallback.hidden && !ui.results.hidden);
          const summary = ui.summary.values(), reports = ui.reports.values(), subsets = ui.subsets.values();
          const pair = format => [row.baseline, row.optimized].map(format);
          const n = row === g ? 2 : 1;
          assert.deepEqual(summary['First passes'], pair(r => r.first + '/' + r.attempts));
          assert.deepEqual(summary['Passed only in this setup'], pair(r => String(r.only)));
          assert.deepEqual(reports['Sessions with a hint'], pair(r => r.activated + '/' + r.attempts));
          assert.deepEqual(reports['Requested reports seen'], pair(r => r.requested + '/' + (workload === 'code' ? 6 * n : n)));
          assert.deepEqual(ui.usage.values()['Opening input tokens'], pair(r => r.initialInput.toLocaleString('en-US')));
          assert.deepEqual(summary['Estimated cost per pass'], pair(r => {
            if (price !== 'custom') return '$' + r.costPerSuccess.toFixed(6);
            const total = (2 * r.input + 5 * r.output + 0.4 * r.cacheRead) / 1e6 + 0.002 * r.calls + 0.001 * r.checks;
            return '$' + (total / r.first).toFixed(6);
          }));
          if (workload === 'code') {
            assert.ok(!('Requested files seen' in reports));
            assert.deepEqual(subsets['File named'], pair(() => n + '/' + (3 * n)));
          } else {
            assert.deepEqual(subsets['Self-contained'], pair(() => n + '/' + (3 * n)));
            assert.deepEqual(subsets['Test report required'], pair(() => n + '/' + n));
            assert.deepEqual(subsets['Project file required'], pair(() => n + '/' + (2 * n)));
            assert.deepEqual(reports['Requested files seen'], pair(() => n + '/' + (2 * n)));
          }
          if (workload === 'classification') {
            assert.deepEqual(reports['Exact correct label'], pair(r => String(r.labels.right)));
            assert.deepEqual(reports['Wrong allowed label'], pair(r => String(r.labels.wrong)));
            assert.deepEqual(reports['Other or empty reply'], pair(r => String(r.labels.other)));
          } else assert.ok(!('Exact correct label' in reports));
          assert.equal(ui.verdict.textContent.includes('No hint was selected'), workload === 'writing');
        }
      }
    }
  }
});

test('absent or inconsistent hint, evidence and classification fields hide the affected comparison', () => {
  for (const change of [
    r => { r.activated = 8; }, r => { r.wrong = 4; }, r => { r.requested = 2; },
    r => { r.sources = 3; }, r => { r.labels.right = 0; }, r => { delete r.labels; },
    r => { r.only = 0; }, r => { delete r.initialInput; }, r => { delete r.split.testReport; },
  ]) {
    const data = synthetic();
    change(data.results.observed.codex.classification.byRepeat[0].optimized);
    const ui = page(data);
    ui.workload.value = 'classification';
    ui.workload.change();
    assert.ok(ui.results.hidden && !ui.fallback.hidden);
  }
  const missing = synthetic();
  delete missing.falseSelections;
  assert.ok(page(missing).results.hidden);
});

test('missing charges and zero passes keep costs undefined at custom prices', () => {
  for (const unknown of [true, false]) {
    const data = synthetic();
    for (const band of Object.values(data.results)) {
      const g = band.codex.code;
      for (const row of [g, ...g.byRepeat]) {
        row.meetsTarget = false;
        row.inconclusive = true;
        row.savings = null;
        row.optimized.costPerSuccess = null;
        if (unknown) row.optimized.unknownCalls = 1;
        else {
          row.baseline.only = row.baseline.first;
          row.optimized.first = row.optimized.only = 0;
          for (const group of Object.values(row.optimized.split)) group.first = 0;
        }
      }
    }
    const ui = page(data);
    ui.price.value = 'custom';
    ui.price.change();
    assert.ok(!ui.results.hidden);
    assert.equal(ui.change.textContent, 'Undefined');
    assert.equal(ui.summary.values()['Estimated cost per pass'][1], 'Undefined');
    assert.match(ui.verdict.textContent, /inconclusive/);
    assert.match(ui.verdict.textContent, unknown ? /could not be priced/ : /no correct completions/);
  }
});

test('selection breakdown compares matched groups, reprices fees and keeps the ceiling hypothetical', () => {
  const data = synthetic();
  assert.match(html, /src="\.\.\/compare\/coverage\.js" defer>[\s\S]*src="tasks\.js/);
  const group = (passed, input, checks) => ({
    tasks: 6, passed, unknown: 0, calls: 18, checks, input, cacheRead: 600, cacheWrite: 0, output: 50, extraCost: 0,
  });
  const parts = {
    interrupted: false,
    baseline: { selected: group(4, 12000, 10), fallback: group(2, 8000, 4) },
    optimized: { selected: group(3, 2000, 8), fallback: group(3, 8000, 6) },
  };
  const ui = page(data, undefined, { 'codex/code/all': parts });
  assert.ok(!ui.breakdown.hidden);
  assert.deepEqual(ui.parts.values()['Selected passes'], ['4/6', '3/6']);
  assert.deepEqual(ui.parts.values()['Unchanged passes'], ['2/6', '3/6']);
  assert.deepEqual(ui.parts.values()['Selected spend'], ['$0.012260', '$0.002260']);
  assert.deepEqual(ui.parts.values()['Unchanged spend'], ['$0.008260', '$0.008260']);
  assert.match(ui.ceiling.textContent, /hypothetical limit is 69\.8%/);
  ui.price.value = 'cold';
  ui.price.change();
  assert.deepEqual(ui.parts.values()['Selected spend'], ['$0.012800', '$0.002800']);
  ui.price.value = 'custom';
  for (const key of ['input', 'output', 'cacheRead', 'cacheWrite', 'calls', 'checks']) ui['rate-' + key].value = '0';
  ui.price.change();
  assert.match(ui.ceiling.textContent, /unavailable/);
  ui['rate-checks'].value = '0.01';
  ui['rate-calls'].value = '0.002';
  ui.price.change();
  assert.deepEqual(ui.parts.values()['Selected spend'], ['$0.136000', '$0.116000']);
  assert.deepEqual(ui.parts.values()['Unchanged spend'], ['$0.076000', '$0.096000']);
  assert.match(ui.ceiling.textContent, /73\.1%/);
  parts.interrupted = true;
  ui.price.change();
  assert.match(ui.ceiling.textContent, /unavailable/);
  parts.optimized.selected.input++;
  ui.price.change();
  assert.ok(ui.breakdown.hidden && !ui.results.hidden);
  ui.repeat.value = '2';
  ui.repeat.change();
  assert.ok(ui.breakdown.hidden && !ui.results.hidden);
});
