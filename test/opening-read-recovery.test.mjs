import assert from 'node:assert/strict';
import test from 'node:test';
import { protocol } from '../eval/agent/opening-read/run.mjs';
import { pausedPrefix } from '../eval/agent/opening-read/recovery.mjs';

const study = await protocol();
const block = study.blocks[9];
const line = row => JSON.stringify(row) + '\n';

function prefix() {
  const { agent, arm, repeat } = block;
  const rows = [{ planSha256: study.planSha256, agent, arm, repeat }];
  for (const [index, { id }] of block.schedule.slice(0, 4).entries()) {
    rows.push({ start: id });
    for (let i = 0; i < [1, 1, 2, 3][index]; i++) {
      rows.push({ charge: { input: 123, output: 11 + i, cacheRead: 222, cacheWrite: 0, extraCost: 0 } });
    }
    if (index < 3) rows.push({ id, tools: [], answer: 'synthetic', status: 'complete' });
  }
  return rows;
}

test('only the exact paused position receives a provisional stop, without creating an extra charge', () => {
  const raw = prefix().map(line).join('');
  const trials = pausedPrefix(study, block, raw);
  assert.equal(trials.length, 4);
  assert.deepEqual(trials.at(-1), { id: 'suite-code-03', status: 'unmetered', problem: 'no-final',
    calls: prefix().slice(-3).map(t => t.charge) });
  assert.throws(() => pausedPrefix(study, study.blocks[8], raw));
  assert.throws(() => pausedPrefix(study, block, raw.trimEnd()));
  assert.throws(() => pausedPrefix(study, block, raw + line({ start: block.schedule[4].id })));
  assert.throws(() => pausedPrefix(study, block, raw + line({ id: 'suite-code-03', status: 'exit', tools: [], answer: '' })));
  assert.throws(() => pausedPrefix(study, block, prefix().slice(0, -1).map(line).join('')));
});

test('corrupted charge counters cannot be hidden by a paused collection', () => {
  for (const patch of [{ input: -1 }, { output: 2049 }, { output: 1.5 }, { extraCost: 1 },
    { input: 0, cacheRead: 0 }, { cacheWrite: 24576 }, { unexpected: 1 }]) {
    const rows = prefix();
    Object.assign(rows.at(-1).charge, patch);
    assert.throws(() => pausedPrefix(study, block, rows.map(line).join('')));
  }
});
