import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { readText } from '../eval/run.mjs';
import { markdown, timing } from '../eval/agent/nearby/timing.mjs';

const script = new URL('../eval/agent/nearby/timing.mjs', import.meta.url);
const evidence = JSON.parse(await readText(new URL('evidence.json', script)));
const report = await timing(evidence);
const { codex, claude } = report.groups;

test('every start counts toward delivery, with session grades separate from public receipts', () => {
  for (const client of [codex, claude]) {
    for (const group of Object.values(client)) {
      assert.equal(group.starts, group.delivered + group.failures);
      assert.equal(group.starts, group.statuses.unmetered + group.all.attempts);
      assert.equal(group.all.attempts, group.saved + group.noSave.attempts);
      assert.equal(group.saved, group.failedGrade + group.working);
    }
  }
  assert.deepEqual([codex.baseline.statuses.unmetered, codex.nearby.statuses.unmetered], [0, 1]);
  assert.deepEqual([claude.baseline.statuses.unmetered, claude.nearby.statuses.unmetered], [3, 4]);
  assert.deepEqual([codex.both.failures, codex.both.saved, codex.both.failedGrade], [32, 6, 6]);
  for (const arm of [claude.baseline, claude.nearby]) {
    assert.deepEqual([arm.working, arm.verified, arm.workingWithoutReceipt, arm.delivered, arm.failures], [4, 3, 1, 3, 13]);
  }
  assert.equal(claude.nearby.hinted, 9);
});

test('no-save shares use whole metered sessions and both frozen cache prices', async () => {
  const { all, noSave, share, fullShare } = codex.both;
  assert.deepEqual([noSave.attempts, all.attempts, noSave.calls, all.calls], [25, 31, 150, 191]);
  assert.deepEqual([noSave.tokens, all.tokens], [1112508, 1405226]);
  assert.deepEqual([noSave.cost, all.cost, noSave.fullCost, all.fullCost].map(n => n.toFixed(7)),
    ['0.2788554', '0.3393437', '1.2238410', '1.5288890']);
  assert.equal(share, noSave.cost / all.cost);
  assert.equal(fullShare, noSave.fullCost / all.fullCost);
  assert.equal(claude.both.noSave.attempts, 6);
  assert.equal(claude.both.all.calls, 164);
  const copy = structuredClone(evidence);
  for (const row of copy.rows.filter(r => r.status === 'unmetered')) row.calls[0].input++;
  assert.deepEqual(await timing(copy), report);
});

test('only a completed no-save session ending exactly at the configured ceiling counts', async () => {
  assert.deepEqual([codex.both.statuses.complete, codex.both.completeNoSave, codex.both.atCeiling], [20, 18, 10]);
  assert.deepEqual([codex.baseline.atCeiling, codex.nearby.atCeiling, claude.both.atCeiling], [4, 6, 0]);
  const copy = structuredClone(evidence);
  for (const row of copy.rows.filter(r => r.agent === 'codex')) {
    row.calls[0].output = report.output;
    row.calls.at(-1).output = row.status === 'complete' && !row.edits ? report.output - 1 : report.output;
  }
  const updated = (await timing(copy)).groups.codex.both;
  assert.equal(updated.atCeiling, 0);
  assert.deepEqual(updated.statuses, codex.both.statuses);
});

test('unknown session outcomes cannot contribute zeroes to a no-save share', async () => {
  const copy = structuredClone(evidence);
  for (const row of copy.rows) row.status = 'unmetered';
  const result = await timing(copy);
  assert.equal(result.groups.claude.both.failures, 32);
  assert.equal(result.groups.claude.both.noSave.attempts, 0);
  assert.equal(result.groups.claude.both.share, null);
  assert.equal(result.groups.claude.both.fullShare, null);
  assert.doesNotMatch(markdown(result), /NaN|Infinity|\$0\.0000000/);
});

test('the CLI reproduces Markdown from public evidence and rejects extra data', async () => {
  const output = execFileSync(process.execPath, [fileURLToPath(script)], { encoding: 'utf8', windowsHide: true });
  assert.equal(output, markdown(report));
  assert.match(output, /\| Codex \| both \| 150\/191 .*82\.2% .*\$1\.2238410 .*80\.0%/);
  assert.match(output, /no first-save timestamp or call index/);
  assert.match(output, /cannot establish truncation/);
  const copy = structuredClone(evidence);
  copy.rows[0].reply = 'unexpected';
  await assert.rejects(timing(copy), /Invalid trial/);
  await assert.rejects(timing({ ...evidence, planHash: 'changed' }));
});
