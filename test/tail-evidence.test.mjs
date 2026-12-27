import assert from 'node:assert/strict';
import test from 'node:test';
import tail from '../docs/tail/check.js';
import { sha256 } from '../eval/run.mjs';
import { published, source } from '../eval/agent/tail/run.mjs';
import { form, record, verify } from '../eval/agent/tail/score.mjs';

const { study, data, results, qualified } = await published();
const close = (x, y) => assert.ok(Number.isFinite(x) && Math.abs(x - y) < 1e-12);

test('the pinned tail study matches ten string topics and retains all fourteen control failures', async () => {
  assert.equal(study.hash, '02e041337fd638713fd4ffc7c5afd75342ea7ec2eef992f60257bbf0fa28b313');
  assert.equal(sha256(await source('evidence.json')), '6803ccd239eea478e0187ae5a85adca6bda64569ca4b36e01ee1c56291b9ce1b');
  assert.deepEqual(study.screen, { selected: 10, wrong: 0, falseSelections: 14 });
  const selected = study.items.filter(t => tail.select(t.request) === t.workload);
  assert.deepEqual(selected.map(t => t.id).sort(), ['classification-02', 'classification-04', 'code-01',
    'code-02', 'code-03', 'code-04', 'extraction-01', 'extraction-02', 'extraction-03', 'writing-02']);
  assert.deepEqual(study.controls.flatMap((t, i) => typeof tail.select(t.request) === 'string' ? [i + 1] : []),
    [1, 4, 6, 8, 9, 12, 14, 15, 20, 21, 22, 25, 34, 36]);
  assert.deepEqual(qualified, { codex: false, claude: false });
  assert.deepEqual(verify(study, { ...data, rows: [...data.rows].reverse() }), results);
});

test('all 30 views count the 128 single calls, including failures and zero-pass groups', () => {
  assert.equal(data.rows.length, 128);
  assert.equal(results.length, 30);
  const clients = results.filter(r => r.workload === 'all' && r.repeat === 'all');
  assert.deepEqual(clients.map(r => [r.agent, r.baseline.first, r.optimized.first, r.gained, r.lost]),
    [['codex', 6, 8, 5, 3], ['claude', 7, 12, 6, 1]]);
  assert.ok(clients.every(r => r.savings > 0.3 && r.fullSavings > 0.3 && !r.meetsTarget));
  for (const r of results) {
    for (const arm of ['baseline', 'optimized']) {
      const calls = data.rows.filter(t => t.agent === r.agent && t.arm === arm &&
        (r.workload === 'all' || t.id.startsWith(r.workload + '-')) &&
        (r.repeat === 'all' || t.repeat === r.repeat)).flatMap(t => t.calls);
      const s = r[arm], passes = calls.filter(c => c.pass).length;
      assert.deepEqual([s.attempts, s.calls, s.first, s.success], [calls.length, calls.length, passes, passes]);
      assert.equal(s.tokens, calls.reduce((n, c) => n + c.input + c.output + c.cacheRead + c.cacheWrite, 0));
      for (const [price, spend, unit] of [[0.1, s.spend, s.costPerSuccess], [1, s.fullSpend, s.fullCostPerSuccess]]) {
        const total = calls.reduce((n, c) => n + c.input + price * c.cacheRead + 4 * c.output, 0) / 1e6;
        close(spend, total);
        if (passes) close(unit, total / passes);
        else assert.deepEqual([unit, r.savings, r.fullSavings, r.meetsTarget], [null, null, null, false]);
      }
    }
    if (r.baseline.success && r.optimized.success) {
      close(r.savings, 1 - r.optimized.costPerSuccess / r.baseline.costPerSuccess);
      close(r.fullSavings, 1 - r.optimized.fullCostPerSuccess / r.baseline.fullCostPerSuccess);
    }
  }
});

