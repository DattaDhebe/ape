import assert from 'node:assert/strict';
import test from 'node:test';
import { setup } from '../eval/agent/headroom/run.mjs';
import { artifacts } from '../eval/agent/headroom/report.mjs';
import { readText } from '../eval/run.mjs';
import clubs from '../docs/scope/clubs-data.mjs';
import { metered } from '../docs/row-hook/coverage.mjs';

const read = file => readText(new URL('../eval/agent/headroom/' + file, import.meta.url));
const study = await setup();
const evidence = JSON.parse(await read('evidence.json'));

test('the three diagnostic artifacts reproduce the learning gate without publishing identities', async () => {
  assert.equal(study.version, '9ca57d5cf2cddf662855252d638ca33447a7c840689628abfec702e963c3a7b9');
  assert.equal(evidence.learned, 0);
  assert.equal(evidence.rows.length, 12);
  assert.ok(evidence.rows.every(r => r.arm === 'learn' && r.matched && !r.active && r.eligibleAt === null));
  const files = artifacts(study, evidence);
  assert.equal(files.size, 3);
  for (const [name, text] of files) {
    assert.equal(text, await read(name));
    assert.doesNotMatch(text, /"(key|path|opening|request|answer|message|output_text|args|command|result)"\s*:/);
  }
});

test('only six old and new Spanish attempts lack usage and the two histories differ', () => {
  for (const [rows, n, turn, tools] of [
    [clubs.rows, 4, 3, ['list_files','read_file']],
    [evidence.rows, 2, 6, ['list_files','read_file','write_file','check','write_file']],
  ]) {
    const gaps = rows.filter(r => r.status === 'unmetered');
    assert.equal(gaps.length, n);
    for (const r of gaps) {
      assert.deepEqual([r.agent, r.id, r.failure, r.passed, r.calls.length + 1],
        ['claude','code-es','tool-json',false,turn]);
      assert.deepEqual(r.tools.map(t => t.tool), tools);
      assert.ok(r.tools.every(t => t.ok === (t.tool !== 'check')));
    }
  }
});

test('published learning totals retain the known spend of failed repairs', () => {
  for (const [agent, passed, calls, missing, tokens, spend, full] of [
    ['codex',0,24,0,215736,873942,2291730],
    ['claude',2,32,2,191392,801466,2138380],
  ]) {
    const rows = evidence.rows.filter(r => r.agent === agent);
    const m = metered(rows);
    assert.equal(rows.length, 6);
    assert.equal(rows.filter(r => r.passed).length, passed);
    assert.deepEqual([m.measured, m.missing, m.tokens, m.spend, m.fullSpend],
      [calls, missing, tokens, spend / 1e7, full / 1e7]);
    assert.ok(rows.every(r => r.passed === (agent === 'claude' && r.id === 'code-fr')));
  }
});
