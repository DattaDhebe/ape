import assert from 'node:assert/strict';
import test from 'node:test';
import { readText } from '../eval/run.mjs';
import { artifacts } from '../eval/agent/nearby/report.mjs';
import { verifyRepairs } from '../eval/agent/nearby/grade.mjs';
import { summarize } from '../eval/agent/nearby/score.mjs';
import { protocol } from '../eval/agent/nearby/run.mjs';

const base = new URL('../eval/agent/nearby/', import.meta.url);
const read = file => readText(new URL(file, base));
const evidence = JSON.parse(await read('evidence.json'));

test('eight fresh fixtures fail on original sources and pass on their references', async () => {
  assert.equal(await verifyRepairs(), 8);
});

test('the native repair trial retains all 64 starts in the frozen block order', async () => {
  const { blocks, planHash } = await protocol();
  const expected = blocks.flatMap(b => b.schedule.map(item => [b.agent, b.repeat, b.arm, item.id]));
  assert.equal(evidence.planHash, planHash);
  assert.equal(expected.length, 64);
  assert.deepEqual(evidence.rows.map(r => [r.agent, r.repeat, r.arm, r.id]), expected);
  const summary = summarize(evidence.rows);
  for (const name of ['codex', 'claude']) {
    for (const setup of ['baseline', 'nearby']) {
      const rows = evidence.rows.filter(r => r.agent === name && r.arm === setup);
      const all = rows.flatMap(r => r.calls);
      const totals = summary[name].pooled[setup];
      assert.equal(totals.attempts, 16);
      assert.equal(totals.successes, rows.filter(r => r.status === 'complete' && r.working && r.verified).length);
      assert.equal(totals.calls, all.length);
      const tokens = all.reduce((n, call) => n + call.input + call.output + call.cacheRead + call.cacheWrite, 0);
      assert.equal(totals.tokens, tokens);
      if (!totals.successes || totals.statuses.unmetered) {
        assert.equal(totals.costPerSuccess, null);
        assert.equal(summary[name].pooled.savings, null);
      }
      if (setup === 'baseline') assert.equal(totals.hints, 0);
    }
  }
});

test('published tables and demo contain exactly the recomputed counters with no unrecognized fields', async () => {
  const files = await artifacts(evidence);
  assert.equal(files.size, 4);
  for (const [file, data] of files) assert.ok(await read(file) === data, 'Changed artifact ' + file);
  const copy = structuredClone(evidence);
  copy.rows[0].reply = 'private output';
  await assert.rejects(artifacts(copy), /Invalid trial/);
  const page = await read('../../../docs/reporter/nearby.html');
  assert.ok(page.includes('id="repairs"') && page.includes('href="native-repairs.csv"'));
  assert.ok(page.includes('native-repairs-data.js') && page.includes('native-repairs.js'));
});
