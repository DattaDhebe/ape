import assert from 'node:assert/strict';
import test from 'node:test';
import { protocol } from '../eval/agent/two-checks/run.mjs';
import { record, trial, verify } from '../eval/agent/two-checks/report.mjs';
import * as account from '../eval/agent/two-checks/account.mjs';
import { testLine } from '../profiles/verified-save.mjs';

const study = await protocol();
const [repair, , , afterOnly] = study.items;
const control = study.items.find(t => t.workload === 'classification' && !t.inline);
const read = { tool: 'read_file', target: true, ok: true, bytes: 90, at: 1 };
const save = { tool: 'write_file', ok: true, bytes: 6, at: 2 };
const calls = Array.from({ length: 4 }, () => ({ input: 100, output: 10, cacheRead: 0, cacheWrite: 0, extraCost: 0 }));

function attached(via, at, passes) {
  const counts = { total: 8, passed: passes, failed: 8 - passes, skipped: 0, cancelled: 0, todo: 0 };
  const bytes = Buffer.byteLength('\n' + testLine(counts, via === 'read' ? 'current' : 'after'));
  return { tool: 'check', via, at, passes, bytes, ok: passes === 8, received: true, receivedAt: at + 1 };
}

const before = attached('read', 1, 7);
const after = attached('save', 2, 8);
const manualStart = { tool: 'check', ok: false, bytes: 500, passes: 7, at: 1, received: true, receivedAt: 2 };
const manualEnd = { tool: 'check', ok: true, bytes: 400, passes: 8, at: 3, received: true, receivedAt: 4 };
const optimized = [read, before, save, after];
const baseline = [manualStart, save, manualEnd];

function project(tools, { arm = 'optimized', item = repair, grade = true, ...fields } = {}) {
  return trial({ id: item.id, status: 'complete', tools, calls, consulted: false,
    publicPassed: true, executable: true, empty: false, grade, ...fields }, item, arm, true);
}

test('the frozen study pairs all projects and assigns starting checks only to odd repairs', () => {
  assert.equal(study.blocks.length, 8);
  assert.equal(study.items.length, 18);
  const ids = study.items.map(t => t.id);
  const order = study.blocks[0].schedule.map(t => t.id);
  assert.deepEqual(new Set(order), new Set(ids));
  for (const { schedule, repeat } of study.blocks) {
    assert.deepEqual(schedule.map(t => t.id), repeat === 1 ? order : order.toReversed());
  }
  for (const t of study.items.filter(t => t.file)) {
    assert.equal(/\bbefore\b/i.test(t.request), /[135]$/.test(t.id));
    assert.match(t.request, /\bsave\b.*\btests\b.*\bafter\b/i);
  }
});

test('a manual run replaces the read check and a rejected write leaves the first save check due', () => {
  assert.equal(project(optimized).grade, true);
  assert.equal(project(baseline, { arm: 'baseline' }).grade, true);
  const rejected = { ...save, ok: false, bytes: 20 };
  assert.equal(project([manualStart, read, rejected, save, after]).grade, true);
  assert.equal(project([read, before, read, rejected, save, after]).grade, true);
  assert.equal(project([save, after, { ...read, at: 3 }], { item: afterOnly }).grade, true);
  assert.throws(() => project([manualStart, ...optimized]), /Unexpected automatic test/);
  assert.throws(() => project([read, before, read, before, save, after]), /Unexpected automatic test/);
  assert.throws(() => project(optimized, { arm: 'baseline' }), /Unexpected automatic test/);
});

test('only a failure delivered by the call proposing the first save earns starting credit', () => {
  for (const tools of [
    [read, before, { ...save, at: 1 }, attached('save', 1, 8)],
    [read, { ...before, receivedAt: 3 }, save, after],
    [read, { ...before, received: false, receivedAt: null }, save, after],
    [manualStart, { ...save, at: 1 }, attached('save', 1, 8)],
    [{ ...manualStart, receivedAt: 3 }, save, after],
  ]) {
    assert.equal(project(tools, { grade: false }).grade, false);
    assert.throws(() => project(tools), /Invalid verified fix/);
    assert.equal(project(tools, { item: afterOnly }).grade, true);
  }
});

test('a later save needs a fresh manual pass and an unseen pass never verifies a fix', () => {
  const again = { ...save, at: 3 };
  for (const tools of [[...optimized, again], [read, before, save, { ...after, received: false, receivedAt: null }]]) {
    assert.equal(project(tools, { grade: false }).grade, false);
    assert.throws(() => project(tools), /Invalid verified fix/);
  }
  assert.equal(project([read, before, save, attached('save', 2, 7), again, manualEnd]).grade, true);
  assert.throws(() => project([...optimized, again, attached('save', 3, 8)]), /Unexpected automatic test/);
  assert.throws(() => project([...optimized, { ...manualEnd, ok: false, passes: 7 }]), /final public check/);
});

test('both attachments must match the triggering operation, turn, count and exact byte length', () => {
  assert.throws(() => project([read]), /Missing automatic test/);
  assert.throws(() => project([read, before, save]), /Missing automatic test/);
  assert.throws(() => project([read, attached('read', 1, 8), save, after]), /Incorrect initial result/);
  for (const i of [1, 3]) {
    const action = optimized[i];
    const { via, ...untagged } = action;
    for (const invalid of [untagged, { ...action, via: via === 'read' ? 'save' : 'read' },
      { ...action, bytes: action.bytes + 1 }, { ...action, at: action.at + 1 }]) {
      assert.throws(() => project(optimized.with(i, invalid)), /Incorrect automatic test/);
    }
    for (const receivedAt of [action.at, calls.length + 1, null]) {
      assert.throws(() => project(optimized.with(i, { ...action, receivedAt })), /Invalid test delivery turn/);
    }
  }
});

