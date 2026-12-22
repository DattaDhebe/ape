import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../docs/reporter/' + file, import.meta.url), 'utf8');
const html = read('index.html');
const script = read('tasks.js');

// Run the actual view against the IDs, headings and defaults in the page.
function page(pairedReport, search = '?study=paired', other) {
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
  runInNewContext(script, { document, pairedReport, suiteReport: other, earlyReport: other,
    URLSearchParams, location: { search } });
  return elements;
}

// Synthetic totals include an invalid manual request and a save whose result
// was never received. No collected sessions or generated data files are used.
function synthetic() {
  const results = {};
  for (const price of ['observed', 'cold']) {
    const band = results[price] = {};
    for (const agent of ['codex', 'claude']) {
      const tasks = band[agent] = {};
      for (const key of ['code', 'extraction', 'classification', 'writing']) {
        const code = key === 'code';
        function compare(repeat) {
          const n = repeat ? 1 : 2;
          function arm(paired) {
            const automatic = paired && code;
            const first = n * (automatic ? 5 : 4);
            const requested = n * (code ? 6 : 3);
            const manual = n * (code && !paired ? 10 : 3);
            const attached = automatic ? n * 9 : 0;
            const seen = automatic ? n * 8 : 0;
            const afterOnly = { first: n * (automatic ? 3 : 2), attempts: 3 * n };
            const beforeAndAfter = { first: 2 * n, attempts: 3 * n };
            const split = code ? { beforeAndAfter, afterOnly, named: afterOnly, unnamed: beforeAndAfter } :
              Object.fromEntries(['selfContained', 'focus', 'green', 'mixed'].map(k => [k, { first: n, attempts: n }]));
            const input = (agent === 'codex' ? 2000 : 3000) * n * (paired ? 1 : 2);
            const cacheRead = 500 * n, output = 130 * n;
            const variableCost = (input + cacheRead * (price === 'cold' ? 1 : 0.1) + output * 4) / 1e6;
            return {
              first, attempts: (code ? 6 : 4) * n, requested, sessions: requested, ready: requested,
              manual, attached, seen, checks: manual + attached, delivered: seen + manual - (code && !paired ? n : 0),
              prior: automatic ? 3 * n : 0, post: automatic ? 5 * n : 0, extra: automatic ? n : 0,
              repeated: automatic ? n : 0, strict: automatic ? n : first, split,
              before: code ? 3 * n : 0, after: code ? first : 0, executable: code ? first : 0,
              statuses: { exit: 0, limit: 0 }, unknownCalls: 0, calls: requested * 3,
              input, cacheRead, output, cacheWrite: 0, variableCost, costPerSuccess: variableCost / first,
              extraCost: 0, setup: 0, failed: (automatic ? 5 : code ? 3 : 1) * n, reportBytes: 960 * n,
            };
          }
          const baseline = arm(false), optimized = arm(true);
          return { repeat, baseline, optimized, savings: 1 - optimized.costPerSuccess / baseline.costPerSuccess,
            inconclusive: false, meetsTarget: true, reasons: [] };
        }
        tasks[key] = { ...compare(), byRepeat: [compare(1), compare(2)] };
      }
    }
  }
  return { results };
}

