import assert from 'node:assert/strict';
import test from 'node:test';
import { readText } from '../eval/run.mjs';
import { effects } from '../eval/agent/contract/effects.mjs';
import { selection } from '../eval/agent/contract/policy.mjs';
import { verify } from '../eval/agent/contract/report.mjs';
import { protocol, source } from '../eval/agent/contract/run.mjs';
import { contractParts, contractScript } from '../scripts/export-contract.mjs';

const study = await protocol();
const data = JSON.parse(await source('evidence.json'));
const report = verify(study, data);
const tasks = new Map(study.items.map(item => [item.id, item]));
const trials = data.blocks.flatMap(({ agent, arm, repeat, trials }) =>
  trials.map((t, i) => ({ ...t, agent, arm, repeat, reset: i % 6 === 0, item: tasks.get(t.id) })));
const close = (a, b) => assert.ok(Number.isFinite(a) && Math.abs(a - b) < 1e-11, a + ' vs ' + b);
const sum = (rows, key) => rows.reduce((n, row) => n + row[key], 0);
const passed = rows => rows.filter(t => t.pass).length;
const pending = t => t.status === 'unmetered';
const selected = t => selection(t.agent, 'optimized', t.item).topic !== null;
const charges = ['input', 'cacheRead', 'cacheWrite', 'output', 'extraCost'];
const received = a => a.tool === 'check' && a.received;

