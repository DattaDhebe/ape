import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { readText } from '../eval/run.mjs';
import { markdown, repeatChecks } from '../eval/agent/first-save/repeat-checks.mjs';
import { summarize } from '../eval/agent/first-save/score.mjs';

const script = new URL('../eval/agent/first-save/repeat-checks.mjs', import.meta.url);
const evidence = JSON.parse(await readText(new URL('evidence.json', script)));
const baseline = await repeatChecks(evidence);

test('all original sessions count, including failures and no-save attempts', () => {
  const summary = summarize(evidence.rows);
  for (const agent of ['codex', 'claude']) {
    const v = baseline[agent], original = summary[agent].pooled.baseline;
    assert.equal(v.attempts, 8);
    assert.equal(v.matched, 8);
    assert.equal(v.failures, 2);
    assert.equal(v.consecutive, 0);
    assert.equal(v.totalCalls, original.calls);
    assert.equal(v.discount.total, original.cost);
    assert.equal(v.full.total, original.fullCost);
  }
  const { codex, claude } = baseline;
  assert.equal(codex.checks, 1);
  assert.equal(codex.second, 0);
  assert.equal(codex.laterCalls, 0);
  assert.equal(codex.discount.share, 0);
  assert.equal(codex.full.share, 0);
  assert.equal(claude.checks, 6);
  assert.equal(claude.second, 2);
  assert.equal(claude.distinct, 1);
  assert.equal(claude.failed, 2);
  assert.equal(claude.noSave, 2);
  assert.equal(claude.laterCalls, 6);
  assert.equal(claude.discount.after.toFixed(7), '0.0102214');
  assert.equal(claude.full.after.toFixed(7), '0.0290620');
});

test('a third check counts once and later work includes the first save and its verification', async () => {
  const copy = structuredClone(evidence);
  const row = copy.rows.find(r => r.agent === 'codex' && r.arm === 'baseline' && r.firstSave === 4);
  row.sourceRead = row.testRead = 0;
  for (const call of row.calls.slice(0, 3)) call.action = 'check';
  const { codex } = await repeatChecks(copy);
  assert.equal(codex.second, 1);
  assert.equal(codex.consecutive, 1);
  assert.equal(codex.noSave, 0);
  assert.equal(codex.failed, 0);
  assert.equal(codex.laterCalls, row.calls.length - 2);
  for (const [key, rate] of [['discount', 0.1], ['full', 1]]) {
    const cost = row.calls.slice(2).reduce((n, c) => n +
      (c.input + c.cacheRead * rate + 1.25 * c.cacheWrite + c.output * 4) / 1e6, 0);
    assert.ok(Math.abs(codex[key].after - cost) < 1e-12);
  }
});

test('a second check at the last call adds no later cost', async () => {
  const copy = structuredClone(evidence);
  const row = copy.rows.find(r => r.agent === 'codex' && r.arm === 'baseline' && !r.firstSave);
  row.status = 'exit';
  row.calls.at(-2).action = 'check';
  row.calls.at(-1).action = 'check';
  const { codex } = await repeatChecks(copy);
  assert.equal(codex.second, 1);
  assert.equal(codex.consecutive, 1);
  assert.equal(codex.failed, 1);
  assert.equal(codex.laterCalls, 0);
  assert.equal(codex.discount.after, 0);
});

test('reject unmatched pairs, incomplete usage, and additional fields', async () => {
  const copy = structuredClone(evidence);
  for (const r of copy.rows) r.matched = false;
  await assert.rejects(repeatChecks(copy), /matched openings/);
  const missing = structuredClone(evidence);
  const row = missing.rows.find(r => r.arm === 'baseline' && !r.firstSave);
  row.status = 'unmetered';
  row.forwarded++;
  await assert.rejects(repeatChecks(missing), /complete baseline charges/);
  await assert.rejects(repeatChecks({ ...evidence, transcript: 'extra' }));
});

test('the CLI reproduces the public breakdown and its limits', () => {
  const output = execFileSync(process.execPath, [fileURLToPath(script)], { encoding: 'utf8', windowsHide: true });
  assert.equal(output, markdown(baseline));
  assert.match(output, /16\.08%/);
  assert.match(output, /15\.99%/);
  assert.match(output, /cannot prove that the same test ran or failed twice/);
  assert.match(output, /do not establish avoidable cost or savings/);
});
