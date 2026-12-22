import assert from 'node:assert/strict';
import test from 'node:test';
import { blind } from '../eval/agent/report.mjs';
import { protocol } from '../eval/agent/paired/run.mjs';
import { record, verify } from '../eval/agent/paired/report.mjs';
import { testLine } from '../profiles/verified-save.mjs';

const study = await protocol();
const charge = { input: 1500, output: 50, cacheRead: 200, cacheWrite: 0, extraCost: 0 };
const write = { tool: 'write_file', ok: true, bytes: 6 };

test('the rejected language selector cannot select benchmark actions', () => {
  assert.deepEqual(study.selection.intent, {
    total: 52, controls: 32, abstained: 31, both: 0, after: 3, missed: 17, wrong: 1,
  });
  for (const agent of ['codex', 'claude']) {
    const [a, b, c, d] = study.blocks.filter(t => t.agent === agent);
    assert.deepEqual(a.schedule, b.schedule);
    assert.deepEqual(c.schedule, d.schedule);
    assert.deepEqual(a.schedule, [...c.schedule].reverse());
    assert.deepEqual([a.arm, b.arm], [d.arm, c.arm]);
    assert.notEqual(a.arm, b.arm);
  }
});

function report(via) {
  const passed = via === 'before' ? 7 : 8;
  const text = testLine({ total: 8, passed, failed: 8 - passed, skipped: 0, cancelled: 0, todo: 0 }, via);
  return { tool: 'check', via, ok: passed === 8, passes: passed, bytes: Buffer.byteLength('\n' + text), received: true };
}

test('actual host executions earn credit once, separate from manual-only passes', async () => {
  const runs = study.blocks.map(({ schedule, arm }) => ({ trials: schedule.map(({ id }) => {
    const item = study.items.find(t => t.id === id);
    const tools = [];
    let answer = item.file ? '' : item.workload === 'extraction' ? JSON.stringify(item.expected) : item.expected ?? 'sample';
    if (id === 'suite-code-01') {
      answer = item.reference;
      if (arm === 'optimized') tools.push(report('before'), write, report('after'));
      else tools.push(write);
    }
    return { id, status: 'complete', answer, tools, calls: [charge, charge] };
  }) }));
  const panel = blind(study.items, runs).map(t => ({ ...t, checks: '1111', votes: ['1111', '1111', '1111'] }));
  const data = await record(study, runs, panel);
  const { results } = verify(study, data);
  for (const band of Object.values(results)) for (const { code } of Object.values(band)) {
    assert.equal(code.baseline.first, 0);
    assert.equal(code.baseline.costPerSuccess, null);
    assert.equal(code.optimized.first, 2);
    assert.equal(code.optimized.strict, 0);
    assert.equal(code.optimized.seen, 4);
    assert.equal(code.optimized.calls, 24);
    assert.equal(code.optimized.manual, 0);
    assert.equal(code.savings, null);
    assert.equal(code.meetsTarget, false);
  }
  for (const mutate of [
    a => a.shift(), a => a.pop(), a => a.reverse(), a => a.push(report('after')),
    a => { a[0].received = false; }, a => { a[0].log = 'private'; },
    a => { a[2].via = 'before'; }, a => { a[2].bytes++; },
    a => { a[1].bytes++; }, a => { a[2].passes--; },
  ]) {
    const copy = structuredClone(data);
    mutate(copy.blocks[1].trials.find(t => t.id === 'suite-code-01').tools);
    assert.throws(() => verify(study, copy));
  }
});
