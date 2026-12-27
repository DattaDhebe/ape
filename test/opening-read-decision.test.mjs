import assert from 'node:assert/strict';
import test from 'node:test';
import { targetFor } from '../eval/agent/listing/policy.mjs';
import { decision } from '../eval/agent/opening-read/decision.mjs';
import { select } from '../eval/agent/opening-read/dispatch.mjs';
import { verify } from '../eval/agent/opening-read/report.mjs';
import { protocol } from '../eval/agent/opening-read/run.mjs';

const frozen = await protocol();
const receipt = receivedAt => ({ received: true, receivedAt });

// Simulate perfect grades and favorable prices even on untouched requests.
function trial(item, arm) {
  const { id, files, request, file, inline, rubric } = item;
  const tools = [];
  const host = arm === 'optimized' && select(request, files);
  if (host) tools.push({ tool: 'read_file', at: 0, source: true, ok: true,
    bytes: Buffer.byteLength(files[host.path]), ...receipt(1) });
  const calls = Array.from({ length: file ? 4 : 2 }, () => ({
    input: arm === 'optimized' ? 1100 : 3500, output: 20, cacheRead: 0, cacheWrite: 0, extraCost: 0,
  }));
  const row = { id, status: 'complete', tools, calls, empty: false, grade: true, pass: true, publicPassed: null };
  if (file) {
    const total = item.report === 'focus' ? 8 : 57;
    tools.push(
      { tool: 'check', at: 1, ok: false, bytes: 25, passes: total - 1, ...receipt(2) },
      { tool: 'write_file', at: 2, ok: true, bytes: 6 },
      { tool: 'check', at: 3, ok: true, bytes: 25, passes: total, ...receipt(4) },
    );
    row.publicPassed = row.executable = true;
  } else if (!inline) {
    tools.push({ tool: 'search', at: 1, source: true, ok: true, bytes: 25, ...receipt(2) });
  }
  if (rubric) row.review = Number(id.slice(-1)) - 1;
  return row;
}

function evidence({ plan, planSha256, items, blocks }) {
  return {
    blocks: blocks.map(({ agent, arm, repeat, schedule }) => ({
      agent, arm, repeat, planSha256, version: plan.agents[agent], modelDigest: plan.runtime.digest,
      toolsHash: plan.toolHashes[agent], trials: schedule.map(({ id }) => trial(items.find(t => t.id === id), arm)),
    })),
    reviews: Array.from({ length: 3 }, () => Array(3).fill('1111')),
  };
}

test('good scores and all receipts cannot compensate for a workload with no selection', () => {
  assert.equal(frozen.planSha256, '7e40507273456040202b1b504f8e7e2ed7803fd3e4da7d8196f3f70399e42d47');
  const data = evidence(frozen);
  assert.equal(verify(frozen, data).release, true);
  const result = decision(frozen, data);
  assert.deepEqual(result.coverage, {
    code: { eligible: 3, selected: 2 }, extraction: { eligible: 2, selected: 1 },
    classification: { eligible: 2, selected: 1 }, writing: { eligible: 2, selected: 0 },
  });
  assert.deepEqual(result.receipts.codex, { expected: 8, confirmed: 8 });
  assert.deepEqual(result.qualifies, { codex: false, claude: false });
  assert.equal(result.release, false);
});

test('every selected file must reach the first paid call in both repeats on each client', () => {
  // Supply a synthetic writing directive in memory to isolate the receipt gate.
  const study = structuredClone(frozen);
  const item = study.items.find(t => t.id === 'suite-writing-02');
  item.request = 'Read ' + targetFor(item);
  for (const b of study.blocks) b.schedule.find(t => t.id === item.id).request = item.request;
  study.screen.selected++;
  const data = evidence(study);
  assert.equal(decision(study, data).release, true);
  const block = data.blocks.find(b => b.agent === 'claude' && b.arm === 'optimized' && b.repeat === 2);
  const read = block.trials.find(t => t.id === item.id).tools[0];
  for (const state of [{ received: false, receivedAt: null }, receipt(2)]) {
    Object.assign(read, state);
    assert.equal(verify(study, data).release, true);
    const result = decision(study, data);
    assert.deepEqual(result.receipts.claude, { expected: 10, confirmed: 9 });
    assert.deepEqual(result.qualifies, { codex: true, claude: false });
    assert.equal(result.change.qualifies.claude, false);
    assert.equal(result.release, false);
  }
  Object.assign(read, receipt(1));
  study.screen.falseSelections = 1;
  assert.equal(decision(study, data).release, false);
  read.bytes++;
  assert.throws(() => decision(study, data), /invalid initial read/);
});