test('the task hint dashboard is generated from the verified ledger and its paired groups', async () => {
  const read = path => readText(new URL('../docs/reporter/' + path, import.meta.url));
  assert.equal(await read('contract-data.js'), await contractScript());
  const html = await read('index.html');
  assert.match(html, /src="contract-data\.js" defer>[\s\S]*src="tasks\.js/);
  assert.match(html, /id="preview">npx --ignore-scripts DattaDhebe\/ape reporter</);
  assert.match(html, /id="pinned">npx --ignore-scripts github:DattaDhebe\/ape#[a-f0-9]{40} reporter</);
});

test('all 192 attempts retain their order, required evidence and first-pass decisions', () => {
  assert.equal(trials.length, 192);
  for (const [i, block] of data.blocks.entries()) {
    assert.deepEqual(block.trials.map(t => t.id), study.blocks[i].schedule.map(t => t.id));
  }
  for (const t of trials) {
    if (pending(t)) {
      assert.equal(t.source, null);
      assert.ok(!t.pass && !t.tools && !t.grade);
      continue;
    }
    const { item, tools } = t;
    if (t.source) {
      assert.ok(item.source && t.calls.length > 1);
      assert.ok(tools.some(a => ['read_file', 'search'].includes(a.tool) && a.ok && a.bytes > 0));
    }
    if (item.workload === 'code') {
      const saved = a => a.tool === 'write_file' && a.ok && a.bytes > 0;
      const first = tools.findIndex(saved);
      const before = tools.slice(0, first).some(a => received(a) && !a.ok);
      const after = tools.slice(tools.findLastIndex(saved) + 1).some(a => received(a) && a.ok);
      if (t.executable) assert.ok(t.publicPassed && first >= 0);
      assert.equal(t.grade, t.executable && after && (Number(t.id.at(-1)) % 2 === 0 || before));
      assert.equal(t.pass, t.status === 'complete' && t.grade && first >= 0);
      continue;
    }
    if (item.workload === 'classification') {
      assert.ok(['right', 'wrong', 'other'].includes(t.label));
      assert.equal(t.grade, t.label === 'right');
      if (t.empty) assert.equal(t.label, 'other');
    }
    if (item.workload === 'writing') {
      const votes = data.reviews[t.review];
      assert.equal(votes.length, 3);
      assert.equal(t.grade, [0, 1, 2, 3].every(i => votes.filter(v => v[i] === '1').length >= 2));
    }
    const evidence = item.inline || (item.source ? t.source : tools.some(received));
    assert.equal(t.pass, t.status === 'complete' && t.grade && evidence);
  }
});

test('failed controls block activation and the interrupted Claude repair retains its five known charges', () => {
  assert.equal(report.falseSelections, 1);
  assert.deepEqual(report.qualifies, { codex: false, claude: false });
  const missing = trials.find(t => t.agent === 'claude' && t.arm === 'baseline' &&
    t.repeat === 1 && t.id === 'suite-code-02');
  assert.ok(pending(missing));
  assert.equal(missing.problem, 'no-final');
  assert.equal(missing.calls.length, 5);
  for (const { claude } of Object.values(report.results)) {
    for (const g of Object.values(claude)) {
      for (const r of [g, g.byRepeat[0]]) assert.ok(r.inconclusive && !r.meetsTarget);
    }
    for (const r of [claude.code, claude.code.byRepeat[0]]) {
      assert.ok(r.baseline.unknownCalls > 0 && r.baseline.variableCost > 0);
      assert.equal(r.baseline.costPerSuccess, null);
      assert.equal(r.savings, null);
    }
  }
});

function checkTotals(totals, rows, price) {
  const calls = rows.flatMap(t => t.calls);
  const input = sum(calls, 'input'), read = sum(calls, 'cacheRead'), write = sum(calls, 'cacheWrite');
  const cache = price === 'cold' ? read + write : read * 0.1 + write * 1.25;
  const spend = (input + cache + 4 * sum(calls, 'output')) / 1e6 + sum(calls, 'extraCost');
  assert.equal(totals.tasks, rows.length);
  assert.equal(totals.passed, passed(rows));
  assert.equal(totals.unknown, rows.filter(pending).length);
  assert.equal(totals.calls, calls.length);
  assert.equal(totals.checks, rows.flatMap(t => t.tools ?? []).filter(a => a.tool === 'check').length);
  for (const k of charges) assert.equal(totals[k], sum(calls, k));
  close(totals.spend, spend);
  close(totals.opening + totals.later, spend);
  assert.equal(totals.openingInput + totals.laterInput, input + read + write);
  assert.equal(totals.openingHits + totals.laterHits, read);
}

test('selected and unchanged requests reconcile to every price, repeat, workload and agent', async () => {
  const diagnostics = await effects(), parts = await contractParts();
  assert.equal(diagnostics.length, 48);
  assert.equal(Object.keys(parts).length, 24);
  for (const result of diagnostics) {
    const { agent, repeat, price, workload, interrupted, ideal } = result;
    const scope = trials.filter(t => t.agent === agent && (repeat === null || t.repeat === repeat));
    const group = report.results[price][agent][workload];
    const view = repeat === null ? group : group.byRepeat[repeat - 1];
    const browser = parts[[agent, workload, repeat ?? 'all'].join('/')];
    assert.equal(interrupted, scope.some(pending));
    assert.equal(browser.interrupted, interrupted);
    for (const arm of ['baseline', 'optimized']) {
      const rows = scope.filter(t => t.item.workload === workload && t.arm === arm);
      const other = scope.filter(t => t.arm !== arm && t.pass);
      const { total, coldStart, subsequent } = result[arm];
      const score = view[arm];
      checkTotals(total, rows, price);
      assert.equal(total.tasks, repeat === null ? 12 : 6);
      assert.equal(score.attempts, total.tasks);
      assert.equal(score.first, total.passed);
      assert.equal(score.success, total.passed);
      assert.equal(score.only, passed(rows.filter(t => !other.some(o => o.id === t.id && o.repeat === t.repeat))));
      assert.equal(score.unknownCalls, total.unknown);
      assert.equal(score.setup, 0);
      close(score.firstAccuracy, total.passed / total.tasks);
      close(score.eventualAccuracy, total.passed / total.tasks);
      close(score.variableCost, total.spend);
      if (total.passed && !total.unknown) close(score.costPerSuccess, total.spend / total.passed);
      else assert.equal(score.costPerSuccess, null);
      for (const k of [...charges, 'calls', 'checks']) assert.equal(score[k], total[k]);
      const opening = rows.flatMap(t => t.calls.slice(0, 1));
      assert.equal(score.initialInput, opening.length === rows.length ?
        sum(opening, 'input') + sum(opening, 'cacheRead') + sum(opening, 'cacheWrite') : null);
      assert.equal(score.activated, arm === 'optimized' ? rows.filter(selected).length : 0);
      assert.equal(score.wrong, 0);
      assert.equal(score.sources, rows.filter(t => t.source).length);
      assert.equal(score.requested, rows.filter(t => t.item.report && t.tools?.some(received)).length);
      const seen = rows.flatMap(t => t.tools ?? []).filter(received);
      assert.equal(score.delivered, seen.length);
      assert.equal(score.failed, seen.filter(a => !a.ok).length);
      assert.equal(score.reportBytes, sum(seen, 'bytes'));
      for (const k of ['right', 'wrong', 'other']) assert.equal(score.labels[k], rows.filter(t => t.label === k).length);
      for (const key of ['selected', 'fallback']) {
        const split = result[arm][key];
        checkTotals(split, rows.filter(t => selected(t) === (key === 'selected')), price);
        for (const k of ['tasks', 'passed', 'unknown', 'calls', 'checks', ...charges]) {
          assert.equal(browser[arm][key][k], split[k]);
        }
      }
      if (interrupted) {
        assert.equal(coldStart, null);
        assert.equal(subsequent, null);
      } else {
        checkTotals(coldStart, rows.filter(t => t.reset), price);
        checkTotals(subsequent, rows.filter(t => !t.reset), price);
      }
    }
    const a = view.baseline.costPerSuccess, b = view.optimized.costPerSuccess;
    if (a && b !== null) close(view.savings, 1 - b / a);
    else assert.equal(view.savings, null);
    if (interrupted) assert.equal(ideal, null);
    else {
      const { fallback, selected } = result.baseline;
      assert.equal(ideal.possiblePasses, fallback.passed + selected.tasks);
      if (a) close(ideal.bestSavings, 1 - fallback.spend / ideal.possiblePasses / a);
      else assert.equal(ideal.bestSavings, null);
    }
  }
});

test('the public verifier rejects unapproved text, invented receipts and incompatible label grades', () => {
  const replace = (workload, mutate) => {
    const copy = structuredClone(data);
    const row = copy.blocks.flatMap(b => b.trials).find(t => !pending(t) && tasks.get(t.id).workload === workload);
    mutate(row);
    assert.throws(() => verify(study, copy));
  };
  replace('code', t => { t.source = true; });
  replace('classification', t => { t.label = t.grade ? 'wrong' : 'right'; });
  replace('writing', t => { t.answer = 'Unapproved field'; });
});
