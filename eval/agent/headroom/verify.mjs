import assert from 'node:assert/strict';
import { categories } from '../checked/diagnose.mjs';

const faults = [...categories, 'timeout', 'transport', 'http'];
const names = ['list_files','read_file','search','write_file','check','invalid'];
const fields = ['status','failure','active','edited','working','verified','passed','calls','tools'];
const flags = ['active','edited','working','verified','passed','matched','repeated','prefixMatched'];
const keys = (object, fields) => assert.deepEqual(Object.keys(object).sort(), [...fields].sort());
const hex = /^[0-9a-f]{64}$/;
const step = r => r.calls.length + Number(!!r.failure);
const task = (a, b) => a.agent === b.agent && a.id === b.id;
const pair = (a, b) => task(a, b) && (a.arm === 'learn' ? b.arm === 'learn' && a.round !== b.round :
  b.arm !== 'learn' && b.round === a.round && b.arm !== a.arm);
const candidate = r => r.failure === 'tool-json' && r.tools.length > 0 &&
  r.tools.every(t => t.ok && ['list_files','read_file','search'].includes(t.tool));

// Validate every dispatch against the single private ledger. Its keyed
// digests are used only for equality. Never publish a key or client text.
export function fromLedger(study, records) {
  let i = 0;
  const take = () => records[i++];
  assert.deepEqual(take(), { version: study.version });
  function trial(block) {
    assert.deepEqual(take(), { started: block });
    const calls = [], turns = [];
    let failure = null;
    while (records[i]?.dispatch) {
      const t = take();
      keys(t, ['dispatch','budget','eligible','key']);
      assert.equal(t.dispatch, turns.length + 1);
      assert.equal(typeof t.eligible, 'boolean');
      if (t.key !== null) assert.match(t.key, hex);
      assert.equal(t.budget, t.eligible && block.arm === 'adaptive' ? 2048 : 768);
      turns.push(t);
      const next = take();
      if (next.failure) {
        keys(next, ['failure']);
        failure = next.failure;
        break;
      }
      keys(next, ['charge']);
      calls.push(next.charge);
    }
    const entry = take();
    keys(entry, ['row']);
    const { opening, ...row } = entry.row;
    keys(row, fields);
    assert.match(opening, hex);
    assert.deepEqual(row.calls, calls);
    assert.equal(row.failure, failure);
    assert.equal(row.active, turns.some(t => t.budget === 2048));
    return { ...block, ...row, opening, turns };
  }
  const learn = study.learn.map(trial);
  const repeated = new Map();
  for (const a of learn.filter(r => r.round === 1 && candidate(r))) {
    const b = learn.find(t => pair(a, t));
    const key = a.turns.at(-1).key;
    if (key && candidate(b) && key === b.turns.at(-1).key) {
      assert.deepEqual(a.turns, b.turns);
      assert.deepEqual(a.tools, b.tools);
      assert.ok(a.turns.every(t => t.key !== null));
      assert.equal(a.opening, b.opening);
      assert.ok(!repeated.has(key));
      repeated.set(key, a);
    }
  }
  assert.deepEqual(take(), { learned: repeated.size });
  const trials = repeated.size ? learn.concat(study.compare.map(trial)) : learn;
  assert.deepEqual(take(), { complete: study.version });
  assert.equal(i, records.length);
  const rows = trials.map(({ opening, turns, ...row }) => {
    const other = trials.find(t => pair(row, t));
    const qualified = [...repeated.values()].find(t => task(t, row));
    for (const t of turns) {
      const source = repeated.get(t.key);
      if (source) {
        assert.ok(task(source, row) && t.dispatch === source.turns.length);
        assert.deepEqual(turns.slice(0, t.dispatch).map(s => s.key), source.turns.map(s => s.key));
        assert.equal(opening, source.opening);
      }
      assert.equal(t.eligible, !!source && row.arm !== 'learn');
    }
    const hit = turns.find(t => t.eligible);
    const prefixMatched = !!hit && hit.key === other.turns[hit.dispatch - 1]?.key;
    return { ...row, matched: opening === other.opening, repeated: !!qualified,
      eligibleAt: hit?.dispatch ?? null, prefixMatched };
  });
  return verify(study, { version: study.version, learned: repeated.size, rows });
}

