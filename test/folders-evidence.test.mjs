import assert from 'node:assert/strict';
import test from 'node:test';
import { sha256 } from '../eval/run.mjs';
import { protocol, source } from '../eval/agent/folders/run.mjs';
import { grade, writingRange } from '../eval/agent/folders/scoring.mjs';
import { verify } from '../eval/agent/folders/evidence.mjs';
import { inspect, compare } from '../eval/agent/folders/diagnose.mjs';

const study = await protocol();
const ballot = Array(4).fill(true);
const votes = [ballot, ballot, ballot];
const saved = kind => ({ tool: 'write_file', ok: true, bytes: 6, at: 1, kind });

test('public folder observations reproduce the two price comparisons, unknown call and failure counts', async () => {
  const raw = await source('evidence.json');
  const extra = await source('fences.json');
  assert.equal(sha256(raw), '3ff8ae8967622799e18762a0e14fa0a2141176b3aed32b7aa185b2566f19e3af');
  assert.equal(sha256(extra), '7900147c7da251cbf72bc7f768170ed585ddaa49171d670d515ceda258004f0b');
  const data = JSON.parse(raw);
  const { rows } = data;
  const results = verify(study, data);
  const [codex, claude] = results.filter(x => x.repeat === 'all' && x.workload === 'all');
  assert.ok(results.every(r => !r.gained && !r.lost && !r.meetsTarget && !r.meetsStretch));
  assert.equal(rows.flatMap(r => r.calls).length, 379);
  assert.equal(rows.filter(r => r.status === 'limit').length, 4);
  assert.deepEqual(rows.filter(r => r.status === 'unmetered').map(r => [r.agent, r.id, r.repeat, r.calls.length, r.problem]),
    [['codex', 'code-06', 2, 3, 'tool-json']]);
  assert.deepEqual([codex.baseline.passes, codex.optimized.passes, codex.savings], [2, 2, null]);
  assert.deepEqual([claude.baseline.passes, claude.optimized.passes], [4, 4]);
  assert.equal((100 * claude.savings).toFixed(1), '15.3');
  assert.equal((100 * claude.fullSavings).toFixed(1), '14.8');
  assert.equal(rows.filter(r => r.working).length, 7);
  assert.equal(rows.filter(r => r.pass && r.id.startsWith('code-')).length, 0);
  const writing = rows.filter(r => r.id.startsWith('writing-'));
  assert.equal(new Set(writing.map(r => r.review)).size, 18);
  assert.equal(writing.filter(r => {
    const [lo, hi] = writingRange(study.items.find(t => t.id === r.id));
    return r.words < lo || r.words > hi;
  }).length, 30);
  const notes = compare(rows, JSON.parse(extra));
  assert.deepEqual(notes.map(n => n.recovered), [4, 0, 0, 3]);
});

test('exploratory fence diagnosis preserves exact grading and distinguishes wrong values', () => {
  const item = study.items.find(t => t.id === 'extraction-01');
  const raw = JSON.stringify(item.expected);
  const wrap = text => '\x60\x60\x60json\n' + text + '\n\x60\x60\x60';
  assert.deepEqual(inspect(item, raw), { changed: false, matches: true });
  assert.deepEqual(inspect(item, wrap(raw)), { changed: true, matches: true });
  assert.deepEqual(inspect(item, 'Answer\n' + wrap(raw)), { changed: false, matches: false });
  assert.deepEqual(inspect(item, wrap(raw.replace('8450', '8'))), { changed: true, matches: false });
  const key = { agent: 'codex', arm: 'baseline', id: item.id, repeat: 1 };
  const row = { ...key, pass: false, status: 'complete' };
  const note = { ...key, changed: true, matches: true };
  assert.equal(compare([row], [note])[0].recovered, 1);
  assert.equal(row.pass, false);
  assert.throws(() => compare([row], [{ ...note, changed: false }]));
  assert.throws(() => compare([row], [{ ...note, answer: raw }]));
});

