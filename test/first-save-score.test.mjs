import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../eval/agent/first-save/score.mjs';

const charge = (action, input = 16) => ({ action, input, output: 1, cacheRead: 0, cacheWrite: 0, extraCost: 0 });
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12);
function fixture() {
  const rows = [];
  for (const agent of ['codex', 'claude']) for (const arm of ['baseline', 'guide']) {
    const input = arm === 'baseline' ? 16 : agent === 'codex' ? 10 : 6;
    for (const repeat of [1, 2]) for (const [i, language] of ['en', 'es', 'fr', 'ja'].entries()) {
      rows.push({
        agent, arm, repeat, id: 'save-code-0' + (i + 1), language,
        status: 'complete', working: true, verified: true, edits: 1,
        calls: ['read', 'read', 'edit', 'check', 'final'].map(a => charge(a, input)),
        firstWorking: true, firstSave: 3, sourceRead: 2, testRead: 3, cue: arm === 'guide' ? 2 : 0,
        matched: true, forwarded: 5, rejected: 0, editCalls: 1,
      });
    }
  }
  return rows;
}

function noSave(row) {
  Object.assign(row, { edits: 0, firstSave: 0, firstWorking: false, verified: false, working: false });
}

test('require both inclusive thresholds separately for each native client, round and price', () => {
  const rows = fixture();
  const result = summarize(rows);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
  assert.deepEqual(summarize(rows.reverse()), result);
  assert.equal(result.uses, 200);
  assert.equal(result.setupCalls, 0);
  assert.deepEqual(result.codex.decision, { inconclusive: false, meets: true, stretch: false, label: 'Reached 30%' });
  assert.deepEqual(result.claude.decision, { inconclusive: false, meets: true, stretch: true, label: 'Reached 50%' });
  assert.deepEqual(result.codex.rounds.map(v => v.baseline.attempts), [4, 4]);
  assert.equal(result.codex.pooled.matched, 8);
  assert.equal(result.codex.pooled.guide.attempts, 8);
  assert.deepEqual(Object.keys(result.claude.languages), ['en', 'es', 'fr', 'ja']);
  for (const v of Object.values(result.claude.languages)) {
    assert.equal(v.guide.successes, 2);
    assert.equal(v.guide.cues, 2);
    assert.equal(v.baseline.cues, 0);
    close(v.savings, 0.50);
    close(v.fullSavings, 0.50);
  }
});

test('distinguish attempted edits, saved solutions, recoveries, regressions and successful delivery', () => {
  const rows = fixture();
  const [a, b, c, d] = rows;
  noSave(a); // The editor was invoked but no change reached the file.
  for (const r of [b, c]) {
    r.edits = r.editCalls = 2;
    r.calls.splice(3, 0, charge('edit'));
    r.forwarded++;
  }
  b.firstWorking = false;
  c.working = false;
  c.testRead = 5;
  d.verified = false;
  d.testRead = 0;
  d.status = 'exit';
  const { rounds, variation } = summarize(rows.reverse()).codex;
  const v = rounds[0].baseline;
  assert.equal(v.saved, 3);
  assert.equal(v.noSave, 1);
  assert.equal(v.firstWorking, 2);
  assert.equal(v.working, 2);
  assert.equal(v.verified, 2);
  assert.equal(v.revised, 2);
  assert.equal(v.recovered, 1);
  assert.equal(v.regressed, 1);
  assert.equal(v.successes, 1);
  assert.equal(v.accuracy, 1 / 4);
  assert.equal(v.eventualSuccess, 1 / 4);
  assert.equal(v.edits, 5);
  assert.equal(v.editCalls, 6);
  assert.equal(v.actions.edit, 6);
  assert.equal(v.sourceReads, 4);
  assert.equal(v.testReads, 3);
  assert.equal(v.pairedReads, 2);
  assert.deepEqual(variation.baseline, {
    pairs: 4, savedChanged: 1, firstChanged: 2, workingChanged: 2, successChanged: 3, bothSaved: 3,
    firstChangedWhenBothSaved: 1, workingChangedWhenBothSaved: 1,
  });
  assert.equal(variation.guide.firstChanged, 0);
  assert.equal(variation.guide.successChanged, 0);
});

