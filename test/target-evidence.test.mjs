import assert from 'node:assert/strict';
import test from 'node:test';
import { reviewForm, record, verify } from '../eval/agent/target/evidence.mjs';

const usage = () => ({ input: 20, output: 7, cacheRead: 50, cacheWrite: 3, extraCost: 0 });
const rubric = ['one', 'two', 'three', 'four'];
const items = [
  { id: 'label', workload: 'classification', expected: 'Yes' },
  { id: 'object', workload: 'extraction', expected: { id: '02', items: [2], available: false } },
  { id: 'range', workload: 'writing', rubric, lo: 3, hi: 4 },
  { id: 'free', workload: 'writing', rubric },
].map(task => ({ ...task, request: 'private request ' + task.id }));
const sample = [
  ['Yes', '{"available":false,"items":[2],"id":"02"}', 'One … Two — 三', 'short'],
  ['yes', '{"id":"02","items":[2],"available":0}', 'One two three four', 'short'],
  ['Yes.', '{"id":"03","items":[2],"available":false,"\\u0069d":"02"}', 'One two', 'One … Two — 三'],
];
const blocks = ['baseline', 'short', 'target'].map(arm => ({
  agent: 'codex', arm, repeat: 1, schedule: items.map(t => t.id),
}));
const study = { plan: { output: 768, context: 12288 }, planSha256: 'a'.repeat(64), items, blocks };
const ledger = () => blocks.flatMap(({ agent, arm, repeat, schedule }, i) =>
  schedule.map((id, j) => ({ agent, arm, repeat, id, status: 'complete', calls: [usage()], answer: sample[i][j] })));
const votes = ['0111', '1011', '1101'];
function forms(rows) {
  const list = reviewForm(study, rows);
  return votes.map(checks => list.map(r => ({ ...r, checks: r.answer.trim() ? checks : '0000' })));
}
const grade = rows => record(study, rows, forms(rows));

test('target grading keeps anonymous replies separate by task and requires both rubric and range', async () => {
  const rows = ledger();
  const panel = forms(rows);
  assert.equal(panel[0].length, 5);
  for (const row of panel[0]) assert.deepEqual(Object.keys(row).sort(),
    ['answer', 'checks', 'key', 'request', 'rubric', 'words']);
  const data = await record(study, rows, panel);
  assert.deepEqual(data.rows.map(t => t.success), [
    true, true, true, true, false, false, true, true, false, false, false, true,
  ]);
  assert.equal(data.reviews[data.rows[2].review].words, 3);
  assert.equal(data.rows[3].review, data.rows[7].review);
  assert.notEqual(data.rows[2].review, data.rows[11].review);
  assert.doesNotMatch(JSON.stringify(data), /private request|One two|三|answer|rubric|checks|key/);
  assert.equal(verify(study, data), data);
  rows[0].calls[0].input = 99999;
  assert.equal(data.rows[0].calls[0].input, 20);
  panel[0].find(r => r.answer === 'short').checks = '1011';
  const split = await record(study, ledger(), panel);
  assert.equal(split.rows[3].success, false);
  assert.equal(split.rows[7].success, false);
  const longer = ledger();
  longer[2].answer = 'One two three four five';
  assert.equal((await grade(longer)).rows[2].success, false);
});

test('complete blanks fail, unmetered calls lack prices and metered failures retain usage', async () => {
  const rows = ledger();
  rows[2].answer = '';
  rows[3].status = 'unmetered';
  rows[3].calls = [];
  rows[3].answer = '';
  Object.assign(rows[6], { status: 'limit', answer: '' });
  Object.assign(rows[7], { status: 'exit', answer: '' });
  const data = await grade(rows);
  assert.deepEqual(data.reviews[data.rows[2].review], { id: 'range', words: 0, votes: ['0000', '0000', '0000'] });
  for (const i of [2, 3, 6, 7]) {
    assert.equal(data.rows[i].success, false);
    assert.deepEqual(data.rows[i].calls, i === 3 ? [] : [usage()]);
    if (i !== 2) assert.equal(data.rows[i].review, null);
  }
  const panel = forms(rows);
  panel[2].find(r => !r.answer).checks = '1111';
  await assert.rejects(record(study, rows, panel), /Blank/);
  rows[7].answer = 'unavailable';
  assert.throws(() => reviewForm(study, rows));
});

