import assert from 'node:assert/strict';
import test from 'node:test';
import { published } from '../eval/agent/aftersave/evidence.mjs';
import { source } from '../eval/agent/aftersave/run.mjs';
import { verify, savings } from '../eval/agent/aftersave/report.mjs';
import { summary, breakdown, csv } from '../eval/agent/aftersave/tables.mjs';
import page from '../docs/reporter/aftersave.js';

const { study, data, results } = await published();

test('112 sessions match the frozen plan with inverse order and no private content', () => {
  assert.equal(study.planSha256, '6ebe0a45f20b2cb8da19bc7a1fba670c9627cbeae06a9c64814983f60f58839d');
  assert.equal(results.length, 60);
  const { blocks } = data;
  assert.equal(blocks.length, 8);
  const ids = blocks[0].rows.map(t => t.id);
  assert.equal(new Set(ids).size, 14);
  for (const [i, b] of blocks.entries()) {
    assert.deepEqual(b.rows.map(t => t.id), b.repeat === 1 ? ids : ids.toReversed());
    assert.equal(blocks.at(-1 - i).agent, b.agent);
    assert.equal(blocks.at(-1 - i).arm, b.arm);
  }
  const copy = structuredClone(data);
  copy.blocks[0].rows[0].reply = 'private';
  assert.throws(() => verify(study, copy));
});

test('public before and after totals count all charges and keep both comparison prices', () => {
  const tasks = new Map(study.items.map(t => [t.id, t]));
  for (const r of results) {
    assert.equal(r.optimized.passes - r.baseline.passes, r.gained - r.lost);
    assert.equal(r.optimized.working - r.baseline.working, r.gainedFixes - r.lostFixes);
    for (const arm of ['baseline', 'optimized']) {
      const totals = r[arm];
      const trials = data.blocks.filter(b => b.agent === r.agent && b.arm === arm && (!r.repeat || r.repeat === b.repeat))
        .flatMap(b => b.rows).filter(t => {
          const item = tasks.get(t.id);
          return ['all', item.workload, item.language].includes(r.group) ||
            item.file && (item.countsOnly ? 'brief' : 'explanation') === r.group;
        });
      const charges = trials.flatMap(t => t.charges);
      assert.equal(totals.attempts, trials.length);
      assert.equal(totals.calls, charges.length);
      assert.equal(totals.tokens, charges.flat().reduce((n, v) => n + v, 0));
      assert.equal(totals.working, trials.filter(t => t.working).length);
      assert.equal(totals.automatic, trials.flatMap(t => t.host).length);
      assert.equal(totals.finishes, trials.filter(t => t.finish).length);
      assert.equal(totals.unknown, trials.filter(t => t.status === 'unmetered').length);
      const discounted = charges.reduce((n, [i, h, w, o]) => n + 20 * i + 2 * h + 25 * w + 80 * o, 0);
      const full = charges.reduce((n, [i, h, w, o]) => n + i + h + w + 4 * o, 0);
      assert.equal(totals.cost, totals.unknown ? null : discounted / 20e6);
      assert.equal(totals.full, totals.unknown ? null : full / 1e6);
    }
  }
});

test('every delivered local receipt ends on an authorized save with passing independent project checks', () => {
  for (const block of data.blocks) for (const row of block.rows) {
    if (!row.finish) continue;
    const item = study.items.find(t => t.id === row.id);
    assert.equal(item.countsOnly, true);
    assert.equal(block.arm, 'optimized');
    const position = row.tools.length - 1;
    assert.deepEqual(row.tools.at(-1), ['write_file', row.charges.length, true]);
    assert.deepEqual(row.host.slice(-2), [['suite', position, item.report === 'focus' ? 8 : 57], ['regression', position, 4]]);
  }
});

test('the README, full report and downloadable CSV match the aggregate data', async () => {
  const readme = await source('README.md');
  assert.ok(readme.includes(summary(results)));
  assert.ok(readme.includes(breakdown(results)));
  assert.ok((await source('../../../README.md')).includes(summary(results)));
  assert.equal(await source('../../../docs/reporter/aftersave.csv'), csv(results));
  const records = csv(results).trimEnd().split('\n');
  assert.equal(records.length, 121);
  for (const record of records) assert.equal(record.split(',').length, records[0].split(',').length);
});

test('each browser selection agrees with the corresponding cost per success and bar totals', () => {
  for (const r of results) for (const key of ['cost', 'full']) {
    const { metrics, savings: value } = page.compare(r, key);
    assert.equal(value, savings(r, key));
    for (const [i, arm] of [r.baseline, r.optimized].entries()) {
      assert.deepEqual(metrics.map(m => m.tracks[i].value), [arm.passes, arm.tokens,
        arm[key] !== null && arm.passes ? arm[key] / arm.passes : null]);
      assert.ok(metrics.every(m => m.tracks[i].value <= m.max));
    }
    if (r.threshold) {
      assert.ok(value >= 0.3 - 1e-12 && !r.unsafe && !r.interrupted && !r.lost && !r.lostFixes && r.optimized.finishes);
      if (!r.repeat) assert.ok(results.filter(t => t.group === r.group && t.agent === r.agent).every(t => t.threshold));
    }
  }
});
