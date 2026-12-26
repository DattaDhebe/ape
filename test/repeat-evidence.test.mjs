import assert from 'node:assert/strict';
import test from 'node:test';
import { blind } from '../eval/agent/report.mjs';
import { protocol } from '../eval/agent/repeat/run.mjs';
import { record, verify } from '../eval/agent/repeat/evidence.mjs';

const study = await protocol();
const usage = () => ({ input: 250, output: 21, cacheRead: 10, cacheWrite: 5, extraCost: 0 });
const votes = ['0111', '1011', '1101']; // Each criterion passes even though no reviewer passed all four.

function synthetic() {
  const writing = study.items.filter(t => t.workload === 'writing').map(t => t.id);
  const blocks = study.blocks.map(({ schedule, arm, agent, repeat }) => ({
    arm, agent, repeat,
    trials: schedule.map((id, i) => {
      const reused = arm === 'reuse' && i >= 12;
      const review = writing.indexOf(id);
      return {
        id, status: reused ? 'reused' : 'generated', usage: reused ? null : usage(),
        kept: arm === 'reuse' && !reused, pass: review >= 0 || id !== schedule[0],
        ...(review < 0 ? {} : { review, empty: false }),
      };
    }),
  }));
  return { digest: study.digest, blocks, reviews: writing.map(() => [...votes]) };
}

function rejects(changes) {
  for (const change of changes) {
    const data = synthetic();
    change(data, data.blocks[0].trials, data.blocks.find(b => b.arm === 'reuse').trials);
    assert.throws(() => verify(study, data), String(change));
  }
}

test('repeat plan pairs four setups across both agents, reversing tasks and setup order', () => {
  assert.equal(study.digest, '3d441eb50e876d153bed976fd0601ce9981de70297a010659bbbd9d9d94aad64');
  assert.equal(study.blocks.length, 16);
  const first = study.blocks[0].schedule.slice(0, 12);
  assert.deepEqual(new Set(first), new Set(study.items.map(t => t.id)));
  for (const agent of ['codex', 'claude']) {
    const arms = ['original', 'installed', 'stable', 'reuse'];
    for (const repeat of [1, 2]) {
      const group = study.blocks.filter(b => b.agent === agent && b.repeat === repeat);
      const forward = (agent === 'codex') === (repeat === 1);
      assert.deepEqual(group.map(b => b.arm), forward ? arms : arms.toReversed());
      const order = repeat === 1 ? first : first.toReversed();
      for (const block of group) assert.deepEqual(block.schedule, [...order, ...order.slice(0, 8)]);
    }
  }
  const data = synthetic();
  assert.equal(verify(study, data), data);
});

test('repeat evidence rejects drift, omissions, sparse arrays and private fields', () => {
  rejects([
    d => d.digest = 'changed',
    d => d.blocks.reverse(),
    d => d.blocks.pop(),
    d => delete d.blocks[2],
    d => d.blocks[0].repeat++,
    (_, rows) => rows.pop(),
    (_, rows) => delete rows[0],
    (_, rows) => rows[0].id = rows[1].id,
    d => d.path = 'private',
    d => d.blocks[0].tools = 'private',
    (_, rows) => rows[0].answer = 'private',
    (_, rows) => rows[3].key = 'private',
    (_, rows) => rows[0].usage.request = 'private',
    d => d.reviews[0].comment = 'private',
  ]);
});

test('generated charges must be complete and fit the context, unknown charges must fail', () => {
  const data = synthetic();
  const unknown = { status: 'unmetered', usage: null, pass: false };
  Object.assign(data.blocks[0].trials[1], unknown);
  verify(study, data);
  rejects([
    (_, rows) => rows[0].status = 'skipped',
    (_, rows) => rows[0].usage = null,
    (_, rows) => delete rows[0].usage.cacheRead,
    (_, rows) => rows[0].usage.output = 0,
    (_, rows) => rows[0].usage.cacheRead = -1,
    (_, rows) => rows[0].usage.cacheWrite = 0.1,
    (_, rows) => rows[0].usage.input = study.plan.context - rows[0].usage.output,
    (_, rows) => rows[0].usage.extraCost = 1,
    (_, rows) => rows[0].status = 'unmetered',
    (_, rows) => Object.assign(rows[0], unknown, { pass: true }),
    (_, rows) => Object.assign(rows[3], unknown),
  ]);
});