test('the 18 native openings are unchanged, two repeats reverse time and both clients run each setup first', () => {
  assert.equal(study.planSha256, '64c432d2682d3b254f55dd138d9637d5ab0b090fba6015b9691ce594c03a08e3');
  assert.equal(study.blocks.length, 8);
  assert.equal(study.items.filter(i => !i.cwd).length, 4);
  for (const agent of ['codex', 'claude']) {
    const [a, b, c, d] = study.blocks.filter(t => t.agent === agent);
    assert.equal(a.arm, d.arm);
    assert.equal(b.arm, c.arm);
    assert.notEqual(a.arm, b.arm);
    assert.deepEqual(a.schedule, b.schedule);
    assert.deepEqual(c.schedule, d.schedule);
    assert.deepEqual(d.schedule, a.schedule.toReversed());
    assert.equal(new Set(a.schedule.map(t => t.request)).size, 18);
  }
});

test('a correct source file alone cannot satisfy a request to add regression tests', async () => {
  const item = study.items[0];
  const answer = JSON.stringify({ source: item.reference, tests: JSON.stringify(item.examples) });
  const row = { status: 'complete', tools: [saved('source'), saved('tests')], answer };
  assert.ok((await grade(item, row)).pass);
  for (const change of [
    { status: 'limit' }, { tools: [saved('source')] },
    { answer: JSON.stringify({ source: item.reference, tests: '[]' }) },
    { answer: JSON.stringify({ source: item.reference, tests: JSON.stringify(item.examples.slice(0, 1)) }) },
  ]) {
    const attempt = await grade(item, { ...row, ...change });
    assert.equal(attempt.working, true);
    assert.equal(attempt.pass, false);
  }
});

test('reviewers cannot waive a hard word limit, failed delivery or another missing criterion', async () => {
  for (const item of study.items.filter(t => t.workload === 'writing')) {
    const [lo, hi] = writingRange(item);
    for (const n of [lo - 1, lo, hi, hi + 1]) {
      const row = { answer: 'word '.repeat(n), status: 'complete' };
      assert.equal((await grade(item, row, votes)).pass, n === lo || n === hi);
      const lost = [false, true, true, true];
      assert.equal((await grade(item, row, [lost, lost, ballot])).pass, false);
      assert.equal((await grade(item, { ...row, status: 'exit' })).pass, false);
    }
  }
});

function synthetic() {
  const rows = study.blocks.flatMap(({ agent, arm, repeat, schedule }) => schedule.map(({ id }) => {
    const row = { agent, arm, repeat, id, pass: true, status: 'complete', tools: [],
      calls: [{ input: 120, output: 25, cacheRead: 50, cacheWrite: 0, extraCost: 0 }] };
    if (id.startsWith('writing-')) Object.assign(row, { words: [51, 58, 43, 60][Number(id.at(-1)) - 1],
      review: Number(id.at(-1)) - 1, votes: structuredClone(votes) });
    if (id.startsWith('code-')) {
      const required = id === 'code-06' ? 5 : 4;
      Object.assign(row, { tools: [saved('source'), saved('tests')], working: true, validTests: true,
        coverage: required, required, added: required, failed: 0 });
    }
    return row;
  }));
  return { rows, planSha256: study.planSha256 };
}

test('the public record excludes private fields and recomputes coverage, review and delivery gates', () => {
  assert.equal(verify(study, synthetic()).length, 30);
  for (const change of [
    r => { r[0].answer = 'private'; }, r => { r[0].calls[0].raw = 'private'; },
    r => { r[0].tools[0].path = 'private'; }, r => { r[0].tools[1].kind = 'root'; },
    r => { r[0].coverage--; }, r => { r[0].failed = 1; }, r => { r[0].tools.pop(); },
    r => { r[3].words = 2; }, r => { r[3].votes[2][0] = false; }, r => r.reverse(),
  ]) {
    const invalid = synthetic();
    change(invalid.rows);
    assert.throws(() => verify(study, invalid));
  }
});
