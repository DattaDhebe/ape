import assert from 'node:assert/strict';
import test from 'node:test';
import { record, reviewForm, verify } from '../eval/agent/concise/score.mjs';

// These cases are synthetic. Keep the scorer independent of the study panel.
const study = {
  planSha256: 'f'.repeat(64),
  plan: {
    uses: 200, repeats: 2, output: 512, context: 12288, unwrap: true,
    setup: { baseline: 0, optimized: 0 }, rates: { input: 1, cacheRead: 0.1, cacheWrite: 1.25, output: 4 },
  },
  items: ['code', 'extraction', 'classification', 'writing'].flatMap(workload =>
    [1, 2, 3, 4].map(i => ({
      workload, id: workload + '-0' + i, request: 'Synthetic ' + workload + ' request ' + i,
      ...(workload === 'code' ? { tests: [
        { input: 3, expected: 9, preserveInput: true }, { input: -2, expected: 4, preserveInput: true },
      ] } : workload === 'extraction' ? { expected: { item: 'rubber', count: 7, ready: true } } :
        workload === 'classification' ? { expected: 'RESTOCK' } :
          { lo: 15, hi: 25, rubric: ['Detail', 'Timing', 'Tone', 'Signoff'] }),
    }))),
};

const fee = n => ({ input: n - 4, cacheRead: 0, cacheWrite: 0, output: 1, extraCost: 0 });
const review = (id, words = 15) => ({ id, words, votes: ['1111', '1011', '0111'] });
const failed = { raw: false, first: false, success: false };
function perfect() {
  const rows = [];
  const reviews = study.items.filter(t => t.workload === 'writing').map(t => review(t.id));
  for (const agent of ['codex', 'claude']) for (const arm of ['baseline', 'optimized']) {
    for (const repeat of [1, 2]) for (const { id, workload } of study.items) {
      rows.push({ agent, arm, repeat, id, status: 'complete', calls: [fee(arm === 'baseline' ? 1000 : 500)],
        raw: true, first: true, success: true, changed: false,
        review: workload === 'writing' ? reviews.findIndex(r => r.id === id) : null });
    }
  }
  return { planSha256: study.planSha256, rows, reviews };
}

const select = (rows, id, arm = 'optimized', repeat = 1) =>
  rows.find(r => r.agent === 'codex' && r.arm === arm && r.id === id && r.repeat === repeat);
const pick = (groups, workload = 'all', repeat = 'all', agent = 'codex') =>
  groups.find(g => g.agent === agent && g.workload === workload && g.repeat === repeat);
const near = (value, expected) => assert.ok(Math.abs(value - expected) < 1e-12);
const draft = n => 'Private-answer ' + 'word '.repeat(n - 1);
const body = 'function solve(n) { return n * n; }';
const fence = (text, lang = 'JS') => ' \n\x60\x60\x60' + lang + ' \r\n' + text + '\r\n\x60\x60\x60\n';
const write = (ledger, id, answer, delivered = answer) =>
  Object.assign(select(ledger, id), { answer, delivered });
function trials() {
  return perfect().rows.map(({ agent, arm, id, repeat, status, calls }) => {
    const { workload, expected } = study.items.find(t => t.id === id);
    const answer = workload === 'writing' ? draft(15) : workload === 'extraction' ? JSON.stringify(expected) :
      workload === 'classification' ? expected : 'Missing response';
    return { agent, arm, id, repeat, status, calls, answer, delivered: answer, trace: 'local diagnostic' };
  });
}
const ballots = form => ['1111', '1011', '0111'].map(checks => form.map(item => ({ ...item, checks })));

test('one-call scores preserve the complete paired schedule and exact price thresholds', () => {
  const data = perfect();
  const groups = verify(study, data);
  assert.equal(groups.length, 30);
  assert.deepEqual(verify(study, { ...data, rows: data.rows.toReversed() }), groups);
  assert.ok(groups.every(g => g.meetsTarget && g.meetsStretch && !g.inconclusive));
  assert.equal(pick(groups).baseline.attempts, 32);
  assert.equal(pick(groups, 'writing').optimized.passes, 8);
  assert.equal(pick(groups, 'code', 2, 'claude').baseline.first, 4);
  for (const r of data.rows) if (r.arm === 'optimized') r.calls = [fee(700)];
  for (const g of verify(study, data)) {
    assert.equal(g.savings, 0.3);
    assert.equal(g.fullSavings, 0.3);
    assert.ok(g.meetsTarget && !g.meetsStretch);
    assert.equal(g.optimized.firstAttemptAccuracy, g.optimized.eventualSuccess);
    assert.equal(g.optimized.retries, 0);
  }
});

