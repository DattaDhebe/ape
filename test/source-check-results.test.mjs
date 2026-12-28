import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { build } from '../scripts/export-source-check.mjs';
import * as one from '../eval/agent/approved/screen.mjs';
import * as two from '../eval/agent/reading/screen.mjs';
import { receipts } from '../eval/agent/reading/receipts.mjs';
import { sourceNotice } from '../profiles/source-notice.mjs';

test('both frozen selection checks stop before inference and retain individual misses', async () => {
  const first = await one.audit();
  const second = await two.audit();
  const vector = row => [row.right, row.wrong, row.missed, row.extras.control,
    row.extras.repair, row.extras.inline, row.ready];
  assert.deepEqual(vector(first.literal), [9, 0, 0, 31, 0, 0, false]);
  assert.deepEqual(vector(first.previous), [1, 0, 8, 0, 0, 0, false]);
  assert.deepEqual(vector(first.candidate), [2, 0, 7, 0, 0, 0, false]);
  assert.deepEqual(first.candidate.byLanguage, { en: 0, es: 0, fr: 2 });
  assert.deepEqual(first.candidate.byWorkload, { extraction: 1, classification: 0, writing: 1 });
  assert.deepEqual(vector(second.previous), [0, 0, 9, 0, 0, 0, false]);
  assert.deepEqual(vector(second.candidate), [3, 0, 6, 1, 0, 0, false]);
  assert.deepEqual(second.candidate.byLanguage, { en: 1, es: 1, fr: 1 });
  assert.deepEqual(second.candidate.byWorkload, { extraction: 1, classification: 2, writing: 0 });
});

test('approval requires coverage in every workload and language, with no extra or incorrect choices', async () => {
  for (const mod of [one, two]) {
    const { cases } = await mod.inventory();
    const oracle = new Map(cases.map(c => [c.request, c.expectedPath ?? null]));
    const run = () => one.screen(cases, request => oracle.get(request));
    assert.ok(run().ready);
    const sample = cases.find(c => c.group === 'document');
    oracle.set(sample.request, 'other.txt');
    assert.ok(!run().ready);
    oracle.set(sample.request, sample.expectedPath);
    oracle.set(cases[0].request, 'other.txt');
    assert.ok(!run().ready);
    oracle.set(cases[0].request, null);
    for (const item of cases.filter(c => c.workload === 'writing')) oracle.set(item.request, null);
    assert.equal(run().right, 6);
    assert.ok(!run().ready);
  }
});

test('the demo contains only reproducible public examples, without answers, document contents or logs', async () => {
  const actual = await readFile(new URL('../docs/reporter/source-check-data.js', import.meta.url), 'utf8');
  assert.equal(actual, await build());
  const sets = runInNewContext(actual + '\nsourceChecks');
  assert.equal(sets.length, 2);
  for (const { rows } of sets) {
    assert.equal(rows.length, 54);
    for (const row of rows) {
      assert.deepEqual(Object.keys(row), ['language','group','workload','request','expected','before','after']);
      assert.ok(typeof row.request === 'string' && row.request.length > 0);
    }
  }
  assert.doesNotMatch(actual, /<|\.agent-local|"(?:files|answer|rubric|tests|reference|content|output)"\s*:/);
  const mentions = sets.flatMap(s => s.rows).filter(r => sourceNotice(r.request));
  assert.deepEqual(['document', 'control', 'inline', 'repair'].map(g => mentions.filter(t => t.group === g).length),
    [18, 68, 0, 0]);
});

test('the earlier two-client replay counts actual answers even when no source was received', async () => {
  const data = await receipts();
  for (const [client, status, attempts, graded, calls, tokens, usd] of [
    ['codex', false, 32, 0, 32, 174411, '0.0312171'], ['codex', true, 4, 0, 12, 67531, '0.0112450'],
    ['claude', false, 25, 0, 25, 55498, '0.0600397'], ['claude', true, 11, 5, 33, 75769, '0.0368731'],
  ]) {
    const subset = data.filter(row => row.agent === client && row.received === status);
    assert.equal(subset.length, 3);
    const sum = k => subset.reduce((n, row) => n + row[k], 0);
    assert.deepEqual(['attempts','graded','passed','calls','tokens'].map(sum), [attempts, graded, graded, calls, tokens]);
    assert.equal(sum('estimatedUSD').toFixed(7), usd);
  }
});

test('all twelve reference repairs pass the public and independent cases', async () => {
  for (const mod of [one, two]) await one.checkRepairs((await mod.inventory()).repairs);
});
