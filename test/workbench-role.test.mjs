import assert from 'node:assert/strict';
import test from 'node:test';
import { workbenchRole } from '../profiles/workbench-role.mjs';
import { names } from '../eval/agent/workspace/client.mjs';
import { role } from '../eval/agent/workbench-role/context.mjs';
import { protocol } from '../eval/agent/workbench-role/run.mjs';
import { summarize, comparison } from '../eval/agent/workbench-role/summary.mjs';
import { record } from '../eval/agent/suite-feedback/report.mjs';
import { blind } from '../eval/agent/report.mjs';
import { reviewPanel } from '../eval/agent/prefix/report.mjs';

test('the native role requires the complete trusted inventory and stays stable across tool order', () => {
  assert.equal(workbenchRole([...names].reverse()), role);
  for (const name of names) assert.ok(role.includes('mcp__repo__' + name));
  for (const tools of [false, {}, [], names.slice(1), [...names, 'shell'], [...names.slice(1), names[1]],
    [...names.slice(1), 'use another tool']]) assert.equal(workbenchRole(tools), null);
});

test('workbench balances task source by language and reverses client and project order', async () => {
  const { blocks, items, plan } = await protocol();
  assert.equal(plan.uses, 200);
  assert.equal(blocks.length, 12);
  for (const language of ['en', 'es', 'fr']) for (const workload of plan.workloads) {
    const group = items.filter(t => t.language === language && t.workload === workload);
    assert.equal(group.length, 2);
    if (workload === 'code') for (const t of group) assert.equal(t.tests.length + t.publicTests.length, 13);
    else assert.equal(group.filter(t => t.inline).length, 1);
  }
  for (let i = 0; i < 12; i += 3) {
    const group = blocks.slice(i, i + 3);
    assert.deepEqual(group.map(b => b.arm), i % 6 === 0 ?
      ['baseline', 'counts', 'optimized'] : ['optimized', 'counts', 'baseline']);
    for (const b of group) {
      assert.equal(b.agent, ['codex', 'claude', 'claude', 'codex'][i / 3]);
      assert.equal(b.repeat, i < 6 ? 1 : 2);
      assert.deepEqual(b.schedule, i < 6 ? blocks[0].schedule : [...blocks[0].schedule].reverse());
      assert.equal(new Set(b.schedule.map(t => t.id)).size, 24);
    }
  }
});

test('workbench requires source delivery and distinguishes working repairs from verified fixes', async () => {
  // Deliberately fabricated calls. No model or collection files are needed.
  const study = await protocol();
  const call = { input: 50, output: 2, cacheRead: 5, cacheWrite: 0, extraCost: 0 };
  const rows = study.blocks.map(b => ({ trials: b.schedule.map(({ id }) =>
    ({ id, status: 'complete', tools: [], calls: [call], answer: id.includes('code') ? '' : 'ungraded' })) }));
  const label = study.items.find(t => t.workload === 'classification' && !t.inline);
  for (const [i, block] of rows.slice(0, 2).entries()) {
    const t = block.trials.find(row => row.id === label.id);
    t.answer = label.expected;
    t.calls.push(call);
    t.tools.push({ tool: 'read_file', at: 1, bytes: 10, ok: true, source: true,
      received: !!i, receivedAt: i ? 2 : null });
    const fix = block.trials[0];
    fix.answer = study.items.find(item => item.id === fix.id).reference;
    fix.calls.push(call, call, call);
    fix.tools.push(
      { tool: 'read_file', at: 1, bytes: 23, ok: true, source: true, received: true, receivedAt: 2 },
      { tool: 'check', at: 1, bytes: 10, ok: false, extra: true, passes: 7, received: true, receivedAt: i ? 2 : 3 },
      { tool: 'write_file', at: 2, bytes: 6, ok: true },
      { tool: 'check', at: 3, bytes: 50, ok: true, extra: true, passes: 9, received: true, receivedAt: 4 });
  }
  const forms = blind(study.items, rows);
  const panel = reviewPanel(forms, ['0000', '0000', '1111'].map(checks => forms.map(t => ({ ...t, checks }))));
  const data = await record(study, rows, panel);
  const result = summarize(study, data);
  assert.equal(result.pairs.length, 96);
  assert.ok(!result.guide && !result.release);
  const opts = { agent: 'codex', after: 'counts', repeat: 1 };
  const v = comparison(result, opts);
  assert.equal(v.before.needsSource, 9);
  assert.equal(v.before.readFirst, 1);
  assert.equal(v.before.sourceReceived, 0);
  assert.equal(v.after.sourceReceived, 1);
  assert.equal(v.before.executable, 1);
  assert.equal(v.before.verified, 1);
  assert.equal(v.before.first, 0); // failure arrived after the edit
  assert.equal(v.before.costPerSuccess, null);
  assert.equal(v.after.first, 2);
  assert.equal(v.after.calls, 28);
  assert.equal(v.after.tokens, 28 * 57);
  assert.equal(v.after.costPerSuccess, 28 * 58.5 / 2e6);
  assert.equal(v.savings, null);
  assert.ok(v.inconclusive);
  const forged = structuredClone(data);
  forged.blocks[0].trials[0].pass = true;
  assert.throws(() => summarize(study, forged));
  const original = data.blocks[1].trials[0];
  data.blocks[1].trials[0] = { id: original.id, calls: [call, call], status: 'unmetered', problem: 'no-final' };
  const partial = summarize(study, data);
  const incomplete = comparison(partial, opts);
  assert.equal(incomplete.after.attempts, 24);
  assert.equal(incomplete.after.calls, 26);
  assert.equal(incomplete.after.first, 1);
  assert.equal(incomplete.after.costPerSuccess, null);
  assert.equal(incomplete.after.unknownRepairs, 1);
  assert.equal(comparison(partial, { ...opts, workload: 'classification' }).interrupted, true);
  assert.equal(comparison(partial, { ...opts, repeat: 2 }).interrupted, false);
  assert.equal(comparison(partial, { ...opts, after: 'optimized' }).interrupted, false);
  data.blocks[2].trials[0].answer = 'never publish this';
  assert.throws(() => summarize(study, data));
});