test('private reviews must preserve all anonymous inputs and grade every criterion', async () => {
  const rows = ledger();
  for (const change of [
    panel => panel.pop(),
    panel => delete panel[0],
    panel => panel[0].pop(),
    panel => panel[0].reverse(),
    panel => panel[1][0].answer += ' extra',
    panel => panel[0][0].words++,
    panel => delete panel[0][0].checks,
    panel => panel[1][0].checks = '110',
    panel => panel[2][1].notes = 'private',
  ]) {
    const panel = forms(rows);
    change(panel);
    await assert.rejects(record(study, rows, panel), undefined, String(change));
  }
  rows[0].answer = ' Yes ';
  assert.equal((await grade(rows)).rows[0].success, true);
  rows[0].delivered = 'Yes';
  assert.throws(() => reviewForm(study, rows));
});

test('public verification rejects changed schedules, sparse charges, leaks and mismatched votes', async () => {
  const original = await grade(ledger());
  for (const change of [
    data => data.planSha256 = 'b'.repeat(64),
    data => data.path = 'private',
    (_, rows) => rows[1].answer = 'private',
    (_, rows) => rows[0].agent = 'claude',
    (_, rows) => rows[0].repeat++,
    (_, rows) => rows[0].arm = 'short',
    (_, rows) => rows.reverse(),
    (_, rows) => rows[1] = rows[0],
    (_, rows) => rows.pop(),
    (_, rows) => rows.push(rows[0]),
    (_, rows) => delete rows[0],
    (_, rows) => rows[0].calls = [],
    (_, rows) => delete rows[0].calls[0],
    (_, rows) => rows[0].calls.push(usage()),
    (_, rows) => rows[0].calls[0].key = 'private',
    (_, rows) => rows[0].calls[0].output = 0,
    (_, rows) => rows[0].calls[0].output = 769,
    (_, rows) => rows[0].calls[0].extraCost = 1,
    (_, rows) => rows[0].calls[0].cacheWrite = -1,
    (_, rows) => rows[0].calls[0].cacheRead = 0.5,
    (_, rows) => rows[0].calls[0].input = 12288,
    (_, rows) => rows[0].status = 'unmetered',
    (_, rows) => rows[0].status = 'exit',
    (_, rows) => rows[0].success = 1,
    (_, rows) => rows[0].review = 0,
    (_, rows) => rows[2].review = rows[3].review,
    (_, rows) => Object.assign(rows[2], { review: null, success: false }),
    (_, rows) => rows[2].success = false,
    (_, rows) => rows[2].review = -1,
    (_, rows) => rows[2].review = 20,
    (data, rows) => data.reviews[rows[2].review].words = 1,
    (data, rows) => data.reviews[rows[2].review].votes[0] = '0000',
    data => data.reviews[0].notes = 'private',
    data => delete data.reviews[1],
    data => delete data.reviews[0].votes[1],
    data => data.reviews[0].votes[0] = '011x',
    data => data.reviews.push(data.reviews[0]),
  ]) {
    const trial = structuredClone(original);
    change(trial, trial.rows);
    assert.throws(() => verify(study, trial), undefined, String(change));
  }
});

test('only a bare function passing every executable case without mutation earns credit', async () => {
  const tests = Array.from({ length: 8 }, (_, i) => ({ input: [i], expected: i }));
  const item = { id: 'fix', request: 'repair', workload: 'code', tests };
  const mini = { ...study, items: [item], blocks: blocks.map(b => ({ ...b, schedule: ['fix'] })) };
  const fn = 'function solve(x) { return x[0]; }';
  const answers = [fn, '\x60\x60\x60js\n' + fn + '\n\x60\x60\x60', 'function solve(x) { return x.shift(); }'];
  const rows = mini.blocks.map(({ schedule, ...b }, i) => ({
    ...b, id: 'fix', status: 'complete', calls: [usage()], answer: answers[i],
  }));
  const data = await record(mini, rows, [[], [], []]);
  assert.deepEqual(data.rows.map(t => t.success), [true, false, false]);
});
