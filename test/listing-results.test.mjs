import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { readFile } from 'node:fs/promises';
import { published } from '../eval/agent/listing/evidence.mjs';
import { protocol, source } from '../eval/agent/listing/run.mjs';
import { repairSensitivity } from '../eval/agent/listing/sensitivity.mjs';
import { listingScript, exercise } from '../scripts/export-listing.mjs';

const read = async name => (await readFile(new URL('../docs/listing/' + name, import.meta.url), 'utf8')).replaceAll('\r\n', '\n');
const [page, script, code] = await Promise.all(['index.html', 'results.js', 'view.js'].map(read));
const data = JSON.parse(runInNewContext(script + '\nJSON.stringify({listingStudy,listingExercise})'));
const report = await published();
const groups = ['code', 'extraction', 'classification', 'writing'];
const prices = ['observed', 'cold'];
const dollars = n => n === null ? 'Undefined' : '$' + n.toFixed(6);

// Summing workload costs and repricing pooled tokens can round half a
// millionth of a dollar in opposite directions. Check the displayed precision.
function renderedPrice(text, amount) {
  if (amount === null) return assert.equal(text, 'Undefined');
  assert.match(text, /^\$\d+\.\d{6}$/);
  assert.ok(Math.abs(Number(text.slice(1)) - amount) <= 0.0000005 + Number.EPSILON * Math.max(1, amount));
}

test('listing evidence stays within the declared output and session limits', async () => {
  const { plan, blocks } = await protocol();
  const data = JSON.parse(await source('evidence.json'));
  assert.equal(data.blocks.length, blocks.length);
  const sessions = data.blocks.flatMap(b => b.trials);
  assert.equal(sessions.length, 216);
  for (const t of sessions) {
    const n = t.calls.length + Number(t.status === 'unmetered');
    assert.ok(n >= 1 && n <= plan.limit);
    for (const c of t.calls) assert.ok(c.output > 0 && c.output <= 2048);
  }
});