test('only file-dependent controls can claim source consultation on a later call', () => {
  const inline = study.items.find(t => t.inline);
  const lookup = { tool: 'search', ok: true, bytes: 120, at: 1 };
  const row = { status: 'complete', consulted: true, tools: [lookup], calls };
  const consult = (item, changes) => trial({ ...row, id: item.id, ...changes }, item, 'optimized', false);
  assert.equal(consult(control).consulted, true);
  assert.throws(() => consult(inline), /Invalid consultation/);
  assert.throws(() => consult(repair), /Invalid consultation/);
  assert.throws(() => consult(control, { calls: calls.slice(0, 1) }), /Invalid consultation/);
  assert.throws(() => consult(control, { tools: [lookup, before] }), /Unexpected automatic test/);
});

test('public success, hidden correctness, receipt timing and consultation are graded independently', async () => {
  // Exercise the full scorer with just two projects and no writing panel or client sessions.
  const items = [repair, control];
  const plan = { ...study.plan, workloads: items.map(t => t.workload) };
  const blocks = study.blocks.map(b => ({ ...b, schedule: items }));
  const subset = { ...study, items, plan, blocks };
  const lookup = { tool: 'read_file', at: 1, ok: true, bytes: 120 };
  const runs = blocks.map(({ agent, arm, repeat }) => {
    const changed = agent === 'codex' && arm === 'optimized';
    const onlyPublic = changed && repeat === 1;
    const late = changed && repeat === 2;
    const tools = arm === 'baseline' ? baseline : late
      ? [read, before, { ...save, at: 1 }, attached('save', 1, 8)] : optimized;
    return { trials: [
      { id: repair.id, status: 'complete', calls, tools, consulted: false,
        answer: onlyPublic ? repair.reference.replace('\\r', '') : repair.reference },
      { id: control.id, status: 'complete', calls, tools: onlyPublic ? [] : [lookup],
        consulted: !onlyPublic, answer: control.expected },
    ] };
  });
  const data = await record(subset, runs, []);
  assert.deepEqual(account.verify(subset, data), verify(subset, data));
  const contradictory = structuredClone(data);
  const broken = contradictory.blocks.find(b => b.agent === 'codex' && b.arm === 'optimized').trials[0];
  broken.tools[3] = attached('save', 2, 7);
  assert.throws(() => account.verify(subset, contradictory), /Contradictory last save/);
  const [first, second] = data.blocks.filter(b => b.agent === 'codex' && b.arm === 'optimized');
  const flags = t => [t.publicPassed, t.executable, t.grade, t.pass];
  assert.deepEqual(flags(first.trials[0]), [true, false, false, false]);
  assert.deepEqual(flags(second.trials[0]), [true, true, false, false]);
  assert.equal(second.trials[0].tools[1].received, true);
  assert.deepEqual(flags(first.trials[1]), [null, undefined, true, false]);
  assert.equal(second.trials[1].pass, true);
  for (const { codex, claude } of Object.values(verify(subset, data).results)) {
    assert.equal(codex.code.optimized.late, 1);
    assert.equal(codex.code.optimized.requestedEarly, 1);
    assert.equal(codex.code.byRepeat[1].inconclusive, true);
    assert.equal(codex.code.lost, 2);
    assert.equal(codex.classification.lost, 1);
    assert.equal(claude.code.optimized.needsAutomatic, 2);
    assert.equal(claude.code.baseline.strict, 2);
  }
  // The frozen second validator credits any nonempty read. It rejects a
  // correct but uncredited answer following a distractor read.
  first.trials[1].tools = [lookup];
  assert.throws(() => verify(subset, data), /Inconsistent workspace result/);
  const aggregate = account.verify(subset, data).results.observed.codex.classification.optimized;
  assert.equal(aggregate.first, 1);
  assert.equal(aggregate.bytes, 240);
  assert.equal(aggregate.consulted, 1);
  assert.equal(aggregate.modelReads, 2);
  first.trials[1].pass = true;
  assert.throws(() => account.verify(subset, data), /Inconsistent workspace result/);
  first.trials[1].pass = false;
  first.trials[1].tools = [];
  first.trials[1].pass = true;
  assert.throws(() => verify(subset, data), /Inconsistent workspace result/);
  first.trials[1].consulted = true;
  assert.throws(() => verify(subset, data), /Invalid source consultation/);
});

test('a real test report and a distractor read cost money but cannot replace the required source', async () => {
  const items = [control];
  const plan = { ...study.plan, workloads: ['classification'] };
  const blocks = study.blocks.map(b => ({ ...b, schedule: items }));
  const subset = { ...study, items, plan, blocks };
  const tools = [{ tool: 'read_file', at: 1, ok: true, bytes: 120 }, { ...manualEnd, passes: 55 }];
  const runs = blocks.map(() => ({ trials: [
    { id: control.id, status: 'complete', calls, tools, consulted: false, answer: control.expected },
  ] }));
  const data = await account.record(subset, runs, []);
  assert.deepEqual(data.blocks[0].trials[0].tools, tools);
  const row = account.verify(subset, data).results.observed.claude.classification.baseline;
  assert.equal(row.first, 0);
  assert.equal(row.manual, 2);
  assert.equal(row.toolFailures, 0);
  assert.equal(row.delivered, 2);
  assert.equal(row.calls, 8);
  assert.equal(row.bytes, 1040);
  assert.equal(row.costPerSuccess, null);
  assert.ok(row.variableCost > 0);
  const check = data.blocks[0].trials[0].tools[1];
  check.answer = 'excluded';
  assert.throws(() => account.verify(subset, data), /Invalid control check/);
  delete check.answer;
  check.passes = 54;
  assert.throws(() => account.verify(subset, data), /Invalid test results/);
});
