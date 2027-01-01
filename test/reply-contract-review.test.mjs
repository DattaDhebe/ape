import assert from 'node:assert/strict';
import test from 'node:test';
import { arms, clients, languages, workloads } from '../eval/agent/reply-contract/panel.mjs';
import { blind } from '../eval/agent/catalog/review.mjs';
import { grade, validate } from '../eval/agent/reply-contract/review.mjs';

const tasks = workloads.flatMap(workload => languages.map(language => ({
  id: workload + '-' + language, workload, language, request: 'Private request', expected: ['A', 'B', 'C', 'D'],
})));
const blocks = [1, 2, 3, 4].flatMap(round => clients.flatMap(agent =>
  arms.map(arm => ({ agent, arm, round, order: round % 2 === 0 ? tasks.toReversed() : tasks }))));
const study = { version: 'synthetic', blocks, tasks };
const fixture = () => blocks.flatMap(({ agent, arm, round, order }) =>
  order.map(({ id, workload, language }) => ({
    agent, arm, round, id, workload, language, matched: true, passed: workload !== 'writing',
    status: 'complete', calls: [{ input: 42, cacheRead: 0, cacheWrite: 0, output: 8, extraCost: 0 }],
    kind: workload === 'writing' ? 'prose' : workload === 'code' ? 'plain' : 'exact',
    working: workload === 'code', answer: workload === 'writing' ? 'Private reply' : '',
  })));
const votes = (rows, bits = ['1111', '1111', '1111']) => bits.map(value =>
  Object.fromEntries(blind(rows, tasks).items.map(({ id }) => [id, value])));
const first = (rows, workload) => rows.findIndex(r => r.workload === workload);

test('review uses a majority for each criterion and reuses identical replies within a task', () => {
  const rows = fixture(), { items } = blind(rows, tasks);
  assert.equal(items.length, 4);
  for (const item of items) assert.deepEqual(Object.keys(item).sort(), ['answer', 'id', 'request', 'rubric']);
  const ballots = votes(rows, ['0111', '1011', '1101']);
  ballots[2].W01 = '0111';
  const data = grade(study, rows, ballots);
  assert.equal(validate(study, data), data);
  assert.equal(data.rows.length, 512);
  assert.ok(!JSON.stringify(data).includes('Private'));
  for (const [i, r] of data.rows.entries()) {
    if (r.workload !== 'writing') assert.equal(data.reviews[i], null);
    else {
      assert.equal(r.passed, data.reviews[i] !== 'W01');
      assert.equal(rows[i].passed, false);
    }
  }
  assert.equal(data.rows.filter(r => !r.passed).length, 32);
});

test('all 128 distinct writing replies can be graded without lexical ID ordering assumptions', () => {
  const rows = fixture();
  for (const [i, r] of rows.entries()) if (r.answer) r.answer += i;
  const data = grade(study, rows, votes(rows));
  assert.equal(new Set(data.reviews.filter(Boolean)).size, 128);
  assert.ok(data.reviews.includes('W128') && data.rows.every(r => r.passed));
});

test('failed attempts have no review and working fenced code and wrapped answers remain misses', () => {
  const rows = fixture();
  Object.assign(rows[first(rows, 'code')], { kind: 'fenced', passed: false });
  Object.assign(rows[first(rows, 'extraction')], { kind: 'wrapped', passed: false });
  for (const r of rows.filter(r => r.workload === 'writing')) {
    Object.assign(r, { status: 'unmetered', calls: [], kind: 'failed', answer: '' });
  }
  const data = grade(study, rows, [{}, {}, {}]);
  assert.ok(data.reviews.every(id => id === null));
  assert.equal(data.rows.filter(r => !r.passed).length, 130);
  for (const workload of ['code', 'extraction']) {
    const copy = structuredClone(data);
    copy.rows[first(rows, workload)].passed = true;
    assert.throws(() => validate(study, copy));
  }
});

test('reject private fields, unexpected order, invalid labels and disconnected reviews', () => {
  const rows = fixture(), data = grade(study, rows, votes(rows)), w = first(rows, 'writing');
  for (const edit of [
    d => { d.version += '2'; }, d => { d.logs = []; }, d => { d.rows[0].answer = ''; },
    d => { d.rows[0].calls[0].note = ''; }, d => { d.rows.reverse(); },
    d => { d.rows[w].passed = false; }, d => { d.rows[w].kind = 'failed'; },
    d => { d.rows[w].working = true; }, d => { d.rows[0].kind = 'exact'; },
    d => { d.reviews[w] = null; }, d => { d.reviews[w] = d.reviews[w + 1]; },
    d => { d.reviews[0] = d.reviews[w]; }, d => { d.reviews.pop(); },
    d => { d.ballots.pop(); }, d => { d.ballots[0].W01 = '1?11'; },
    d => { d.ballots[0].W01 = 1111; }, d => { d.ballots[0].note = '1111'; },
    d => { delete d.ballots[0].W01; },
  ]) {
    const copy = structuredClone(data);
    edit(copy);
    assert.throws(() => validate(study, copy));
  }
  for (const [i, patch] of [[0, { answer: 'Private' }], [0, { opening: 'Private' }],
    [w, { passed: true }], [w, { answer: '  ' }]]) {
    const trials = structuredClone(rows);
    Object.assign(trials[i], patch);
    assert.throws(() => grade(study, trials, data.ballots));
  }
});