test('replayed failures stay failures and only an earlier approval in the same block counts', () => {
  rejects([
    (_, rows) => rows[0].kept = true,
    (_, rows) => Object.assign(rows[12], { status: 'reused', usage: null }),
    d => d.blocks.filter(b => b.arm === 'reuse')[1].trials[0].kept = false,
    (_, __, reuse) => reuse[0].kept = false,
    (_, __, reuse) => reuse[12].kept = true,
    (_, __, reuse) => reuse[12].usage = usage(),
    (_, __, reuse) => reuse[12].pass = true,
    (d, _, reuse) => reuse[15].review = d.reviews.push([...votes]) - 1,
  ]);
});

test('writing reviews require three complete ballots and consistent per-criterion decisions', () => {
  const data = synthetic();
  data.reviews.push(['0000', '0000', '0000']);
  const empty = data.blocks[0].trials[3];
  Object.assign(empty, { review: data.reviews.length - 1, pass: false, empty: true });
  verify(study, data);
  data.reviews.at(-1)[0] = '0001';
  assert.throws(() => verify(study, data));
  rejects([
    d => d.reviews.push([...votes]),
    d => delete d.reviews[1],
    d => delete d.reviews[0][1],
    d => d.reviews[0].pop(),
    d => d.reviews[0][1] = '001x',
    d => d.reviews[0][1] = '0011',
    (_, rows) => rows[3].pass = false,
    (_, rows) => rows[3].review = rows[7].review,
    (_, rows) => rows[3].review = -1,
    (_, rows) => rows[3].empty = true,
  ]);
});

test('private replay compares exact text before publishing only anonymous outcomes and votes', async () => {
  const items = [
    { id: 'a', workload: 'classification', expected: 'PRIVATE-label' },
    { id: 'b', workload: 'writing', request: 'PRIVATE-request', rubric: ['A', 'B', 'C', 'D'] },
  ];
  const trials = [
    { id: 'a', status: 'generated', kept: true, usage: usage(), answer: 'PRIVATE-label' },
    { id: 'b', status: 'generated', kept: true, usage: usage(), answer: 'PRIVATE-answer' },
    { id: 'a', status: 'reused', kept: false, usage: null, answer: 'PRIVATE-label' },
    { id: 'b', status: 'reused', kept: false, usage: null, answer: 'PRIVATE-answer' },
    { id: 'b', status: 'unmetered', kept: false, usage: null, answer: '' },
  ];
  const blocks = [{ agent: 'codex', arm: 'reuse', repeat: 1, schedule: trials.map(t => t.id) }];
  const mini = { ...study, items, blocks };
  const [review] = blind(items, [{ trials: trials.slice(0, -1) }]);
  const panel = [{ ...review, checks: '1111', votes }];
  const run = (rows, reviews = panel) => record(mini, [{ trials: rows }], reviews);
  const data = await run(trials);
  assert.deepEqual(data.blocks[0].trials.map(t => t.pass), [true, true, true, true, false]);
  assert.deepEqual(data.reviews, [votes]);
  assert.ok(!JSON.stringify(data).includes(review.key));
  assert.doesNotMatch(JSON.stringify(data), /PRIVATE/);
  await assert.rejects(run(trials, [{ ...panel[0], checks: '0111' }]), /panel/);
  await assert.rejects(run(trials, [{ ...panel[0], answer: 'changed' }]), /panel/);
  await assert.rejects(run(trials.slice(0, -1)), /Incomplete private/);
  // Trimming would produce the same grade, but reuse promises identical text.
  await assert.rejects(run(trials.with(2, { ...trials[2], answer: ' PRIVATE-label' })), /private delivery/);
  await assert.rejects(run(trials.with(4, { ...trials[4], answer: 'unexpected' })), /private delivery/);
});
