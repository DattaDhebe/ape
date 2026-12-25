import assert from 'node:assert/strict';
import test from 'node:test';
import controls from '../eval/agent/length/controls.json' with { type: 'json' };
import { record, reviewForm, verify } from '../eval/agent/length/evidence.mjs';

const writing = Array.from({ length: 12 }, (_, n) => ({
  id: 'case-' + n, workload: 'writing', request: 'Draft notice ' + n + ' in 16 to 20 words.',
  lo: 16, hi: 20, rubric: ['Fact one', 'Fact two', 'Tone', 'Accuracy'],
}));
const study = {
  planSha256: 'a'.repeat(64), items: [...writing, ...controls],
  plan: { uses: 200, repeats: 2, output: 2048, context: 24576,
    rates: { input: 1, output: 4, cacheRead: 0.1, cacheWrite: 1.25 } },
};
const answer = n => 'Unpublished-draft ' + 'word '.repeat(n - 1);
const charge = () => ({ input: 140, cacheRead: 60, cacheWrite: 0, output: 38, extraCost: 0 });
const select = (ledger, id) => ledger.find(row => row.agent === 'codex' && row.arm === 'optimized' &&
  row.repeat === 1 && row.id === id);
function trials() {
  const rows = [];
  for (const agent of ['codex', 'claude']) for (const arm of ['baseline', 'optimized']) {
    for (const repeat of [1, 2]) for (const { id, workload, expected, reference } of study.items) {
      const text = workload === 'writing' ? answer(16) : workload === 'code' ? reference :
        workload === 'classification' ? expected : JSON.stringify(expected);
      rows.push({ agent, arm, repeat, id, status: 'complete', answers: [text], calls: [charge()],
        log: 'private diagnostic' });
    }
  }
  return rows;
}

const votes = original => ['1111', '1011', '0111'].map(checks => original.map(r => ({ ...r, checks })));
const writingGroup = results => results.find(r => r.agent === 'codex' && r.workload === 'writing' && r.repeat === 1);

test('review each distinct writing response per task once, hide origins and preserve identical repeated calls', () => {
  const ledger = trials();
  const retry = select(ledger, 'case-0');
  retry.answers = [answer(16), answer(16)];
  retry.calls.push(charge());
  const form = reviewForm(study, ledger);
  assert.equal(form.length, 12);
  assert.deepEqual(form, reviewForm(study, ledger.toReversed()));
  for (const r of form) {
    assert.deepEqual(Object.keys(r).sort(), ['answer', 'checks', 'key', 'request', 'rubric', 'words']);
    assert.equal(r.words, 16);
    assert.equal(r.checks, '');
  }
  retry.answers.pop();
  assert.throws(() => reviewForm(study, ledger));
});

test('reviewers may edit only the four binary checks on each blinded entry', async () => {
  const ledger = trials();
  const original = reviewForm(study, ledger);
  for (const modify of [f => f.pop(), f => f[0].reverse(), f => { f[1][0].checks = '101'; },
    f => { f[2][0].answer = 'substituted'; }, f => { f[2][0].words++; }, f => { f[0][0].notes = 'extra'; }]) {
    const forms = votes(original);
    modify(forms);
    await assert.rejects(record(study, ledger, forms));
  }
});

test('strict grade combines inclusive length, per-criterion majority and actual delivery on both calls', async () => {
  const ledger = trials();
  const retry = (id, first, last) => {
    const row = select(ledger, id);
    row.answers = [answer(first), answer(last)];
    row.calls.push(charge());
  };
  retry('case-0', 15, 20);
  retry('case-1', 21, 17);
  retry('case-2', 15, 15);
  Object.assign(select(ledger, 'case-3'), { status: 'unmetered', answers: [answer(15)] });
  select(ledger, 'case-4').answers = ['  '];
  select(ledger, 'case-5').status = 'exit';
  const forms = votes(reviewForm(study, ledger));
  for (const form of forms.slice(0, 2)) {
    const last = form.find(r => r.request === writing[1].request && r.words === 17);
    last.checks = '1110';
  }
  const data = await record(study, ledger, forms);
  const recovered = select(data.rows, 'case-0');
  assert.equal(recovered.first, false);
  assert.equal(recovered.success, true);
  assert.equal(select(data.rows, 'case-1').success, false);
  assert.equal(new Set(select(data.rows, 'case-2').reviews).size, 1);
  assert.equal(select(data.rows, 'case-3').success, false);
  assert.deepEqual(select(data.rows, 'case-4').reviews, [null]);
  assert.equal(select(data.rows, 'case-5').first, false);
  const r = writingGroup(verify(study, data));
  assert.equal(r.optimized.first, 6);
  assert.equal(r.optimized.passes, 7);
  assert.equal(r.optimized.recovered, 1);
  assert.equal(r.optimized.writingAttempts, 12);
  assert.equal(r.optimized.writingRetries, 4);
  assert.equal(r.optimized.firstInRange, 6);
  assert.equal(r.optimized.finalInRange, 8);
  assert.equal(r.optimized.rangeRecovered, 2);
  assert.equal(r.optimized.rubricRegressed, 2);
  assert.equal(r.optimized.missing, 1);
  assert.equal(r.savings, null);
  const raw = JSON.stringify(data);
  for (const token of ['Unpublished-draft', 'private diagnostic', 'Draft notice', 'Fact one', 'function solve']) {
    assert.ok(!raw.includes(token));
  }
});

test('require unfenced working code, exact JSON and exact labels, then reject malformed public evidence', async () => {
  const ledger = trials();
  const source = select(ledger, 'code-01');
  source.answers[0] = '\x60\x60\x60js\n' + source.answers[0] + '\n\x60\x60\x60';
  select(ledger, 'code-02').answers[0] = 'function solve(n) { return n > 25 && n < 40; }';
  select(ledger, 'extraction-01').answers[0] = '{"destination":"Elm Yard","crates":5,"crates":7}';
  select(ledger, 'classification-01').answers[0] = 'cold';
  const data = await record(study, ledger, votes(reviewForm(study, ledger)));
  for (const id of ['code-01', 'code-02', 'extraction-01', 'classification-01']) {
    assert.equal(select(data.rows, id).success, false);
    assert.equal(data.rows.find(r => r.arm === 'baseline' && r.id === id).success, true);
  }
  for (const modify of [d => { d.planSha256 = 'b'.repeat(64); }, d => { d.rows[0].answer = 'text'; },
    d => { d.rows[0].calls[0].trace = 'private'; }, d => { d.reviews[0].key = 'hash'; },
    d => { d.rows[0].first = false; }, d => { d.rows[0].reviews = []; }, d => { d.rows[0].reviews[0] = -1; },
    d => { d.reviews[0].words = 1; }, d => { d.reviews[0].votes = ['1111', '1111']; },
    d => { d.reviews[0].id = 'other'; }, d => { d.reviews.push(d.reviews[0]); },
    d => { select(d.rows, 'code-01').grades = [true]; }]) {
    const invalid = structuredClone(data);
    modify(invalid);
    assert.throws(() => verify(study, invalid));
  }
});
