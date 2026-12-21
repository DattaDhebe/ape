import assert from 'node:assert/strict';
import test from 'node:test';
import { parseLedger, protocol } from '../eval/agent/map/run.mjs';
import { interruptedPrefix } from '../eval/agent/map/supplement.mjs';

const study = await protocol();
const block = study.blocks[19];
const { schedule } = block;
const header = { planSha256: study.planSha256, agent: 'claude', arm: 'optimized', repeat: 4 };
const lines = rows => rows.map(row => JSON.stringify(row) + '\n').join('');
const id = 'map-code-03';
const calls = [
  { input: 1160, output: 24, cacheRead: 21, cacheWrite: 0, extraCost: 0 },
  { input: 59, output: 28, cacheRead: 1183, cacheWrite: 0, extraCost: 0 },
  { input: 55, output: 25, cacheRead: 1269, cacheWrite: 0, extraCost: 0 },
];
const interrupted = [{ start: id }, ...calls.map(charge => ({ charge }))];

function completed({ id }, count = 1) {
  const charge = { input: 100, output: 10, cacheRead: 0, cacheWrite: 0, extraCost: 0 };
  return [{ start: id }, ...Array(count).fill({ charge }),
    { id, status: 'complete', answer: 'ok', tools: [], consulted: false }];
}

// Nine three-call and four two-call sessions reproduce the prior count of 35.
const prior = [header, ...schedule.slice(0, 13).flatMap((task, i) => completed(task, i < 9 ? 3 : 2))];
const raw = lines([...prior, ...interrupted]);

test('the map supplement keeps every charge and closes the started attempt without retrying it', () => {
  const prefix = interruptedPrefix(study, raw);
  const end = { id, status: 'unmetered', problem: 'no-final' };
  assert.equal(prefix, raw + lines([end]));
  const finish = tasks => parseLedger(study, block, prefix + lines([
    ...tasks.flatMap(task => completed(task)), { complete: study.planSha256 },
  ]));
  const { trials } = finish(schedule.slice(14));
  assert.deepEqual(trials.map(t => t.id), schedule.map(t => t.id));
  assert.deepEqual(trials[13], { ...end, calls });
  assert.equal(study.blocks.slice(19).flatMap(b => b.schedule).length - 14, 66);
  assert.throws(() => finish(schedule.slice(13)), /Missing task start/);
  assert.throws(() => interruptedPrefix(study, prefix), /interrupted session/);
});

test('the map pause requires the scheduled task and all three exact charges in order', () => {
  const check = (tail, plan = study) => interruptedPrefix(plan, lines([...prior, ...tail]));
  const wrongTask = interrupted.with(0, { start: schedule[14].id });
  const swapped = { ...block, schedule: schedule.with(13, schedule[14]).with(14, schedule[13]) };
  assert.throws(() => check(wrongTask, { ...study, blocks: study.blocks.with(19, swapped) }), /interrupted session/);
  for (const changed of [wrongTask, interrupted.slice(0, -1),
    [...interrupted, interrupted[3]], [interrupted[0], interrupted[2], interrupted[1], interrupted[3]]]) {
    assert.throws(() => check(changed), /interrupted session/);
  }
  for (const [i, charge] of calls.entries()) for (const field of Object.keys(charge)) {
    const changed = { ...charge, [field]: charge[field] + 1 };
    assert.throws(() => check(interrupted.with(i + 1, { charge: changed })), /interrupted session/);
  }
});

test('the map pause rejects a changed block, incomplete row, earlier failure or wrong prior call count', () => {
  const check = rows => interruptedPrefix(study, lines([...rows, ...interrupted]));
  assert.throws(() => interruptedPrefix(study, raw.trimEnd()), /collection boundary/);
  assert.throws(() => interruptedPrefix({ ...study, planSha256: 'other' }, raw), /collection boundary/);
  assert.throws(() => check(prior.with(0, { ...header, arm: 'map' })), /Wrong block/);
  assert.throws(() => check(prior.with(-1, { ...prior.at(-1), status: 'exit' })), /Changed partial block/);
  assert.throws(() => check(prior.toSpliced(2, 1)), /Changed partial block/);
  assert.throws(() => check(prior.toSpliced(2, 0, prior[2])), /Changed partial block/);
});
