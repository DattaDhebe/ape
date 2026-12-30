import assert from 'node:assert/strict';
import test from 'node:test';
import { protocol, checkUsage } from '../eval/agent/recurring/protocol.mjs';
import { verify, view, comparison, published, summary } from '../eval/agent/recurring/report.mjs';
import { artifacts } from '../eval/agent/recurring/publish.mjs';
import { readText, sha256 } from '../eval/run.mjs';

const root = new URL('../eval/agent/recurring/', import.meta.url);

test('the 312 public attempts and 12 warmups reproduce the tables, CSV and demo offline', async () => {
  assert.equal(sha256(await readText(new URL('results.json', root))),
    'c4bc52cd0af3dacdade4977707e12a374a8d86ae5f165e6445e19df55603288a');
  const evidence = await published();
  const { blocks } = evidence.data;
  const calls = blocks.flatMap(b => [b.warmup, ...b.trials]);
  assert.equal(calls.length, 324);
  assert.equal(calls.filter(t => t.status === 'verified').length, 162);
  assert.equal(calls.filter(t => t.compact).length, 72);
  const reports = summary(evidence);
  assert.deepEqual(reports.map(r => r.decisions[0].label), [
    'Reached 30%', 'Inconclusive', 'Below target', 'Below target',
    'Inconclusive', 'Reached 30%', 'Below target', 'Below target',
  ]);
  assert.deepEqual(reports.map(r => r.pooled.pairs[0].lost.length), [0, 1, 0, 1, 0, 0, 1, 1]);
  assert.equal(reports.some(r => r.decisions[1].meets), false);
  for (const [file, generated] of Object.entries(await artifacts())) {
    assert.equal(await readText(new URL(file, root)), generated, file);
    if (file.endsWith('.csv')) assert.equal(generated.trimEnd().split('\n').length, 325);
  }
});

// The remaining tests use the public schedule with synthetic grades, votes and charges.
const study = await protocol();
const writing = study.items.filter(t => t.workload === 'writing').map(t => t.id);
const usage = input => ({ status: 'client', compact: false, input, output: 1, cacheRead: 0, cacheWrite: 0, extraCost: 0 });
const failed = { first: false, success: false };
const dollars = (actual, micro) => assert.ok(Math.abs(actual * 1e6 - micro) < 1e-8, `${actual} USD vs ${micro} µUSD`);

function fixture() {
  const reviews = writing.map(() => ['0111', '1011', '1101']); // majority on each criterion
  const blocks = study.blocks.map(({ agent, arm, repeat, schedule }) => ({
    agent, arm, repeat, warmup: usage(repeat === 1 ? 196 : 596),
    trials: schedule.map(({ id, approved, workload }) => ({
      ...usage(96), id, first: true, success: true, compact: arm === 'recurring' && approved,
      ...(workload === 'writing' ? { review: writing.indexOf(id) } : {}),
    })),
  }));
  return { planSha256: study.planSha256, blocks, reviews };
}

const input = data => ({ study, data: verify(study, data) });
const trial = (block, id) => block.trials.find(t => t.id === id);

test('both clients see the same tasks, reversed in round two, with only approved records changed', () => {
  const data = fixture();
  assert.equal(verify(study, data), data);
  assert.equal(data.blocks.length, 12);
  for (const b of data.blocks) {
    const ids = study.items.map(t => t.id);
    assert.deepEqual(b.trials.map(t => t.id), b.repeat === 1 ? ids : ids.toReversed());
    assert.equal(b.trials.filter(t => t.compact).length, b.arm === 'recurring' ? 18 : 0);
  }
  for (const mutate of [
    d => d.planSha256 = 'different settings', d => d.blocks.pop(), d => d.blocks.push(d.blocks[0]),
    d => d.blocks[0].agent = 'claude', d => d.blocks[0].repeat = 2, d => d.blocks[0].arm = 'installed',
    d => d.blocks[0].trials.pop(), d => d.blocks[0].trials.reverse(), d => d.blocks[0].warmup.compact = true,
    d => d.blocks[0].trials[0].answer = 'unpublished', d => d.blocks[0].trials[0].id = 'unknown',
    d => d.blocks[1].trials[0].compact = true, d => trial(d.blocks[2], 'c4-1').compact = true,
    d => trial(d.blocks[2], 'c1-1').compact = false, d => trial(d.blocks[2], writing[0]).compact = true,
    d => d.blocks[0].trials[0].first = false, d => d.blocks[0].trials[0].status = 'metered-exit',
    d => d.blocks[3].trials[0].status = 'verified', d => d.blocks[0].warmup.status = 'metered-exit',
    d => delete d.blocks[0].trials[0].input, d => d.blocks[0].trials[0].status = 'unknown',
  ]) {
    const bad = fixture();
    mutate(bad);
    assert.throws(() => verify(study, bad), /Unexpected|Invalid/, String(mutate));
  }
});