test('price all disjoint token categories, failed calls and matched regressions even with unchanged accuracy', () => {
  const data = perfect();
  Object.assign(select(data.rows, 'code-01', 'baseline'), failed);
  Object.assign(select(data.rows, 'code-02'), failed, { status: 'exit', calls: [
    { input: 11, cacheRead: 40, cacheWrite: 4, output: 4, extraCost: 0 },
  ] });
  const groups = verify(study, data);
  const g = pick(groups, 'code', 1);
  const b = g.optimized;
  assert.equal(b.first, 3);
  assert.equal(b.passes, 3);
  assert.equal(b.firstAttemptAccuracy, 0.75);
  assert.equal(b.calls, 4);
  assert.equal(b.input, 1499);
  assert.equal(b.output, 7);
  near(b.knownCost, 1536 / 1e6);
  near(b.fullKnownCost, 1571 / 1e6);
  near(b.costPerSuccess, 1536 / 3e6);
  near(b.fullCostPerSuccess, 1571 / 3e6);
  assert.deepEqual([g.gained, g.lost, g.rawGained, g.rawLost], [1, 1, 1, 1]);
  assert.ok(g.savings > 0.5 && !g.meetsTarget);
  assert.ok(pick(groups, 'code', 2).meetsTarget);
  assert.ok(pick(groups, 'code').inconclusive && !pick(groups).meetsTarget);
});

test('an unknown charge retains known spend and invalidates only that client and repeat plus pooled comparisons', () => {
  const data = perfect();
  Object.assign(select(data.rows, 'code-03'), failed, { status: 'unmetered', calls: [] });
  const groups = verify(study, data);
  const code = pick(groups, 'code', 1);
  assert.equal(code.optimized.missing, 1);
  assert.equal(code.optimized.calls, 3);
  assert.equal(code.optimized.firstAttemptAccuracy, 3 / 4);
  near(code.optimized.knownCost, 1500 / 1e6);
  assert.equal(code.optimized.costPerSuccess, null);
  assert.equal(code.optimized.fullCostPerSuccess, null);
  for (const g of groups) {
    const incomplete = g.agent === 'codex' && g.repeat !== 2;
    assert.equal(g.inconclusive, incomplete);
    assert.equal(g.cacheMismatch, incomplete);
    assert.equal(g.savings === null, incomplete);
    assert.equal(g.fullSavings === null, incomplete);
    assert.equal(g.meetsTarget, !incomplete);
  }
});

test('zero successes, a costly repeat or losing the cache discount each block the pooled target', () => {
  const data = perfect();
  for (const i of [1, 2, 3, 4]) {
    Object.assign(select(data.rows, 'code-0' + i), failed);
    for (const n of [1, 2]) {
      select(data.rows, 'classification-0' + i, 'optimized', n).calls = [{ ...fee(4), cacheRead: 996 }];
      select(data.rows, 'extraction-0' + i, 'optimized', n).calls = [fee(n === 1 ? 100 : 900)];
    }
  }
  const groups = verify(study, data);
  const code = pick(groups, 'code', 1);
  assert.ok(code.inconclusive && code.optimized.knownCost > 0);
  assert.equal(code.optimized.costPerSuccess, null);
  assert.equal(code.savings, null);
  assert.ok(!pick(groups, 'code').meetsTarget);
  const extraction = pick(groups, 'extraction');
  assert.equal(extraction.savings, 0.5);
  assert.ok(extraction.inconclusive && !extraction.meetsTarget);
  const classification = pick(groups, 'classification');
  assert.ok(classification.savings > 0.5 && !classification.meetsTarget);
  assert.equal(classification.fullSavings, 0);
  assert.ok(!pick(groups).meetsTarget);
});

test('blind reviews deduplicate by task and answer and require exactly three four-bit assessments', async () => {
  const ledger = trials();
  const form = reviewForm(study, ledger);
  assert.equal(form.length, 4);
  assert.deepEqual(reviewForm(study, ledger.toReversed()), form);
  assert.deepEqual(Object.keys(form[0]).sort(), ['answer', 'checks', 'key', 'request', 'rubric', 'words']);
  for (const modify of [f => f.pop(), f => f[0].reverse(), f => { f[1][0].checks = '110'; },
    f => { f[1][0].words++; }, f => { f[2][0].request = 'altered'; }, f => { f[0][0].notes = 'extra'; }]) {
    const votes = ballots(form);
    modify(votes);
    await assert.rejects(record(study, ledger, votes));
  }
});

