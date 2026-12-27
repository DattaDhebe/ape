import assert from 'node:assert/strict';
import test from 'node:test';
import { published } from '../eval/agent/finish/evidence.mjs';
import { source } from '../eval/agent/finish/run.mjs';
import { csv, markdown } from '../eval/agent/finish/tables.mjs';
import { breakdown, table } from '../eval/agent/finish/breakdown.mjs';
import { verify, savings } from '../eval/agent/finish/report.mjs';
import page from '../docs/reporter/finish.js';

const evidence = await published();
const { study, data, results } = evidence;
const tokens = a => a.input + a.cacheRead + a.cacheWrite + a.output;

test('all 144 attempts use the frozen plan and reverse order, with matching totals in every comparison', () => {
  assert.equal(study.planSha256, '4fc36356dcf4feddb9997025a69730f80bf6bde4dbddd20c420799e4cc505f61');
  assert.equal(results.length, 90);
  const ids = data.blocks[0].rows.map(t => t.id);
  assert.equal(new Set(ids).size, 12);
  assert.equal(data.blocks.length, 12);
  for (const b of data.blocks) {
    assert.deepEqual(b.rows.map(t => t.id), b.repeat === 1 ? ids : ids.toReversed());
  }
  for (const { agent, group, repeat, from, to, baseline, optimized, lost, gained } of results) {
    assert.equal(optimized.passes - baseline.passes, gained - lost);
    for (const [arm, side] of [[from, baseline], [to, optimized]]) {
      const attempts = data.blocks.filter(b => b.agent === agent && b.arm === arm && (!repeat || b.repeat === repeat))
        .flatMap(b => b.rows).filter(t => group === 'all' || study.items.find(i => i.id === t.id).workload === group);
      const charges = attempts.flatMap(t => t.charges);
      assert.equal(side.attempts, attempts.length);
      assert.equal(side.calls, charges.length);
      assert.equal(tokens(side), charges.flat().reduce((n, v) => n + v, 0));
      assert.equal(side.automatic, attempts.flatMap(t => t.host).length);
      assert.equal(side.finishes, attempts.filter(t => t.finish).length);
      assert.equal(side.working, attempts.filter(t => t.working).length);
      assert.equal(side.unknown, attempts.filter(t => t.status === 'unmetered').length);
      const discounted = charges.reduce((n, [i, r, w, o]) => n + 20 * i + 2 * r + 25 * w + 80 * o, 0);
      const full = charges.reduce((n, [i, r, w, o]) => n + i + r + w + 4 * o, 0);
      assert.equal(side.cost, side.unknown ? null : discounted / 20e6);
      assert.equal(side.full, side.unknown ? null : full / 1e6);
    }
  }
});

test('a local reply is authorized, ends on a real passing check and receives no extra metered observation', () => {
  for (const b of data.blocks) for (const row of b.rows) {
    if (!row.finish) continue;
    const item = study.items.find(t => t.id === row.id);
    assert.equal(item.countsOnly, true);
    assert.equal(b.arm, 'optimized');
    const [name, turn, ok, count, observed] = row.tools.at(-1);
    assert.deepEqual([name, turn, ok, observed], ['check', row.charges.length, true, null]);
    assert.deepEqual(row.user[1], ['manual', count]);
    assert.equal(row.user[0][1], count - 1);
  }
  const copy = structuredClone(data);
  copy.blocks[0].rows[0].reply = 'never publish';
  assert.throws(() => verify(study, copy));
});

test('the eight Claude Code continuations account for the metered difference on this study', () => {
  const by = arm => data.blocks.filter(b => b.agent === 'claude' && b.arm === arm).flatMap(b => b.rows);
  const before = by('receipts'), after = by('optimized');
  const omitted = [];
  for (const [i, row] of after.entries()) {
    const reference = before[i];
    assert.equal(row.id, reference.id);
    assert.equal(row.working, reference.working);
    if (row.finish) {
      assert.deepEqual(row.charges, reference.charges.slice(0, -1));
      omitted.push(reference.charges.at(-1));
    } else assert.deepEqual(row.charges, reference.charges);
  }
  assert.equal(omitted.length, 8);
  assert.equal(omitted.flat().reduce((n, value) => n + value, 0), 32653);
  assert.equal(after.filter(r => r.finish && !r.working).length, 1);
});

test('prices on the page reconcile with the frozen scorer for each contrast and a nonzero suite fee', () => {
  for (const r of results) for (const rate of ['cost', 'full']) for (const fee of [0, 0.003]) {
    const price = a => page.finishPrice(a, rate, fee).each;
    const a = price(r.baseline), b = price(r.optimized);
    assert.equal(a && b !== null ? 1 - b / a : null, savings(r, rate, fee));
  }
});

test('both prices, permissions breakdown, CSV and Markdown tables are reproducible', async () => {
  const rows = breakdown(evidence);
  assert.equal(rows.length, 6);
  for (const { group, before, after } of rows) {
    assert.equal(before.attempts, group === 'Counts accepted' ? 8 : group === 'Read-only' ? 12 : 4);
    assert.equal(before.finishes, 0);
    assert.ok(after.correctLocal <= after.finishes);
    if (group !== 'Counts accepted') assert.equal(after.finishes, 0);
  }
  const report = await source('README.md');
  assert.ok(report.includes(markdown(results).trimEnd()));
  assert.ok(report.includes(table(rows).trimEnd()));
  const file = await source('../../../docs/reporter/finish.csv');
  assert.equal(file, csv(results));
  assert.equal(file.trimEnd().split('\n').length, 181);
});