test('writing votes must be complete, used, bound to one task and consistent with its grade', () => {
  for (const mutate of [
    d => d.reviews.pop(), d => d.reviews.push(d.reviews[0]), d => d.reviews[0].pop(),
    d => d.reviews[0][1] = '0111', d => trial(d.blocks[0], writing[1]).review = 0,
    d => delete trial(d.blocks[0], writing[0]).review,
  ]) {
    const bad = fixture();
    mutate(bad);
    assert.throws(() => verify(study, bad), /review|binary|trial/, String(mutate));
  }
});

test('usage requires priced, complete counters within the context limit and a cold warmup', () => {
  checkUsage(usage(12286));
  for (const change of [{ input: 0 }, { output: 0 }, { cacheRead: -1 }, { cacheWrite: 0.5 },
    { extraCost: 1 }, { cacheRead: null }, { cacheWrite: 12277 }, { output: NaN }]) {
    assert.throws(() => checkUsage({ ...usage(10), ...change }), /usage/);
  }
  assert.throws(() => checkUsage({ ...usage(10), cacheRead: 1 }, true), /usage/);
});

test('a paid Codex exit counts once, with separate cache prices and mean setup over 200 uses', () => {
  const data = fixture();
  Object.assign(trial(data.blocks[0], 'c2-1'), failed, {
    status: 'metered-exit', input: 171, output: 2, cacheRead: 10, cacheWrite: 16,
  });
  const { pooled, rounds } = comparison(input(data), 'codex', 'classification', 'es');
  const a = pooled.totals.baseline;
  assert.deepEqual([a.attempts, a.first, a.success, a.tokens], [6, 5, 5, 5 * 97 + 199]);
  dollars(a.variableCost, 700); // five successes at 100 each and a 200 failure
  dollars(a.setup, 400);
  dollars(a.costPerSuccess, (700 + 6 * 400 / 200) / 5);
  dollars(a.full, (709 + 6 * 400 / 200) / 5);
  dollars(rounds[0].totals.baseline.costPerSuccess, (400 + 3 * 200 / 200) / 2);
  dollars(rounds[1].totals.baseline.costPerSuccess, (300 + 3 * 600 / 200) / 3);
  assert.deepEqual(pooled.pairs[0].gained, ['c2-1/1']);
  assert.equal(view(input(data), 'claude', 'classification', 0, 'es').totals.baseline.first, 6);
});

test('zero passes in one round make that cost undefined and the overall decision inconclusive', () => {
  const data = fixture();
  for (const row of data.blocks[2].trials) if (row.id.startsWith('c3-')) Object.assign(row, failed);
  const { rounds, pooled, decisions } = comparison(input(data), 'codex', 'classification', 'ja');
  assert.equal(rounds[0].totals.recurring.costPerSuccess, null);
  assert.equal(rounds[0].pairs[0].savings, null);
  assert.equal(pooled.totals.recurring.success, 3);
  assert.equal(decisions[0].inconclusive, true);
  assert.equal(decisions[0].meets, false);
});

test('exactly 30% cheaper per success only qualifies when first-pass accuracy holds', () => {
  for (const loss of [false, true]) {
    const data = fixture();
    for (const b of data.blocks) {
      b.warmup = usage(196); // 1 µUSD per attempt
      for (const row of b.trials) row.input = b.arm === 'recurring' ? (loss ? 65 : 100) : 145;
      if (loss && b.arm === 'recurring') Object.assign(trial(b, 'c2-2'), failed);
    }
    const { pooled, decisions } = comparison(input(data), 'claude', 'classification', 'es');
    assert.equal(pooled.pairs[0].savings, 0.30);
    assert.deepEqual(pooled.pairs[0].lost, loss ? ['c2-2/1', 'c2-2/2'] : []);
    assert.equal(decisions[0].meets, !loss);
    assert.equal(decisions[0].inconclusive, false);
    assert.equal(decisions[0].stretch, false);
  }
});
