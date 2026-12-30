import assert from 'node:assert/strict';
import test from 'node:test';
import { readText } from '../eval/run.mjs';
import { artifacts } from '../eval/agent/first-save/report.mjs';
import { verifyRepairs } from '../eval/agent/first-save/grade.mjs';
import { summarize } from '../eval/agent/first-save/score.mjs';
import { timing, markdown } from '../eval/agent/nearby/timing.mjs';

const base = new URL('../eval/agent/first-save/', import.meta.url);
const read = file => readText(new URL(file, base));
const evidence = JSON.parse(await read('evidence.json'));

test('the four original repairs still fail and their references pass', async () => {
  assert.equal(await verifyRepairs(), 4);
});

test('the published first-save report, exact matching and demo remain reproducible', async () => {
  const files = await artifacts(evidence);
  assert.equal(files.size, 4);
  for (const [path, contents] of files) assert.ok(await read(path) === contents, path);
  const page = await read('../../../docs/reporter/nearby.html');
  assert.match(page, /id="first-save"/);
  assert.match(page, /href="first-save.csv"/);
  assert.ok(page.includes('first-save-data.js') && page.includes('first-save.js'));
  const summary = summarize(evidence.rows);
  for (const agent of ['codex', 'claude']) {
    for (const arm of ['baseline', 'guide']) {
      const rows = evidence.rows.filter(r => r.agent === agent && r.arm === arm);
      const v = summary[agent].pooled[arm];
      assert.equal(v.attempts, 8);
      assert.equal(v.working, v.firstWorking + v.recovered - v.regressed);
      assert.equal(v.successes, rows.filter(r => r.working && r.verified && r.status === 'complete').length);
      assert.equal(v.forwarded, v.calls + v.statuses.unmetered);
      for (const [rate, key] of [[0.1, 'costPerSuccess'], [1, 'fullCostPerSuccess']]) {
        const usd = rows.flatMap(r => r.calls).reduce((n, c) => n + c.extraCost +
          (c.input + rate * c.cacheRead + 1.25 * c.cacheWrite + 4 * c.output) / 1e6, 0);
        if (v.statuses.unmetered || !v.successes) assert.equal(v[key], null);
        else assert.ok(Math.abs(v[key] - usd / v.successes) < 1e-12);
      }
    }
  }
});

test('the report rejects extra fields and accidental inclusion of local information', async () => {
  for (const attach of [e => { e.rows[0].opening = 'digest'; }, e => { e.rows[0].calls[0].text = 'reply'; },
    e => { e.rows.reverse(); }, e => { e.planHash = 'other'; }]) {
    const copy = structuredClone(evidence);
    attach(copy);
    await assert.rejects(artifacts(copy));
  }
});

test('the earlier no-save cost breakdown matches the public ledger', async () => {
  const original = JSON.parse(await read('../nearby/evidence.json'));
  assert.equal(await read('../nearby/timing.md'), markdown(await timing(original)));
});
