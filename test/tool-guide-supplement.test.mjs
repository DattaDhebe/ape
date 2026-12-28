import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { protocol } from '../eval/agent/tool-guide/run.mjs';
import { attempt, interruptedBlock } from '../eval/agent/tool-guide/supplement.mjs';

const charge = (input, output, cacheRead) => ({ input, output, cacheRead, cacheWrite: 0, extraCost: 0 });
const usage = charge(50, 2, 5);
const settings = 'Unexpected client settings.';

test('only the known final interruption can close the second Claude baseline block', async () => {
  const study = await protocol();
  const { planSha256 } = study;
  const { agent, arm, repeat, schedule } = study.blocks[6];
  const header = { planSha256, agent, arm, repeat };
  const prior = schedule.slice(0, 14).map(({ id }) => ({ id, status: 'complete', tools: [], answer: 'example' }));
  const calls = [charge(2083, 50, 21), charge(636, 72, 2133), charge(54, 58, 2819)];
  const id = 'suite-code-01';
  const rows = [header, ...prior.flatMap(row => [{ start: row.id }, { charge: usage }, row]),
    { start: id }, ...calls.map(charge => ({ charge }))];
  const raw = entries => entries.map(row => JSON.stringify(row)).join('\n') + '\n';
  const { trials } = interruptedBlock(study, raw(rows));
  assert.deepEqual(trials, [...prior.map(row => ({ ...row, calls: [usage] })),
    { id, status: 'unmetered', problem: 'no-final', calls }]);

  for (const change of [{ planSha256: 'other' }, { agent: 'codex' }, { arm: 'counts' }, { repeat: 1 }, { extra: 1 }]) {
    assert.throws(() => interruptedBlock(study, raw(rows.with(0, { ...header, ...change }))));
  }
  const invalid = {
    missingTrial: rows.toSpliced(1, 3),
    missingResult: rows.toSpliced(3, 1),
    wrongResult: rows.with(3, prior[1]),
    earlierInterruption: rows.with(3, { id: prior[0].id, status: 'unmetered', problem: 'no-final' }),
    wrongStart: rows.with(-4, { start: prior[0].id }),
    missingCharge: rows.slice(0, -1),
    extraCharge: [...rows, rows.at(-1)],
    wrongFirstCharge: rows.with(-3, rows.at(-2)),
    wrongOutput: rows.with(-2, { charge: { ...calls[1], output: 73 } }),
    addedFee: rows.with(-1, { charge: { ...calls[2], extraCost: 1 } }),
    footer: [...rows, { complete: planSha256 }],
  };
  for (const [reason, entries] of Object.entries(invalid)) {
    assert.throws(() => interruptedBlock(study, raw(entries)), reason);
  }
  assert.throws(() => interruptedBlock(study, raw(rows).slice(0, -1)));
});

const params = { item: { id: 'example' }, plan: { limit: 8 }, firstInput() {}, async onCharge() {} };

test('a settings interruption retains every persisted charge and never retries', async () => {
  const inputs = [], saved = [];
  const calls = [usage, charge(22, 3, 52)];
  const result = await attempt({
    ...params,
    firstInput(...args) { inputs.push(args); },
    async onCharge(value) {
      await setImmediate();
      saved.push(value);
    },
  }, async ({ firstInput, onCharge }) => {
    firstInput('paired', 'installed');
    for (const [i, call] of calls.entries()) {
      await onCharge(call);
      assert.deepEqual(saved, calls.slice(0, i + 1));
    }
    throw new Error(settings);
  });
  assert.deepEqual(inputs, [['paired', 'installed']]);
  assert.deepEqual(result, { id: params.item.id, status: 'unmetered', problem: 'no-final', calls });
});

test('unmatched openings, missing charges, exhausted limits and other errors stop collection', async () => {
  for (const [opened, count, error] of [
    [false, 1, new Error(settings)], [true, 0, new Error(settings)], [true, 8, new Error(settings)],
    [true, 1, { message: settings }], [true, 1, new Error(settings + ' More detail.')],
    [true, 1, new Error('Client tools or reasoning settings changed.')],
  ]) {
    await assert.rejects(attempt(params, async ({ firstInput, onCharge }) => {
      if (opened) firstInput('paired', null);
      for (let i = 0; i < count; i++) await onCharge(usage);
      throw error;
    }), e => e === error);
  }
});

test('one through seven charges leave room for the interrupted call', async () => {
  for (const count of [1, 7]) {
    const calls = Array(count).fill(usage);
    const result = await attempt(params, async ({ firstInput, onCharge }) => {
      firstInput('paired', null);
      for (const call of calls) await onCharge(call);
      throw new Error(settings);
    });
    assert.deepEqual(result, { id: params.item.id, status: 'unmetered', problem: 'no-final', calls });
  }
});

test('ordinary results and persistence failures pass through unchanged', async () => {
  const result = { id: params.item.id, status: 'complete', tools: [], answer: 'example', calls: [usage] };
  const invoke = async ({ firstInput, onCharge }) => {
    firstInput('paired', null);
    await onCharge(usage);
    return result;
  };
  assert.deepEqual(await attempt(params, invoke), result);
  const error = new Error('Write failed.');
  await assert.rejects(attempt({ ...params, async onCharge() { throw error; } }, invoke), e => e === error);
});
