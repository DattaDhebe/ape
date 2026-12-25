import assert from 'node:assert/strict';
import test from 'node:test';
import { readText, sha256 } from '../eval/run.mjs';
import { report } from '../eval/agent/scoped/run.mjs';

const read = file => readText(new URL('../eval/agent/scoped/' + file, import.meta.url));
const result = await read('results.json');
const rows = JSON.parse(result);

test('replay the frozen native openings with both tools and text in the denominator', async () => {
  assert.equal(sha256(await read('plan.json')), '260b89ec481541cc0e61fb1b02a00acbf467edf17d694690708de424ead5dbe3');
  assert.equal(sha256(result), '3340b5aac89abc28e2655f0a3ac2252035b9b1026d5e885bea226cfdcc01e5ac');
  const summary = await report(rows);
  assert.equal(summary.length, 16);
  assert.deepEqual(summary.filter(v => v.group === 'all'), [
    { agent: 'codex', group: 'all', pairs: 36, original: 359022, scoped: 320746, percentLess: 10.66, repeats: '10.66 / 10.66' },
    { agent: 'claude', group: 'all', pairs: 36, original: 135264, scoped: 98406, percentLess: 27.25, repeats: '27.11 / 27.38' },
  ]);
  for (const agent of ['codex', 'claude']) {
    const refs = arm => rows.filter(r => r.agent === agent && r.arm === arm).reduce((n, r) => n + r.references, 0);
    assert.equal(refs('original'), 180);
    assert.equal(refs('scoped'), 28);
    assert.equal(new Set(rows.filter(r => r.agent === agent).map(r => r.toolTokens)).size, 1);
  }
});

test('reject incomplete pairs, duplicated openings, extra fields and bad counts', async () => {
  await assert.rejects(report(rows.slice(1)));
  await assert.rejects(report([rows[1], ...rows.slice(1)]));
  for (const change of [{ request: 'do not publish' }, { textTokens: -1 }, { toolTokens: 0 },
    { references: 0 }, { guideBytes: 1 }, { trial: 3 }, { agent: 'other' }]) {
    await assert.rejects(report([{ ...rows[0], ...change }, ...rows.slice(1)]));
  }
});
