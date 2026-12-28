import test from 'node:test';
import assert from 'node:assert/strict';
import { protocol, source } from '../eval/agent/ceiling/run.mjs';
import { summarize, validate } from '../eval/agent/ceiling/report.mjs';

const study = await protocol();
const data = JSON.parse(await source('evidence.json'));
const reports = summarize(study, data);
const pooled = reports.filter(r => !r.repeat && r.language === 'all');
const totals = pooled.filter(r => r.task === 'all');

test('all 192 calls and retried tasks count exactly once for the applicable agent and arm', () => {
  const rows = validate(study, data);
  assert.equal(rows.length, 144);
  assert.equal(rows.flatMap(t => t.calls).length, 192);
  assert.ok(rows.every(t => t.calls.length === (t.language === 'sw' ? 2 : 1)));
  assert.deepEqual(totals.map(r => [r.baseline.tokens, r.optimized.tokens, r.baseline.output, r.optimized.output]),
    [[236052,235302,1128,378], [78626,77682,1328,384]]);
  assert.deepEqual(totals.map(r => [r.savings, r.fullSavings].map(n => (n * 100).toFixed(2))),
    [['7.47','1.25'], ['10.43','4.57']]);
  assert.deepEqual(totals.map(({ baseline }) =>
    (100 * baseline.output * study.plan.rates.output / 1e6 / baseline.spend).toFixed(2)), ['11.24','14.68']);
  for (const r of totals) for (const arm of ['baseline','optimized']) {
    const a = r[arm];
    assert.deepEqual([a.attempts,a.first,a.success,a.retries,a.recovered,a.retryWrongValue,a.calls], [36,24,28,12,4,8,48]);
    const charges = rows.filter(t => t.agent === r.agent && t.arm === arm).flatMap(t => t.calls.map(c => c.charge));
    const cost = charges.reduce((sum, c) => sum + c.input + c.cacheRead / 10 + c.cacheWrite * 1.25 + c.output * 4, 0);
    assert.ok(Math.abs(a.perSuccess - cost / 28e6) < 1e-12);
    assert.equal(a.tokens, pooled.filter(w => w.agent === r.agent && w.task !== 'all').reduce((n,w) => n + w[arm].tokens,0));
  }
  assert.ok(reports.every(r => !r.target && !r.stretch && !r.firstGained && !r.firstLost && !r.gained && !r.lost));
});

test('zero successes remain undefined with failures charged, even on valid wrong retries', () => {
  const changed = structuredClone(data);
  for (const block of changed.filter(b => b.arm === 'optimized')) for (const t of block.trials) {
    if (t.language === 'sw') t.calls[1].pass = false;
  }
  const groups = summarize(study, changed).filter(r => r.language === 'sw');
  assert.ok(groups.every(r => r.savings === null && r.fullSavings === null && r.inconclusive &&
    r.optimized.perSuccess === null && r.optimized.spend > 0 && !r.target));
});

test('reject missing retries, invalid call counts, extra fields and unpriced or capped passes', () => {
  for (const edit of [
    rows => rows.pop(),
    rows => rows[0].calls.push(rows[0].calls[0]),
    rows => rows.find(t => t.calls.length === 2).calls.pop(),
    rows => { rows[0].calls[0].answer = 'private'; },
    rows => { rows[0].calls[0].charge.cacheRead = -1; },
    rows => { rows[0].calls[0].charge.output = 128; },
    rows => { rows[0].calls[0].format = 'none'; },
    rows => { delete rows[0].calls[0].charge.input; },
  ]) {
    const changed = structuredClone(data);
    edit(changed[0].trials);
    assert.throws(() => validate(study, changed));
  }
});
