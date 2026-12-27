import assert from 'node:assert/strict';
import test from 'node:test';
import { fixture } from '../eval/global/run.mjs';
import { markdown, results, summarize, verify } from '../eval/global/report.mjs';
import { readText } from '../eval/run.mjs';

const rates = { input: 1, output: 4 };
const sample = async name => JSON.parse(await readText(new URL('../eval/global/' + name + '.json', import.meta.url)));

test('practice reports preserve failures and paired reversals even when accuracy looks the same', () => {
  const hit = { input: 30, output: 2, reason: 'stop', correct: true };
  const miss = { input: 20, output: 128, reason: 'length', correct: false };
  const pair = summarize([{ baseline: hit, candidate: miss }, { baseline: miss, candidate: hit }], rates);
  assert.deepEqual([pair.lost, pair.gained, pair.saved], [1, 1, 0]);
  assert.equal(pair.candidate.accuracy, 0.5);
  assert.equal(pair.candidate.truncated, 1);
  assert.equal(pair.candidate.perSuccess, 570 / 1e6);
  for (const [baseline, candidate] of [[hit, miss], [miss, hit]]) {
    const result = summarize([{ baseline, candidate }], rates);
    const failed = result[baseline.correct ? 'candidate' : 'baseline'];
    assert.equal(failed.spend, 532 / 1e6);
    assert.equal(failed.perSuccess, null);
    assert.equal(result.saved, null);
  }
});

test('the evidence rejects aliases, reordered cases, extra reply text and invalid charges', async () => {
  const data = await fixture();
  const report = await sample('qwen3');
  assert.throws(() => results(data, [report, { ...report, model: 'alias' }], rates), /distinct/);
  for (const mutate of [
    r => { r.fixture = 'other'; },
    r => { r.settings.think = true; },
    r => r.rounds.pop(),
    r => r.rounds[1].reverse(),
    r => { r.rounds[1][0].candidate.input = null; },
    r => { r.rounds[0][1].baseline.output = 129; },
    r => { r.rounds[1][2].baseline.response = 'raw reply'; },
    r => Object.assign(r.rounds[1][1].candidate, { reason: 'length', correct: true }),
  ]) {
    const copy = structuredClone(report);
    mutate(copy);
    assert.throws(() => verify(data, copy));
  }
});

test('the public comparison replays every recorded pair, model, language, task and round', async () => {
  const data = await fixture();
  const reports = await Promise.all(['qwen3', 'coder'].map(sample));
  const models = results(data, reports, rates);
  const tables = markdown(models);
  const doc = await readText(new URL('../eval/global/README.md', import.meta.url));
  assert.ok(doc.includes(tables.trimEnd()));
  for (const { rows } of models) {
    assert.equal(rows.length, (1 + data.groups.length) * 3);
    for (const pooled of rows.filter(r => !r.round)) {
      const rounds = rows.filter(r => r.round && r.language === pooled.language && r.task === pooled.task);
      assert.equal(rounds.length, 2);
      for (const side of ['baseline', 'candidate']) {
        for (const key of ['passes', 'attempts', 'truncated', 'input', 'output', 'tokens']) {
          assert.equal(pooled[side][key], rounds[0][side][key] + rounds[1][side][key]);
        }
        assert.equal(pooled[side].tokens, pooled[side].input + pooled[side].output);
      }
      assert.equal(pooled.candidate.passes - pooled.baseline.passes, pooled.gained - pooled.lost);
    }
  }
});