test('grade bare executable fixes, exact objects and labels, inclusive length and majority per criterion', async () => {
  const ledger = trials();
  write(ledger, 'code-01', fence(body), body);
  write(ledger, 'code-02', body);
  write(ledger, 'code-03', fence(body));
  write(ledger, 'code-04', 'function solve(n) { return 9; }');
  const object = ' {\r\n"item":"rubber","count":7,"ready":true} ';
  write(ledger, 'extraction-01', fence(object, 'json'), object);
  write(ledger, 'extraction-02', '{"item":"rubber","count":7,"count":7,"ready":true}');
  write(ledger, 'extraction-03', '{"item":"rubber","count":7.0,"ready":true}');
  write(ledger, 'extraction-04', '{"item":"rubber","count":7,"ready":"true"}');
  write(ledger, 'classification-01', 'restock');
  write(ledger, 'classification-02', ' RESTOCK ');
  write(ledger, 'writing-01', draft(25));
  write(ledger, 'writing-02', draft(26));
  write(ledger, 'writing-03', draft(14));
  write(ledger, 'writing-04', draft(16));
  const forms = ballots(reviewForm(study, ledger));
  for (const form of forms.slice(0, 2)) form.find(r => r.words === 16).checks = '1110';
  const data = await record(study, ledger, forms);
  for (const id of ['code-01', 'code-02', 'extraction-01', 'classification-02', 'writing-01']) {
    assert.equal(select(data.rows, id).success, true);
  }
  for (const id of ['code-03', 'code-04', 'extraction-02', 'extraction-03', 'extraction-04', 'classification-01',
    'writing-02', 'writing-03', 'writing-04']) assert.equal(select(data.rows, id).first, false);
  const groups = verify(study, data);
  const code = pick(groups, 'code', 1);
  assert.equal(code.optimized.rawPasses, 1);
  assert.equal(code.optimized.first, 2);
  assert.equal(code.optimized.changed, 1);
  assert.equal(code.optimized.recovered, 1);
  assert.equal(code.optimized.calls, 4);
  const writing = pick(groups, 'writing', 1).optimized;
  assert.equal(writing.inRange, 2);
  assert.equal(writing.rubric, 3);
  assert.equal(writing.passes, 1);
  const publicText = JSON.stringify(data);
  for (const marker of ['Private-answer', 'Synthetic', 'function solve', 'detail', 'diagnostic', 'rubber']) {
    assert.ok(!publicText.includes(marker));
  }
});

test('reject unauthorized delivery edits in the private run and anonymous replay', () => {
  const ledger = trials();
  const disabled = { ...study, plan: { ...study.plan, unwrap: false } };
  write(ledger, 'code-01', fence(body), body);
  assert.throws(() => reviewForm(disabled, ledger));
  const data = perfect();
  Object.assign(select(data.rows, 'code-01'), { raw: false, changed: true });
  assert.throws(() => verify(disabled, data));
  for (const input of [fence(body, 'json'), fence(body + ' '), 'prose\n' + fence(body), fence(fence(body)),
    body + ' ', fence(body) + '\npostscript']) {
    write(ledger, 'code-01', input, body);
    assert.throws(() => reviewForm(study, ledger));
  }
  for (const [id, arm] of [['code-01', 'baseline'], ['classification-01'], ['writing-03']]) {
    const records = trials();
    Object.assign(select(records, id, arm), { answer: fence(body, ''), delivered: body });
    assert.throws(() => reviewForm(study, records));
    const invalid = perfect();
    Object.assign(select(invalid.rows, id, arm), { raw: false, changed: true });
    assert.throws(() => verify(study, invalid));
  }
  const incomplete = trials();
  select(incomplete, 'code-01').status = 'limit';
  assert.throws(() => reviewForm(study, incomplete));
});

test('reject extra fields, malformed charges, partial pairs, invalid reviews and inconsistent grades', () => {
  for (const modify of [d => d.rows.pop(), d => { d.rows[0] = d.rows[1]; }, d => { d.planSha256 = 'b'.repeat(64); },
    d => { d.rows[0].answer = 'private'; }, d => { d.rows[0].calls[0].secret = 'secret'; },
    d => { d.reviews[0].key = 'hash'; }, d => { d.reviews[0].words = 7; }, d => { d.reviews[0].votes.pop(); },
    d => { d.reviews.push(review('writing-03')); }, d => { d.reviews[0].id = 'writing-04'; },
    d => { d.rows[0].first = false; }, d => { d.rows[0].repeat = 3; }, d => { d.rows[0].raw = false; },
    d => { d.rows[0].calls.push(fee(500)); }, d => { d.rows[0].calls = []; },
    d => { d.rows[0].status = 'unmetered'; }, d => { d.rows[0].status = 'exit'; }]) {
    const data = perfect();
    modify(data);
    assert.throws(() => verify(study, data));
  }
  for (const charge of [{ input: -1 }, { output: 0 }, { cacheRead: NaN }, { cacheWrite: 0.5 },
    { input: 12288 }, { output: 513 }, { extraCost: 1 }]) {
    const data = perfect();
    Object.assign(data.rows[0].calls[0], charge);
    assert.throws(() => verify(study, data));
  }
  for (const invalid of [{ uses: 1 }, { repeats: 3 }, { setup: { baseline: 0, optimized: 0.1 } },
    { rates: { ...study.plan.rates, output: -1 } }]) {
    assert.throws(() => verify({ ...study, plan: { ...study.plan, ...invalid } }, perfect()));
  }
});
