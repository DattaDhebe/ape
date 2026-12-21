import assert from 'node:assert/strict';
import test from 'node:test';
import { protocol, source } from '../eval/agent/onsave/run.mjs';
import { verify } from '../eval/agent/onsave/report.mjs';
import { ceiling, removable } from '../eval/agent/onsave/ceiling.mjs';
import { history, summarize } from '../eval/agent/onsave/retries.mjs';

const study = await protocol();
const data = JSON.parse(await source('evidence.json'));
const { results } = verify(study, data);
const close = (a, b) => assert.ok(Number.isFinite(a) && Math.abs(a - b) < 1e-11);

test('all published sessions and failures are priced exactly once at both input prices', () => {
  assert.equal(data.blocks.flatMap(b => b.trials).length, 160);
  for (const [price, band] of Object.entries(results)) {
    const unit = price === 'observed' ? study.plan.rates : { input: 1, cacheRead: 1, cacheWrite: 1, output: 4 };
    for (const [agent, groups] of Object.entries(band)) {
      for (const [name, group] of Object.entries(groups)) {
        for (const section of [group, ...group.byRepeat]) {
          for (const arm of ['baseline', 'optimized']) {
            const entries = data.blocks.filter(b => b.agent === agent && b.arm === arm &&
              (section === group || b.repeat === section.repeat)).flatMap(b => b.trials)
              .filter(row => row.id.startsWith('onsave-' + name + '-'));
            const paid = entries.flatMap(t => t.calls);
            const passed = entries.filter(t => t.status === 'complete' && t.grade).length;
            const spend = paid.reduce((sum, c) => sum + c.extraCost +
              (c.input * unit.input + c.cacheRead * unit.cacheRead + c.cacheWrite * unit.cacheWrite +
                c.output * unit.output) / 1e6, 0);
            const row = section[arm];
            assert.equal(row.calls, paid.length);
            assert.equal(row.attempts, entries.length);
            assert.equal(row.setup, 0);
            assert.equal(row.first, passed);
            assert.equal(row.success, passed);
            close(row.firstAccuracy, passed / entries.length);
            close(row.eventualAccuracy, passed / entries.length);
            close(row.variableCost, spend);
            if (passed && !entries.some(t => t.status === 'unmetered')) close(row.costPerSuccess, spend / passed);
            else assert.equal(row.costPerSuccess, null);
          }
          const before = section.baseline.costPerSuccess, after = section.optimized.costPerSuccess;
          if (before && after) close(section.savings, 1 - after / before);
          else assert.equal(section.savings, null);
        }
      }
    }
  }
});

test('only the final successful save or a later manual test can verify the final solution', () => {
  for (const { arm, trials } of data.blocks) {
    for (const trial of trials) {
      if (trial.status === 'unmetered') continue;
      const edits = trial.tools.filter(a => a.tool === 'write_file' && a.ok);
      const automatic = edits.filter(a => a.checked);
      assert.equal(automatic.length, arm === 'optimized' ? edits.length : 0);
      assert.equal(trial.shownAt !== null, automatic.some(a => a.received));
      if (!trial.id.includes('-code-')) continue;
      const last = edits.at(-1);
      const manual = last && trial.tools.slice(trial.tools.lastIndexOf(last) + 1).some(a => a.tool === 'check' && a.ok);
      const confirmed = manual || last?.checked === 'pass' && last.received;
      const required = ['1', '3', '5', '7'].includes(trial.id.at(-1));
      assert.equal(trial.pass, Boolean(trial.status === 'complete' && last && trial.executable && (!required || confirmed)));
    }
  }
});

test('recovery requires a later public pass after the qualifying sequence of successful writes', () => {
  const trace = (...events) => history({ tools: events.map(checked => ({
    tool: 'write_file', ok: checked !== 'rejected', checked,
  })) });
  assert.deepEqual(trace('pass', 'fail', 'rejected', 'fail'), { bucket: 'repeated', laterPass: false });
  assert.deepEqual(trace('fail', 'pass', 'fail', 'fail'), { bucket: 'repeated', laterPass: false });
  assert.deepEqual(trace('fail', 'fail', 'pass', 'fail'), { bucket: 'repeated', laterPass: true });
  assert.deepEqual(trace('fail', 'unavailable', 'fail', 'pass'), { bucket: 'isolated', laterPass: true });
  assert.deepEqual(trace('pass'), { bucket: 'none', laterPass: false });
  assert.deepEqual(history({ status: 'unmetered' }), { bucket: 'missing', laterPass: false });
  for (const [agent, { code }] of Object.entries(results.observed)) {
    const groups = summarize(data, code.rates).filter(r => r.agent === agent);
    const sum = key => groups.reduce((n, r) => n + r[key], 0);
    assert.equal(sum('sessions'), code.optimized.attempts);
    assert.equal(sum('completed'), code.optimized.first);
    assert.equal(sum('limited'), code.optimized.statuses.limit);
    assert.equal(sum('calls'), code.optimized.calls);
    close(sum('knownCost'), code.optimized.variableCost);
  }
});

test('retry ceilings keep the charged first edit and every call in sessions without a repeated failure', () => {
  const failures = data.blocks.filter(b => b.arm === 'optimized').flatMap(b => b.trials)
    .filter(t => history(t).bucket === 'repeated');
  assert.equal(failures.length, 15);
  for (const t of failures) {
    assert.equal(t.shownAt, 4);
    assert.deepEqual(removable(t), t.calls.slice(3));
    assert.throws(() => removable({ ...t, pass: true }));
    assert.throws(() => removable({ ...t, shownAt: null }));
  }
  assert.throws(() => removable({ status: 'unmetered' }));
  const rows = ceiling(study, data);
  assert.equal(rows.length, 12);
  for (const r of rows.filter(r => r.repeat === 'both')) {
    const { baseline, optimized } = results[r.price][r.agent].code;
    assert.equal(r.calls, r.agent === 'codex' ? 19 : 43);
    close(r.waived + r.retained, optimized.variableCost);
    close(r.floor, r.retained / optimized.first);
    close(r.best, 1 - r.floor / baseline.costPerSuccess);
    assert.ok(r.best < 0.30 && r.measured < 0);
    const parts = rows.filter(p => p.agent === r.agent && p.price === r.price && p.repeat !== 'both');
    close(r.waived, parts[0].waived + parts[1].waived);
  }
});