test('price every metered call once, including failed attempts, cache writes and fees', () => {
  const rows = fixture();
  const [a, b, c] = rows;
  a.status = 'exit';
  a.rejected = 3;
  b.status = 'limit';
  b.calls.push({ ...charge('limit'), output: 1025 });
  b.forwarded++;
  c.status = 'invalid';
  c.calls.push({ action: 'invalid', input: 5, output: 10, cacheRead: 120, cacheWrite: 8, extraCost: 0.001 });
  c.forwarded++;
  const { baseline: v } = summarize(rows).codex.rounds[0];
  assert.equal(v.successes, 1);
  assert.deepEqual(v.statuses, { complete: 1, exit: 1, limit: 1, invalid: 1, unmetered: 0 });
  assert.equal(v.calls, 22);
  assert.equal(v.forwarded, v.calls);
  assert.equal(v.rejected, 3);
  assert.equal(v.tokens, 20 * 17 + 16 + 1025 + 5 + 10 + 120 + 8);
  close(v.knownCost, 0.001 + (400 + 16 + 4100 + 5 + 40 + 12 + 10) / 1e6);
  close(v.knownFullCost, v.knownCost + 108 / 1e6);
  close(v.cost, v.knownCost);
  close(v.fullCost, v.knownFullCost);
  close(v.costPerSuccess, v.cost);
  close(v.fullCostPerSuccess, v.fullCost);
});

test('incomplete usage keeps measured subtotals and withholds cost per success', () => {
  const rows = fixture();
  const [a, b] = rows;
  a.status = b.status = 'unmetered';
  a.forwarded++;
  noSave(b);
  Object.assign(b, { calls: [], forwarded: 1, sourceRead: 0, testRead: 0, editCalls: 0 });
  const { pooled, decision, rounds } = summarize(rows).codex;
  const v = pooled.baseline;
  assert.equal(v.calls, 35);
  assert.equal(v.forwarded, 37);
  assert.equal(v.successes, 6);
  close(v.knownCost, 0.0007);
  assert.equal(v.cost, null);
  assert.equal(v.fullCostPerSuccess, null);
  assert.equal(pooled.savings, null);
  assert.equal(pooled.fullSavings, null);
  assert.equal(decision.inconclusive, true);
  close(rounds[1].savings, 0.30);
});

test('zero successes or zero baseline cost produce undefined savings', () => {
  const rows = fixture();
  for (const r of rows) {
    if (r.agent === 'codex') r.verified = false;
    else if (r.arm === 'baseline') r.calls.forEach(c => { c.input = c.output = 0; });
  }
  const { codex, claude } = summarize(rows);
  close(codex.pooled.guide.cost, 0.00056);
  assert.equal(codex.pooled.guide.costPerSuccess, null);
  assert.equal(codex.pooled.guide.fullCostPerSuccess, null);
  assert.equal(claude.pooled.baseline.costPerSuccess, 0);
  for (const agent of [codex, claude]) {
    assert.equal(agent.pooled.savings, null);
    assert.equal(agent.decision.inconclusive, true);
  }
});

test('retain descriptive savings for unmatched inputs but never qualify them', () => {
  const rows = fixture();
  const a = rows[0], b = rows[8];
  a.matched = false;
  assert.throws(() => summarize(rows), /Conflicting/);
  b.matched = false;
  const { codex, claude } = summarize(rows);
  assert.equal(codex.pooled.matched, 7);
  close(codex.pooled.savings, 0.30);
  assert.equal(codex.decision.inconclusive, true);
  assert.equal(claude.decision.stretch, true);
  noSave(a);
  Object.assign(a, { status: 'exit', calls: [], forwarded: 0, sourceRead: 0, testRead: 0, editCalls: 0, rejected: 1 });
  const failed = summarize(rows).codex;
  assert.equal(failed.pooled.baseline.successes, 7);
  assert.equal(failed.pooled.baseline.attempts, 8);
  assert.equal(failed.decision.meets, false);
  a.matched = b.matched = true;
  assert.throws(() => summarize(rows), /Invalid trial/);
});