test('public verification rejects changed pairs, charges, grades, edits, retries and free text', () => {
  for (const change of [
    d => d.hash = '0'.repeat(64), d => d.rows.pop(), d => d.rows[0] = d.rows[1],
    d => d.rows.find(r => r.selected).selected = null, d => d.rows[0].selected = 'code',
    d => d.rows[0].success = !d.rows[0].first, d => d.rows[0].changed = true,
    d => d.rows[0].calls.push(d.rows[0].calls[0]), d => d.rows[0].calls[0].answer = 'leak',
    d => d.rows[0].calls[0].pass = !d.rows[0].first, d => d.reviews[0].votes[0] = '111',
    d => d.reviews.push(d.reviews[0]), d => d.reviews[0].answer = 'leak',
    d => d.reviews[d.rows.find(r => r.first && r.id.startsWith('writing-')).calls[0].review].words = 0,
  ]) {
    const copy = structuredClone(data);
    change(copy);
    assert.throws(() => verify(study, copy));
  }
  for (const patch of [{ input: -1 }, { input: study.plan.context }, { cacheRead: 0.5 }, { output: 0 },
    { extraCost: 1 }, { cacheWrite: 1 }]) {
    const copy = structuredClone(data);
    Object.assign(copy.rows[0].calls[0], patch);
    assert.throws(() => verify(study, copy));
  }
});

test('synthetic replay requires exact label case and refuses changes before blind grading', async () => {
  const ledger = data.rows.map(({ agent, arm, repeat, id, selected, calls: [usage] }) => {
    const { workload, expected } = study.items.find(t => t.id === id);
    const label = workload === 'classification' ? expected : '';
    const wrong = label === label.toUpperCase() ? label.toLowerCase() : label.toUpperCase();
    const answer = arm === 'baseline' ? ' ' + label + ' ' : wrong;
    return { agent, arm, repeat, id, selected, calls: [{ ...usage, answer, delivered: answer }] };
  });
  const replay = await record(study, ledger, [[], [], []]);
  for (const row of replay.rows) assert.equal(row.first, row.id.startsWith('classification-') && row.arm === 'baseline');
  const [call] = ledger[0].calls;
  assert.throws(() => form(study, [{ ...ledger[0], calls: [call, call] }]));
  call.delivered = 'edited';
  assert.throws(() => form(study, ledger));
});

test('one failed price in one round vetoes the workload and client even with high pooled savings', () => {
  const copy = structuredClone(data);
  copy.reviews = study.items.filter(t => t.workload === 'writing').map(t =>
    ({ id: t.id, words: t.lo, votes: ['1111', '1111', '0000'] }));
  for (const row of copy.rows) {
    const index = copy.reviews.findIndex(r => r.id === row.id);
    row.first = row.success = true;
    row.calls = [{ input: row.arm === 'baseline' ? 800 : 500, output: 50, cacheRead: 0, cacheWrite: 0,
      extraCost: 0, pass: true, review: index < 0 ? null : index }];
  }
  assert.ok(verify(study, copy).every(r => r.meetsTarget && r.savings === 0.3));
  for (const r of copy.rows.filter(t => t.agent === 'codex' && t.arm === 'optimized' && t.id.startsWith('code-'))) {
    Object.assign(r.calls[0], r.repeat === 1 ? { input: 400, cacheRead: 101 } : { input: 300 });
  }
  const scores = verify(study, copy);
  const first = scores.find(r => r.agent === 'codex' && r.workload === 'code' && r.repeat === 1);
  assert.ok(first.savings > 0.3 && first.fullSavings < 0.3 && !first.meetsTarget);
  for (const r of scores.filter(t => t.agent === 'codex' && t.repeat === 'all' && ['code', 'all'].includes(t.workload))) {
    assert.ok(r.savings > 0.3 && r.fullSavings > 0.3 && !r.meetsTarget);
  }
  assert.ok(scores.filter(t => t.agent === 'claude').every(r => r.meetsTarget));
});
