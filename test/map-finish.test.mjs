import assert from 'node:assert/strict';
import test from 'node:test';
import { parseLedger, protocol } from '../eval/agent/map/run.mjs';
import { finalPrefix } from '../eval/agent/map/finish.mjs';

const study = await protocol();
const block = study.blocks[23];
const { schedule } = block;
const header = { planSha256: study.planSha256, agent: 'codex', arm: 'map', repeat: 4 };
const lines = rows => rows.map(row => JSON.stringify(row) + '\n').join('');
const id = 'map-extraction-04';
const calls = [
  { input: 272, output: 56, cacheRead: 5082, cacheWrite: 0, extraCost: 0 },
  { input: 76, output: 67, cacheRead: 5388, cacheWrite: 0, extraCost: 0 },
];
const interrupted = [{ start: id }, ...calls.map(charge => ({ charge }))];

function completed({ id }, count = 1) {
  const charge = { input: 100, output: 10, cacheRead: 0, cacheWrite: 0, extraCost: 0 };
  return [{ start: id }, ...Array(count).fill({ charge }),
    { id, status: 'complete', answer: 'ok', tools: [], consulted: false }];
}

const prior = [header, ...completed(schedule[0]), ...completed(schedule[1], 4)];
const raw = lines([...prior, ...interrupted]);
const checkPrior = rows => finalPrefix(study, lines([...rows, ...interrupted]));

test('the final map block keeps both charges and starts only the 13 remaining sessions', () => {
  const prefix = finalPrefix(study, raw);
  const end = { id, status: 'unmetered', problem: 'no-final' };
  assert.equal(prefix, raw + lines([end]));
  const finish = tasks => parseLedger(study, block, prefix + lines([
    ...tasks.flatMap(task => completed(task)), { complete: study.planSha256 },
  ]));
  assert.equal(schedule.slice(3).length, 13);
  const { trials } = finish(schedule.slice(3));
  assert.deepEqual(trials.map(t => t.id), schedule.map(t => t.id));
  assert.deepEqual(trials[2], { ...end, calls });
  assert.throws(() => finish(schedule.slice(2)), /Missing task start/);
  assert.throws(() => finalPrefix(study, prefix), /interrupted session/);
});

test('the final map pause requires the exact task start and both charges in order', () => {
  const check = (tail, plan = study) => finalPrefix(plan, lines([...prior, ...tail]));
  const wrongTask = interrupted.with(0, { start: schedule[3].id });
  const swapped = { ...block, schedule: schedule.with(2, schedule[3]).with(3, schedule[2]) };
  assert.throws(() => check(wrongTask, { ...study, blocks: study.blocks.with(23, swapped) }), /interrupted session/);
  assert.throws(() => check([interrupted[0], ...interrupted]), /Missing block footer/);
  for (const changed of [wrongTask, interrupted.slice(0, -1),
    [...interrupted, interrupted[2]], [interrupted[0], interrupted[2], interrupted[1]]]) {
    assert.throws(() => check(changed), /interrupted session/);
  }
  for (const [i, charge] of calls.entries()) for (const field of Object.keys(charge)) {
    const changed = { ...charge, [field]: charge[field] + 1 };
    assert.throws(() => check(interrupted.with(i + 1, { charge: changed })), /interrupted session/);
  }
});

test('the final map pause rejects a different study or block and a partial row', () => {
  assert.throws(() => finalPrefix(study, raw.trimEnd()), /collection boundary/);
  assert.throws(() => finalPrefix({ ...study, planSha256: 'other' }, raw), /collection boundary/);
  assert.throws(() => checkPrior(prior.with(0, { ...header, arm: 'optimized' })), /Wrong block/);
  for (const change of [{ agent: 'claude' }, { arm: 'optimized' }, { repeat: 3 }, { schedule: schedule.slice(0, -1) }]) {
    const plan = { ...study, blocks: study.blocks.with(23, { ...block, ...change }) };
    assert.throws(() => finalPrefix(plan, raw), /collection boundary/);
  }
});

test('the final map pause requires two completed sessions with one and four calls respectively', () => {
  assert.throws(() => checkPrior(prior.with(-1, { ...prior.at(-1), status: 'exit' })), /Changed partial block/);
  assert.throws(() => checkPrior(prior.toSpliced(-2, 1)), /Changed partial block/);
  // Keep the same total of five calls while moving one to the first session.
  const redistributed = [header, ...completed(schedule[0], 2), ...completed(schedule[1], 3)];
  assert.throws(() => checkPrior(redistributed), /Changed partial block/);
});