test('a round with a first-attempt regression disqualifies a pooled gain', () => {
  const rows = fixture();
  for (const r of rows) {
    if (r.agent !== 'claude' || r.id !== 'save-code-04') continue;
    r.verified = (r.arm === 'baseline') === (r.repeat === 1);
  }
  const { claude } = summarize(rows.reverse());
  assert.equal(claude.rounds[0].accuracyHeld, false);
  assert.equal(claude.pooled.accuracyHeld, true);
  assert.equal(claude.pooled.wins, 1);
  assert.equal(claude.pooled.losses, 1);
  assert.equal(claude.decision.inconclusive, true);
  assert.equal(claude.decision.meets, false);
});

test('mixed rounds or cache assumptions stay inconclusive, consistent misses fall below target', () => {
  const rows = fixture();
  for (const r of rows.filter(r => r.arm === 'guide')) {
    if (r.agent === 'codex') r.calls[0].input = r.repeat === 1 ? 5 : 11;
    else r.calls[0].cacheRead = 30;
  }
  const { codex, claude } = summarize(rows);
  assert.ok(codex.pooled.savings > 0.30);
  assert.ok(claude.pooled.savings > 0.30 && claude.pooled.fullSavings < 0.30);
  for (const r of [codex, claude]) {
    assert.equal(r.decision.inconclusive, true);
    assert.equal(r.decision.meets, false);
  }
  for (const r of rows) r.calls.forEach(c => { c.input = 16; c.cacheRead = 0; });
  assert.equal(summarize(rows).codex.decision.label, 'Below target');
});

test('reject incomplete, duplicate, private or internally inconsistent evidence', () => {
  const rows = fixture();
  assert.throws(() => summarize(rows.slice(1)), /32 trials/);
  assert.throws(() => summarize([rows[1], ...rows.slice(1)]), /Duplicate/);
  const replace = changes => summarize([{ ...rows[0], ...changes }, ...rows.slice(1)]);
  for (const changes of [
    { agent: 'other' }, { arm: 'other' }, { repeat: 3 }, { id: 'save-code-05' }, { language: 'es' },
    { status: 'partial' }, { working: 1 }, { verified: null }, { edits: 1.5 }, { rejected: -1 },
    { forwarded: 6 }, { matched: 0 }, { status: 'unmetered' }, { raw: true }, { calls: [] }, { calls: null },
  ]) assert.throws(() => replace(changes), /Invalid trial/);
  for (const changes of [
    { firstSave: 0 }, { firstSave: 4 }, { firstWorking: false }, { edits: 2 }, { editCalls: 2 },
    { edits: 0, firstSave: 0, firstWorking: false, working: false },
  ]) assert.throws(() => replace(changes), /Inconsistent save/);
  for (const changes of [
    { cue: 2 }, { testRead: 6 }, { sourceRead: 6 }, { arm: 'guide', cue: 1 },
    { arm: 'guide', cue: 4, sourceRead: 4 },
  ]) assert.throws(() => replace(changes), /Inconsistent read/);
  const call = changes => replace({ calls: [{ ...charge('read'), ...changes }, ...rows[0].calls.slice(1)] });
  for (const changes of [
    { extraCost: -1 }, { extraCost: Infinity }, { output: 0.1 }, { output: 1024 }, { output: 1025 }, { input: -1 },
    { cacheRead: null }, { cacheWrite: '1' }, { cacheRead: NaN }, { action: 'other' }, { raw: true },
  ]) assert.throws(() => call(changes), /Invalid usage/);
  assert.throws(() => call({ input: Number.MAX_SAFE_INTEGER }), /overflow/);
});

test('a completed delivery needs a final reply and a metered turn after the check', () => {
  const rows = fixture(), r = rows[0];
  r.calls[4].action = 'check';
  assert.throws(() => summarize(rows), /Missing final reply/);
  r.status = 'exit';
  r.calls[3].action = 'read';
  assert.throws(() => summarize(rows), /Missing check after save/);
  r.calls[3].action = 'mixed';
  assert.equal(summarize(rows).codex.pooled.baseline.verified, 8);
  r.calls[4].action = 'edit';
  r.edits = r.editCalls = 2;
  assert.throws(() => summarize(rows), /Missing check after save/);
});