function open(values = data) {
  function element() {
    return {
      children: [], setAttribute(k, v) { this[k] = v; },
      addEventListener(k, f) { this[k] = f; },
      replaceChildren() { this.children = []; },
      append(child) { this.children.push(child); },
      rows() { return this.children.map(tr => tr.children.map(el => el.textContent)); },
    };
  }
  const ui = Object.fromEntries([...page.matchAll(/ id="([^"]+)"/g)].map(([, id]) => [id, element()]));
  const select = { agent: 'codex', workload: 'all', repeat: '0', price: 'observed', fee: '0' };
  for (const [k, v] of Object.entries(select)) ui[k].value = v;
  ui.study.hidden = ui.buttons.hidden = ui.outputs.hidden = true;
  runInNewContext(code, { ...values, document: { getElementById: id => ui[id], createElement: element } });
  return ui;
}

test('repair sensitivity reproduces the paired prices and shows the dependence on one project', async () => {
  const [original, one, five, ...without] = await repairSensitivity();
  const { observed, cold } = report.preview.results;
  for (const [row, band] of [[original.discounted, observed], [original.full, cold]]) {
    const g = band.claude.code;
    assert.equal(row.savings, g.savings);
    assert.deepEqual(row.repeats, g.byRepeat.map(r => r.savings));
  }
  for (const s of [one, five]) {
    const g = observed.claude.code;
    const cost = g.optimized.costPerSuccess + s.fee * g.optimized.sent / g.optimized.success;
    assert.ok(Math.abs(s.discounted.savings - (1 - cost / g.baseline.costPerSuccess)) < 1e-12);
  }
  assert.equal(without.length, 6);
  const first = without.find(r => r.omit === 'suite-code-01');
  assert.equal(first.guide, 2);
  assert.equal(first.preview, 2);
  assert.equal((first.discounted.savings * 100).toFixed(1), '3.1');
  assert.equal(without.find(r => r.omit === 'suite-code-06').full.savings, null);
});

test('listing dashboard uses anonymous totals and the actual in-memory exercise', async () => {
  assert.equal(script, await listingScript());
  assert.deepEqual(data.listingExercise, await exercise());
  assert.doesNotMatch(JSON.stringify(data.listingStudy), /answer|prompt|request|"review"|trials|digest|\.local|public\/|function solve/i);
  assert.match(page, /src="results.js"[\s\S]*?src="view.js"/);
  const ui = open();
  assert.match(ui.preview.textContent, /File preview \(data only\)/);
  assert.equal(ui.manual.textContent, 'reminders.json');
  ui.list_files.click();
  assert.equal(ui.preview.textContent, ui.manual.textContent);
  ui.check.click();
  assert.match(ui.preview.textContent, /1 failed/);
  ui.write_file.click();
  ui.check.click();
  assert.equal(ui.preview.textContent, '2 passed, 0 failed.');
  ui.read_file.click();
  assert.equal(ui.preview.textContent, '{"minutes":15,"repeats":3}');
  ui.reset.click();
  ui.read_file.click();
  assert.equal(ui.preview.textContent, '{"minutes":10,"repeats":3}');
  ui.list_files.click();
  assert.equal(ui.preview.textContent, 'reminders.json');
  ui.reset.click();
  ui.list_files.click();
  assert.match(ui.preview.textContent, /File preview/);
});

test('all 60 views agree with metered usage, matched gains and charges including failures', () => {
  const ui = open();
  const views = [report, report.guide, report.preview];
  for (const agent of ['codex', 'claude']) for (const workload of [...groups, 'all']) {
    for (const price of prices) for (const repeat of [0, 1, 2]) {
      for (const [key, v] of Object.entries({ agent, workload, price, repeat })) ui[key].value = String(v);
      ui.fee.value = '0';
      ui.repeat.change();
      assert.equal(ui.study.hidden, false);
      const work = workload === 'all' ? groups : [workload];
      const interruptions = groups.flatMap(k => data.listingStudy[agent][k].rounds)
        .flatMap(r => r.arms).some(a => a.unknownCalls);
      assert.equal(ui.missing.hidden, !interruptions);
      if (interruptions) assert.match(ui.missing.textContent, /inconclusive across all workloads/);
      const paired = views.map(v => work.map(w => {
        const g = v.results[price][agent][w];
        return repeat ? g.byRepeat[repeat - 1] : g;
      }));
      const columns = [paired[0].map(g => g.baseline), paired[1].map(g => g.optimized), paired[0].map(g => g.optimized)];
      const sum = (rows, k) => rows.reduce((n, row) => n + row[k], 0);
      const expected = [];
      for (const [i, rows] of columns.entries()) {
        const first = sum(rows, 'first');
        assert.equal(ui['bar' + i].value, first);
        assert.equal(ui['bar' + i].max, sum(rows, 'attempts'));
        assert.equal(ui.events.rows()[0][i + 1], String(sum(rows, 'calls')));
        assert.equal(ui.events.rows()[3][i + 1], String(sum(rows, 'seen')));
        assert.equal(ui.events.rows()[4][i + 1], String(sum(rows, 'reread')));
        const cost = !first || sum(rows, 'unknownCalls') ? null : sum(rows, 'variableCost') / first;
        expected.push(cost);
        renderedPrice(ui['price' + i].textContent, cost);
        if (rows.length === 1) assert.equal(ui['price' + i].textContent, dollars(rows[0].costPerSuccess));
      }
      for (const [i, [left, right]] of [[0, 2], [0, 1], [1, 2]].entries()) {
        const [, gained, lost, delta] = ui.pairs.rows()[i];
        assert.equal(gained, sum(paired[i], 'gained'));
        assert.equal(lost, sum(paired[i], 'lost'));
        if (!expected[left] || !expected[right]) assert.equal(delta, 'Undefined');
        else assert.ok(Math.abs(Number(delta.slice(0, -1).replace('−', '-')) / 100 -
          (1 - expected[right] / expected[left])) < 0.000501);
      }
      const decisions = ui.pairs.rows().map(r => r.at(-1));
      const goals = views.map(v => work.map(w => {
        const [a, b] = prices.map(p => v.results[p][agent][w]);
        if (a.inconclusive || b.inconclusive) return 'Inconclusive';
        return a.meetsTarget && b.meetsTarget ? 'Met' : 'Missed';
      }));
      assert.deepEqual(decisions, goals.map(g =>
        workload === 'all' ? g.filter(v => v === 'Met').length + ' of 4 met' : g[0]));
      ui.fee.value = '0.002';
      ui.fee.input();
      assert.deepEqual(ui.pairs.rows().map(r => r.at(-1)), decisions);
      for (const [i, rows] of columns.entries()) {
        const billed = expected[i] === null ? null : (sum(rows, 'variableCost') + 0.002 * sum(rows, 'sent')) / sum(rows, 'first');
        renderedPrice(ui['price' + i].textContent, billed);
      }
    }
  }
});

test('missing rows, invalid counts and invalid fees fail visibly', () => {
  assert.ok(open({}).study.hidden);
  for (const mutate of [
    d => d.rounds.pop(), d => d.rounds[0].arms[0].sent++,
    d => d.rounds[1].arms[2].seen = 50, d => d.rounds[0].gained[2] = 20, d => d.decision.pop(),
  ]) {
    const damaged = structuredClone(data);
    mutate(damaged.listingStudy.codex.code);
    const ui = open(damaged);
    assert.equal(ui.fallback.hidden, false);
    assert.equal(ui.study.hidden, true);
  }
  const ui = open();
  for (const input of ['', '-0.001', 'Infinity', 'NaN', '1001']) {
    ui.fee.value = input;
    ui.fee.input();
    assert.ok(ui.comparison.hidden);
    assert.equal(ui.invalid.hidden, false);
  }
});