export function verify(study, evidence) {
  keys(evidence, ['version','learned','rows']);
  const { rows, learned } = evidence;
  assert.equal(evidence.version, study.version);
  assert.ok(Number.isSafeInteger(learned) && learned >= 0 && learned <= study.learn.length / 2);
  const schedule = learned ? study.learn.concat(study.compare) : study.learn;
  assert.ok(Array.isArray(rows) && rows.length === schedule.length);
  for (const [i, r] of rows.entries()) {
    const block = schedule[i];
    keys(r, [...Object.keys(block), ...fields, 'matched','repeated','eligibleAt','prefixMatched']);
    for (const [name, value] of Object.entries(block)) assert.equal(r[name], value);
    assert.ok(flags.every(k => typeof r[k] === 'boolean'));
    assert.ok(['complete','limit','invalid','exit','unmetered'].includes(r.status));
    assert.ok(r.status === 'unmetered' ? faults.includes(r.failure) : r.failure === null);
    assert.ok(Array.isArray(r.calls) && Array.isArray(r.tools) && step(r) > 0 && step(r) <= study.plan.limit);
    if (r.eligibleAt !== null) {
      assert.ok(r.arm !== 'learn' && r.repeated && Number.isInteger(r.eligibleAt) &&
        r.eligibleAt >= 2 && r.eligibleAt <= step(r));
    }
    assert.equal(r.active, r.arm === 'adaptive' && r.eligibleAt !== null);
    for (const [j, c] of r.calls.entries()) {
      keys(c, ['input','cacheRead','cacheWrite','output','extraCost']);
      assert.ok(Object.values(c).every(n => Number.isSafeInteger(n) && n >= 0));
      const total = c.input + c.cacheRead + c.cacheWrite + c.output;
      assert.ok(Number.isSafeInteger(total) && total > c.output && c.output > 0 && c.extraCost === 0);
      const cap = r.active && j + 1 === r.eligibleAt ? 2048 : 768;
      if (c.output >= cap || total >= study.plan.context) {
        assert.ok(j + 1 === step(r) && r.status === 'limit');
      }
    }
    let edited = false, checked = false;
    for (const t of r.tools) {
      keys(t, ['tool','ok']);
      assert.ok(names.includes(t.tool) && typeof t.ok === 'boolean' && !(t.tool === 'invalid' && t.ok));
      if (t.tool === 'write_file' && t.ok) { edited = true; checked = false; }
      if (t.tool === 'check' && t.ok && edited) checked = true;
    }
    assert.equal(r.edited, edited);
    assert.ok(!r.working || edited);
    assert.equal(r.verified, checked);
    assert.equal(r.passed, r.status === 'complete' && checked && r.working);
  }
  assert.equal(rows.filter(r => r.arm === 'learn' && r.repeated).length, learned * 2);
  for (const r of rows) {
    const peer = rows.find(t => pair(r, t));
    assert.equal(r.matched, peer.matched);
    const training = rows.find(t => t.arm === 'learn' && task(t, r));
    assert.equal(r.repeated, training.repeated);
    if (r.arm === 'learn' && r.repeated) {
      assert.ok(candidate(r) && r.matched && step(r) > 1 && step(r) === step(peer));
      assert.deepEqual(r.tools, peer.tools);
    }
    if (r.eligibleAt !== null) {
      assert.equal(r.eligibleAt, step(training));
      assert.deepEqual(r.tools.slice(0, training.tools.length), training.tools);
    }
    assert.equal(r.prefixMatched, r.eligibleAt !== null && peer.eligibleAt === r.eligibleAt);
    if (r.prefixMatched) assert.ok(r.matched);
  }
  return evidence;
}

export function recovered(rows) {
  return rows.filter(r => {
    if (!r.active || !r.prefixMatched || r.calls.length < r.eligibleAt) return false;
    const baseline = rows.find(t => pair(r, t));
    return baseline.failure === 'tool-json' && step(baseline) === r.eligibleAt;
  });
}