test('the paired study loads independently and never substitutes a different study', () => {
  assert.match(html, /src="paired-data\.js" defer>[\s\S]*src="tasks\.js/);
  assert.match(html, /id="task-paired-link" href="\?study=paired#tasks"/);
  assert.match(html, /tree\/main\/eval\/agent\/paired"/);
  assert.match(html, /blob\/(main|[a-f0-9]{40})\/eval\/agent\/paired\/plan\.json"/);
  assert.match(html, /combined effect/);
  const data = synthetic();
  const ui = page(undefined, '?study=paired', data);
  assert.ok(!ui.picker.hidden && !ui.fallback.hidden && ui.filters.hidden && ui.results.hidden);
  for (const study of ['suite', 'early', 'paired']) {
    assert.equal(ui[study + '-link'].hidden, study === 'paired');
    for (const part of ['name', 'intro', 'plan']) assert.equal(ui[study + '-' + part].hidden, study !== 'paired');
  }
  assert.ok(ui['early-method'].hidden && !ui['paired-method'].hidden);
  for (const search of ['', '?study=suite', '?study=early', '?study=unknown']) {
    const other = page(data, search);
    assert.ok(other.results.hidden && !other['paired-link'].hidden && other['paired-method'].hidden);
  }
});

test('paired runs, receipts and passes remain distinct across both prices, agents, tasks and repeats', () => {
  const data = synthetic(), ui = page(data);
  for (const name of ['summary', 'reports', 'subsets', 'usage', 'rounds']) {
    assert.deepEqual(ui[name].tHead.rows[0].cells.slice(1, 3).map(c => c.textContent), ['On demand', 'Paired']);
  }
  for (const [price, band] of Object.entries(data.results)) for (const [agent, tasks] of Object.entries(band)) {
    for (const [workload, group] of Object.entries(tasks)) for (const row of [group, ...group.byRepeat]) {
      const repeat = row === group ? 'all' : String(row.repeat);
      for (const [k, v] of Object.entries({ price, agent, workload, repeat })) ui[k].value = v;
      ui.repeat.change();
      assert.ok(!ui.results.hidden && ui.fallback.hidden);
      const summary = ui.summary.values(), reports = ui.reports.values(), usage = ui.usage.values();
      const pair = fn => [fn(row.baseline), fn(row.optimized)];
      assert.deepEqual(summary['Estimated cost per pass'], pair(r => '$' + r.costPerSuccess.toFixed(6)));
      assert.deepEqual(reports['Agent test calls'], pair(r => String(r.manual)));
      assert.deepEqual(reports['Sessions with a report'], pair(r => String(r.ready)));
      assert.deepEqual(reports['Reports received'], pair(r => String(r.delivered)));
      assert.equal('Automatic test runs' in reports, workload === 'code');
      assert.equal('Passes without automatic results' in summary, workload === 'code');
      assert.equal('Sessions rechecked by agent' in usage, workload === 'code');
      if (workload !== 'code') continue;
      assert.deepEqual(summary['Passes without automatic results'], pair(r => r.strict + '/' + r.attempts));
      assert.deepEqual(reports['Automatic test runs'], pair(r => String(r.attached)));
      assert.deepEqual(reports['Automatic results received'], pair(r => String(r.seen)));
      assert.deepEqual(reports['Before-save results received'], pair(r => String(r.prior)));
      assert.deepEqual(reports['After-save results received'], pair(r => String(r.post)));
      assert.deepEqual(usage['Extra runs on after-only tasks'], pair(r => String(r.extra)));
      assert.deepEqual(usage['Sessions rechecked by agent'], pair(r => String(r.repeated)));
      assert.deepEqual(usage['Agent test calls plus automatic runs'], pair(r => String(r.checks)));
    }
  }
});

test('incomplete or inconsistent paired data suppresses only the affected workload', () => {
  for (const patch of [{ seen: undefined }, { post: -1 }, { prior: 1 }, { strict: 6 }, { manual: 8 }]) {
    const data = synthetic();
    Object.assign(data.results.cold.codex.code.byRepeat[1].optimized, patch);
    const ui = page(data);
    assert.ok(ui.results.hidden && !ui.fallback.hidden);
    ui.workload.value = 'writing';
    ui.workload.change();
    assert.ok(!ui.results.hidden && ui.fallback.hidden);
  }
});

test('custom prices preserve the study decision, including a repeat without automatic delivery', () => {
  const data = synthetic();
  for (const band of Object.values(data.results)) {
    const group = band.codex.code;
    const [one, two] = group.byRepeat;
    // In repeat two, request every check separately. Only those reports reach the model.
    Object.assign(two.optimized, { manual: 12, attached: 6, checks: 18, seen: 0, prior: 0, post: 0,
      delivered: 12, failed: 6, extra: 0, repeated: 6, strict: two.optimized.first });
    for (const k of ['manual', 'attached', 'checks', 'seen', 'prior', 'post', 'delivered', 'failed', 'extra', 'repeated', 'strict']) {
      group.optimized[k] = one.optimized[k] + two.optimized[k];
    }
    for (const row of [group, two]) {
      Object.assign(row, { inconclusive: true, meetsTarget: false });
    }
  }
  const ui = page(data);
  ui.price.value = 'custom';
  ui.price.change();
  ui['rate-input'].value = '3';
  ui['rate-input'].input();
  assert.ok(!ui.results.hidden && !ui.rates.hidden);
  assert.match(ui.verdict.textContent, /study prices.*inconclusive.*no automatic test results/);
  assert.deepEqual(ui.reports.values()['Automatic test runs'], ['0', '15']);
  assert.deepEqual(ui.reports.values()['Automatic results received'], ['0', '8']);
  const r = data.results.observed.codex.code.optimized;
  const cost = (r.input * 3 + r.cacheRead / 10 + r.output * 4) / 1e6;
  assert.equal(ui.summary.values()['Estimated cost per pass'][1], '$' + (cost / r.first).toFixed(6));
  ui.repeat.value = '2';
  ui.repeat.change();
  assert.deepEqual(ui.reports.values()['Automatic test runs'], ['0', '6']);
  assert.deepEqual(ui.reports.values()['Automatic results received'], ['0', '0']);
  ui['rate-input'].value = '-2';
  ui['rate-input'].input();
  assert.ok(ui.results.hidden && !ui['rate-warning'].hidden);
});

test('an extra fee applies once per call and per manual or automatic test request', () => {
  const data = synthetic();
  const ui = page(data);
  const enter = (key, value) => {
    ui['rate-' + key].value = value;
    ui['rate-' + key].input();
  };
  ui.price.value = 'custom';
  ui.price.change();
  for (const key of ['input', 'output', 'cacheWrite', 'cacheRead']) enter(key, '0');
  enter('checks', '0.04');
  enter('calls', '0.001');
  const g = data.results.observed.codex.code;
  for (const [selection, row] of [['all', g], ['1', g.byRepeat[0]], ['2', g.byRepeat[1]]]) {
    ui.repeat.value = selection;
    ui.repeat.change();
    const view = ui.summary.values();
    const pair = [row.baseline, row.optimized];
    const bill = r => (r.attached + r.manual) * 0.04 + r.calls * 0.001;
    const cost = n => '$' + n.toFixed(6);
    assert.deepEqual(view['Test requests'], pair.map(r => String(r.attached + r.manual)));
    assert.deepEqual(view['Known spend'], pair.map(r => cost(bill(r))));
    assert.deepEqual(view['Extra fees in spend'], view['Known spend']);
    assert.deepEqual(view['Estimated cost per pass'], pair.map(r => cost(bill(r) / r.first)));
  }
  for (const key of ['checks', 'calls']) {
    enter(key, '-1');
    assert.ok(ui.results.hidden);
    enter(key, '0');
    assert.ok(!ui.results.hidden);
  }
  assert.equal(ui.change.textContent, 'Undefined');
  assert.equal(ui.summary.values()['Extra fees in spend'], undefined);
});
