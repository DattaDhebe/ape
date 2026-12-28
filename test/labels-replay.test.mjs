import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { study, observations, summarize } from '../eval/agent/labels/replay.mjs';

const evidence = JSON.parse(await readFile(new URL('../eval/agent/labels/evidence.json', import.meta.url)));
const plan = await study();

test('all 240 unchanged baseline calls and their failures count once per delivery comparison', () => {
  const rows = observations(plan, evidence);
  assert.equal(rows.filter(t => t.pass).length, 123);
  assert.equal(rows.filter(t => t.format === 'incomplete').length, 38);
  assert.equal(rows.filter(t => t.format === 'declined').length, 48);
  assert.equal(rows.filter(t => t.format === 'plain' && !t.pass).length, 31);
  const reports = summarize(plan, rows);
  assert.equal(reports.length, 84);
  assert.ok(reports.every(t => t.before === t.after && t.wrongUnwrapped === 0 &&
    t.savings === (t.before ? 0 : null) && t.fullSavings === t.savings));
  const totals = reports.filter(t => t.language === 'all' && !t.repeat);
  assert.deepEqual(totals.map(t => [t.before, t.tokens]), [[31,299529], [28,300165], [36,102304], [28,103788]]);
  assert.ok(totals.every(t => t.attempts === 60 && t.after + t.wrongPlain + t.incomplete + t.declined === 60));
});

test('public decisions exclude raw answers, new successes on incomplete calls and missing rows', () => {
  for (const change of [
    data => data.pop(),
    data => data[0].decisions.pop(),
    data => { data[0].decisions[0].answer = 'unpublished'; },
    data => { data.flatMap(d => d.decisions).find(d => d.format === 'incomplete').pass = true; },
    data => { data.flatMap(d => d.decisions).find(d => d.pass).format = 'ticks'; },
  ]) {
    const data = structuredClone(evidence);
    change(data);
    assert.throws(() => observations(plan, data));
  }
});
