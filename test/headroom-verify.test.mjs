import assert from 'node:assert/strict';
import test from 'node:test';
import { fromLedger, recovered, verify } from '../eval/agent/headroom/verify.mjs';

// A single synthetic repair. The third call follows a listing and a full read.
const block = (arm, round) => ({ agent: 'claude', id: 'code-es', arm, round });
const study = {
  version: 'synthetic', plan: { limit: 6, context: 24576 },
  learn: [block('learn', 1), block('learn', 2)],
  compare: [block('adaptive', 1), block('baseline', 1), block('baseline', 2), block('adaptive', 2)],
};
const digest = n => n.toString(16).repeat(64);
const rows = records => records.filter(t => t.row).map(t => t.row);

function ledger({ stop = false, changed = false } = {}) {
  const records = [{ version: study.version }];
  function trial(started, different = false) {
    records.push({ started });
    const eligible = started.arm !== 'learn' && !different;
    const active = eligible && started.arm === 'adaptive';
    const calls = [];
    const failure = active ? null : 'tool-json';
    for (let dispatch = 1; dispatch <= (active ? 5 : 3); dispatch++) {
      const hit = eligible && dispatch === 3;
      const key = dispatch > 3 ? null : digest(dispatch === 3 && different ? 4 : dispatch);
      records.push({ dispatch, budget: active && hit ? 2048 : 768, key, eligible: hit });
      if (dispatch === 3 && failure) {
        records.push({ failure });
        break;
      }
      const charge = { input: 20, cacheRead: dispatch > 1 ? 50 : 0,
        cacheWrite: 0, output: hit ? 890 : 12, extraCost: 0 };
      records.push({ charge });
      calls.push({ ...charge });
    }
    const names = ['list_files', 'read_file'];
    if (active) names.push('write_file', 'check');
    records.push({ row: { opening: digest(9), status: active ? 'complete' : 'unmetered',
      failure, active, calls, tools: names.map(tool => ({ tool, ok: true })),
      edited: active, working: active, verified: active, passed: active } });
  }
  for (const block of study.learn) trial(block, stop && block.round === 2);
  records.push({ learned: stop ? 0 : 1 });
  if (!stop) for (const block of study.compare) trial(block, changed && block.round === 2 && block.arm === 'adaptive');
  records.push({ complete: study.version });
  return records;
}

test('two identical failures qualify only the matching step, and recovery is separate from repair success', () => {
  const evidence = fromLedger(study, ledger());
  assert.equal(verify(study, evidence), evidence);
  assert.equal(evidence.learned, 1);
  assert.equal(evidence.rows.length, 6);
  assert.ok(evidence.rows.every(r => r.repeated && r.matched));
  assert.ok(evidence.rows.filter(r => r.arm !== 'learn').every(r => r.eligibleAt === 3 && r.prefixMatched));
  const hits = recovered(evidence.rows);
  assert.deepEqual(hits.map(r => [r.round, r.calls[2].output, r.passed]), [[1,890,true], [2,890,true]]);
  hits[0].working = hits[0].passed = false;
  verify(study, evidence);
  assert.equal(recovered(evidence.rows).length, 2);
  const baseline = evidence.rows.find(r => r.arm === 'baseline' && r.round === 2);
  baseline.failure = 'timeout';
  verify(study, evidence);
  assert.deepEqual(recovered(evidence.rows).map(r => r.round), [1]);
});

test('a different learning prefix stops the study before assessment', () => {
  const evidence = fromLedger(study, ledger({ stop: true }));
  assert.equal(evidence.learned, 0);
  assert.equal(evidence.rows.length, 2);
  assert.ok(evidence.rows.every(r => !r.repeated && !r.active && r.eligibleAt === null));
  assert.deepEqual(recovered(evidence.rows), []);
  evidence.learned = 1;
  assert.throws(() => verify(study, evidence));
});

test('changed tool output keeps the original budget and prevents a claimed recovery', () => {
  const records = ledger({ changed: true });
  const evidence = fromLedger(study, records);
  const pair = evidence.rows.filter(r => r.arm !== 'learn' && r.round === 2);
  assert.deepEqual(pair.map(r => [r.matched, r.eligibleAt, r.active, r.prefixMatched]),
    [[true, 3, false, false], [true, null, false, false]]);
  assert.deepEqual(recovered(evidence.rows).map(r => r.round), [1]);
  pair[1].prefixMatched = true;
  assert.throws(() => verify(study, evidence));
});

test('the final key alone cannot excuse conflicting earlier call records or changed openings', () => {
  for (const mutate of [
    rs => { rs.filter(t => t.dispatch === 2)[2].key = digest(5); },
    rs => { rows(rs)[2].opening = digest(6); },
    rs => { rows(rs)[1].tools[1].tool = 'search'; },
  ]) {
    const records = ledger();
    mutate(records);
    assert.throws(() => fromLedger(study, records));
  }
});

test('the verifier rejects missing, interrupted, reordered, over-budget or duplicate observations', () => {
  for (const mutate of [
    rs => { rs.pop(); },
    rs => { rs.length = 4; },
    rs => { rs[1].started = { ...rs[1].started, round: 2 }; },
    rs => { rs.find(t => t.dispatch === 3).budget = 2048; },
    rs => { rs.find(t => t.charge).charge.input++; },
    rs => { rs.push({ complete: study.version }); },
  ]) {
    const records = ledger();
    mutate(records);
    assert.throws(() => fromLedger(study, records));
  }
});

test('public charges, tool history and final grades must agree with each allowance and check order', () => {
  for (const mutate of [
    r => { r.calls[0].input = -1; },
    r => { r.calls[2].output = 2048; },
    r => { r.calls[3].output = 769; },
    r => { r.tools.shift(); },
    r => { r.tools.reverse(); },
    r => { r.tools.at(-1).ok = false; },
    r => { r.working = false; },
    r => { r.passed = false; },
    r => { r.active = false; },
  ]) {
    const evidence = fromLedger(study, ledger());
    mutate(evidence.rows[2]);
    assert.throws(() => verify(study, evidence));
  }
});

test('the public export strips private digests and rejects new fields at every level', () => {
  const evidence = fromLedger(study, ledger());
  assert.doesNotMatch(JSON.stringify(evidence), /[0-9a-f]{64}|"(?:key|opening|turns)"/);
  for (const inject of [
    e => { e.prompt = 'private'; },
    e => { e.rows[0].answer = 'private'; },
    e => { e.rows[0].calls[0].text = 'private'; },
    e => { e.rows[0].tools[0].path = 'private'; },
  ]) {
    const copy = structuredClone(evidence);
    inject(copy);
    assert.throws(() => verify(study, copy));
  }
  const records = ledger();
  rows(records)[0].reply = 'private';
  assert.throws(() => fromLedger(study, records));
});
