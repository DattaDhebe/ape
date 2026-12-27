import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { local } from '../collect.mjs';
import { protocol, readBlock, source } from './run.mjs';

// This audit describes a single interruption. Never invoke collection or grading.
const completed = 4;
const counters = ['input', 'output', 'cacheRead', 'cacheWrite', 'extraCost'];
const identity = ({ agent, arm, repeat }) => ({ agent, arm, repeat });
const sum = (rows, key) => rows.reduce((n, row) => n + row[key], 0);

function charges(rows, rates) {
  const [input, output, cacheRead, cacheWrite, extraCost] = counters.map(key => sum(rows, key));
  assert.ok([input, output, cacheRead, cacheWrite].every(n => Number.isSafeInteger(n) && n >= 0));
  assert.ok(cacheWrite === 0 && extraCost === 0);
  const tokens = input + output + cacheRead + cacheWrite;
  const usd = read => Number(((input * rates.input + output * rates.output + cacheRead * read +
    cacheWrite * rates.cacheWrite) / 1e6 + extraCost).toFixed(9));
  return { input, output, cacheRead, cacheWrite, extraCost, tokens,
    estimatedUSD: usd(rates.cacheRead), fullInputUSD: usd(rates.input) };
}

function audit({ blocks, plan, hash, items, controls, screen }, rows) {
  assert.equal(hash, '4485569d9a165121a29566e1413a66035eb6aceab376313e63e35aa3afc1ab21');
  assert.deepEqual(screen, { eligible: 7, wrong: 0, falseSelections: 2 });
  assert.equal(rows.length, completed);
  const metered = rows.map((row, i) => {
    const block = blocks[i];
    const starts = block.schedule.length;
    const usage = charges([row], plan.rates);
    assert.ok(usage.output >= starts && usage.input + usage.cacheRead >= starts &&
      usage.tokens < starts * plan.context);
    return { ...identity(block), starts, done: starts, receipts: starts, retries: 0, ...usage };
  });
  const planned = blocks.reduce((n, b) => n + b.schedule.length, 0);
  const started = sum(metered, 'starts') + 1;
  return {
    hash, model: plan.runtime.model, usdPerMillion: plan.rates,
    screen: { repairs: items.filter(t => t.workload === 'code').length, controls: controls.length, ...screen },
    plannedBlocks: blocks.length, plannedStarts: planned, completeBlocks: metered,
    interrupted: { ...identity(blocks[completed]), starts: 1, done: 0, receipts: 0 },
    totals: { started, unstarted: planned - started, done: sum(metered, 'done'),
      receipts: sum(metered, 'receipts'), retries: 0, unmeteredStarts: 1, ...charges(metered, plan.rates) },
  };
}

async function replay(study) {
  const dir = join(local, 'echo');
  const blocks = study.blocks.slice(0, completed + 1);
  const names = blocks.map(b => [b.agent, b.repeat, b.arm].join('-') + '.jsonl');
  assert.deepEqual((await readdir(dir)).sort(), [...names].sort());
  const rows = [];
  for (const b of blocks.slice(0, completed)) {
    const trials = await readBlock(study, b);
    assert.equal(trials.length, b.schedule.length);
    assert.ok(trials.every(t => t.calls.length === 1 && !t.calls[0].echo));
    rows.push(charges(trials.map(t => t.calls[0]), study.plan.rates));
  }
  const last = blocks.at(-1);
  const tail = await readFile(join(dir, names.at(-1)), 'utf8');
  assert.deepEqual(tail.split('\n'), [
    JSON.stringify({ hash: study.hash, ...identity(last) }),
    JSON.stringify({ start: last.schedule[0].id }), '',
  ]);
  return audit(study, rows);
}

async function main(action) {
  assert.ok(['verify', 'replay'].includes(action));
  const study = await protocol();
  const published = JSON.parse(await source('interruption.json'));
  assert.deepEqual(published, audit(study, published.completeBlocks));
  if (action === 'replay') assert.deepEqual(published, await replay(study));
  console.log(action === 'replay' ? 'Private receipts matched.' : 'Public arithmetic and controls verified.');
  console.log('Interrupted study. 84 receipts and one additional start without a receipt.');
}

main(process.argv[2]).catch(() => {
  // An assertion on a private row could include an answer or a local filename.
  console.error('Interruption audit failed. Check the frozen sources, aggregates and any required local records.');
  process.exitCode = 1;
});
