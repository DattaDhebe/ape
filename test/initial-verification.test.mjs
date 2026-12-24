import assert from 'node:assert/strict';
import test from 'node:test';
import { protocol } from '../eval/agent/initial/run.mjs';
import { trial } from '../eval/agent/initial/report.mjs';
import { verifiedFix } from '../eval/agent/suite/report.mjs';
import { testLine } from '../profiles/verified-save.mjs';

const study = await protocol();
const item = study.items[0];
const counts = { total: 8, passed: 7, failed: 1, cancelled: 0, todo: 0, skipped: 0 };
const read = { tool: 'read_file', at: 1, bytes: 100, target: true, ok: true };
const before = { tool: 'check', via: 'read', at: 1, receivedAt: 2, received: true,
  bytes: Buffer.byteLength('\n' + testLine(counts, 'current')), passes: 7, ok: false };
const save = { tool: 'write_file', at: 2, ok: true, bytes: 6 };
const after = { tool: 'check', at: 3, received: true, receivedAt: 4, bytes: 150, passes: 8, ok: true };
const row = (tools, arm = 'optimized') => trial({ id: item.id, status: 'complete', executable: true, publicPassed: true,
  tools, calls: [1, 2, 3, 4].map(output => ({ output })) }, item, arm, true);

test('the initial check comparison keeps both repeats, workloads, 200 uses and pre-edit requirements fixed', () => {
  assert.equal(study.plan.uses, 200);
  assert.equal(study.items.length, 18);
  assert.equal(study.blocks.length, 8);
  for (const block of study.blocks) {
    assert.equal(new Set(block.schedule.map(t => t.id)).size, 18);
    assert.ok(study.items.every(t => block.schedule.some(s => s.id === t.id && s.request === t.request)));
  }
  for (const t of study.items.filter(t => t.file)) {
    assert.equal(/\bbefore editing\b/i.test(t.request), /[135]$/.test(t.id));
    assert.match(t.request, /\bsave\b/i);
  }
});

test('counts must reach the model before the first edit and a later manual result must verify the last save', () => {
  assert.ok(verifiedFix(row([read, before, save, after])));
  assert.ok(!verifiedFix(row([read, { ...before, receivedAt: 3 }, save, after])));
  assert.ok(!verifiedFix(row([read, before, { ...save, at: 1 }, after])));
  assert.ok(!verifiedFix(row([read, before, save])));
  assert.ok(!verifiedFix(row([read, before, save, after, { ...save, at: 4 }])));
  const { via, ...manual } = before;
  for (const arm of ['optimized', 'baseline']) assert.ok(verifiedFix(row([manual, read, save, after], arm)));
  assert.ok(!verifiedFix(row([read, save, after], 'baseline')));
});

test('require the right receipt at most once, suppress it after a manual run or save, reject extra tests', () => {
  for (const actions of [[read], [read, save], [read, { ...before, bytes: 0 }], [read, { ...before, passes: 8 }],
    [read, { ...before, receivedAt: 1 }], [read, before, read, before],
    [save, { ...read, at: 2 }, before], [read, before, save, { ...after, via: 'save' }]]) {
    assert.throws(() => row(actions));
  }
  assert.throws(() => row([read, before, save, after], 'baseline'));
  assert.throws(() => row([read, before, save, { ...after, ok: false, passes: 7 }]));
});
