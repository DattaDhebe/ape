import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { build, serialize } from '../scripts/export-validated.mjs';
import { published } from '../eval/agent/validated/run.mjs';
import demo from '../docs/validated/app.js';
import selector from '../docs/validated/intent.js';

const data = await build();

test('the offline page ships only paired public measurements and separate public examples', async () => {
  const file = await readFile(new URL('../docs/validated/data.js', import.meta.url), 'utf8');
  assert.equal(file.replaceAll('\r\n', '\n'), serialize(data));
  assert.equal(data.pairs.length, 64);
  assert.doesNotMatch(JSON.stringify(data.pairs), /answer|request|review|prompt|message|content|path|home/i);
  assert.equal(data.revision.eligible, false);
  assert.deepEqual(data.examples.map(e => e.expected), ['code', 'extraction', 'writing', null]);
  assert.deepEqual(data.examples.map(e => selector.intent(e.request)?.topic ?? null),
    ['code', 'extraction', null, 'classification']);
});

test('all 30 views agree with the benchmark under both recorded and full input rates', async () => {
  const { results } = await published();
  for (const { agent, workload, repeat, baseline, optimized, gained, lost } of results) {
    for (const cache of [10, 100]) {
      const view = demo.compare(data, { agent, workload, repeat: String(repeat), cache: String(cache) });
      assert.equal(view.gained, gained);
      assert.equal(view.lost, lost);
      assert.equal(view.selected, optimized.selected);
      for (const [shown, recorded] of [[view.before, baseline], [view.after, optimized]]) {
        for (const key of ['tokens', 'cacheRead', 'attempts', 'first', 'success', 'calls']) {
          assert.equal(shown[key], recorded[key]);
        }
        assert.equal(shown.spend, cache === 10 ? recorded.spend : recorded.fullSpend);
        assert.equal(shown.costPerSuccess, cache === 10 ? recorded.costPerSuccess : recorded.fullCostPerSuccess);
      }
    }
  }
});

test('sensitivity ranges drop both repeats of each request from the two matched arms', () => {
  const ids = [...new Set(data.pairs.map(p => p.id))];
  assert.equal(ids.length, 16);
  for (const [agent, min, max] of [['codex', '7.8', '38.9'], ['claude', '14.2', '33.6']]) {
    const estimates = ids.map(id => {
      const pairs = data.pairs.filter(p => p.id !== id);
      const { before, after } = demo.compare({ ...data, pairs }, { agent });
      assert.equal(before.attempts, 30);
      assert.equal(after.attempts, 30);
      return { id, savings: 100 * (1 - after.costPerSuccess / before.costPerSuccess) };
    }).sort((a, b) => a.savings - b.savings);
    assert.equal(estimates[0].id, 'extraction-03');
    assert.equal(estimates[0].savings.toFixed(1), min);
    assert.equal(estimates.at(-1).savings.toFixed(1), max);
  }
});

test('language filters isolate matched rows and zero passes stay undefined', () => {
  for (const agent of ['codex', 'claude']) {
    const { before, after } = demo.compare(data, { agent, language: 'fr', workload: 'extraction', cache: 0 });
    assert.deepEqual([before.attempts, after.attempts, before.first, after.first], [2, 2, 0, 2]);
    assert.equal(before.costPerSuccess, null);
    assert.equal(demo.change(before.costPerSuccess, after.costPerSuccess), '—');
    const english = demo.compare(data, { agent, language: 'en' });
    assert.equal(english.before.attempts, 16);
    assert.equal(english.selected, 0);
  }
  assert.equal(demo.change(1, 1.003), '0.3% higher');
  assert.equal(demo.change(1, 1), 'No change');
  assert.equal(demo.change(1, 0.7), '30.0% lower');
});
