import assert from 'node:assert/strict';
import test from 'node:test';
import { readText } from '../eval/run.mjs';
import { correct, panel, screen as original } from '../eval/agent/local-files/panel.mjs';
import { protocol, screen, summarize } from '../eval/agent/known-query/panel.mjs';
import { artifacts } from '../eval/agent/known-query/report.mjs';
import { markdown, repeatChecks } from '../eval/agent/first-save/repeat-checks.mjs';

const base = new URL('../eval/agent/known-query/', import.meta.url);
const read = path => readText(new URL(path, base));
const evidence = JSON.parse(await read('evidence.json'));

test('the independent language screen remains a documented coverage failure', async () => {
  assert.deepEqual(await original(await panel()), { selected: [], unsafe: [], rejected: 64, go: false });
});

test('an approved example can select only the confirmed projection, without paraphrase matching', async () => {
  const study = await protocol();
  assert.deepEqual(await screen(study), { hits: 8, deferred: 8, controls: 80 });
  const expected = { size: 12, allowed: true };
  assert.equal(correct('{"size":12, "allowed":true}', expected), true);
  for (const answer of ['{"size":12, "allowed":"true"}', '{"size":14,"size":12,"allowed":true}',
    'JSON {"size":12, "allowed":true}', '{"size":12, "allowed":true, "other":0}']) {
    assert.equal(correct(answer, expected), false);
  }
});

test('all published counts reconcile, including failed attempts and zero-call lookups', async () => {
  const files = await artifacts(evidence);
  assert.equal(files.size, 4);
  for (const [name, content] of files) assert.ok(content === await read(name), name);
  const totals = summarize(evidence.rows);
  for (const agent of ['codex', 'claude']) {
    const result = totals[agent];
    assert.equal(result.pooled.local.direct, 16);
    assert.equal(result.direct.local.calls, 0);
    assert.equal(result.fallback.local.direct, 0);
    for (const arm of ['baseline', 'local']) {
      const rows = evidence.rows.filter(r => r.agent === agent && r.arm === arm);
      const data = result.pooled[arm];
      assert.equal(rows.length, 32);
      assert.equal(data.successes, rows.filter(r => r.passed).length);
      assert.equal(data.accuracy, data.eventualSuccess);
      assert.equal(data.calls, rows.flatMap(r => r.calls).length);
      assert.equal(data.tokens, result.direct[arm].tokens + result.fallback[arm].tokens);
      for (const [price, field] of [[0.1, 'costPerSuccess'], [1, 'fullCostPerSuccess']]) {
        const dollars = rows.flatMap(r => r.calls).reduce((sum, c) => sum + c.extraCost +
          (c.input + 4 * c.output + c.cacheRead * price + c.cacheWrite * 1.25) / 1e6, 0);
        if (!data.successes || data.statuses.unmetered) assert.equal(data[field], null);
        else assert.ok(Math.abs(data[field] - dollars / data.successes) < 1e-12);
      }
    }
  }
});

test('the evidence exporter rejects local text, extra fields, missing pairs and changed order', async () => {
  for (const edit of [
    e => { e.prompt = 'private'; }, e => { e.rows[0].answer = 'private'; },
    e => { e.rows[0].calls[0].reply = 'private'; }, e => { e.rows.shift(); }, e => { e.rows.reverse(); },
  ]) {
    const copy = structuredClone(evidence);
    edit(copy);
    await assert.rejects(artifacts(copy));
  }
});

test('the second pre-save check diagnostic reproduces from the public source ledger', async () => {
  const source = JSON.parse(await read('../first-save/evidence.json'));
  assert.equal(await read('../first-save/repeat-checks.md'), markdown(await repeatChecks(source)));
});
