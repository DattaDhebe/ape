// Recovery for one interrupted block only. Never append to its original
// ledger, repeat a started inference or infer a final charge from client logs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFile, readFile, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { local } from '../collect.mjs';
import { executable } from '../runtime.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { readLedger } from '../checked/run.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { withProjects } from './client.mjs';
import { probe } from './probe.mjs';
import { execute, prepare } from './transport.mjs';
import { protocol, readBlock } from './run.mjs';

const tail = join(local, 'deferred-claude-baseline-2-tail.jsonl');
const affected = b => b.agent === 'claude' && b.arm === 'baseline' && b.repeat === 2;
const missing = { id: 'dependent-code', status: 'unmetered', problem: 'no-final' };

const path = b => join(local, ['deferred', b.agent, b.arm, b.repeat].join('-') + '.jsonl');
const line = row => JSON.stringify(row) + '\n';
// Keep the source receipt separate from tool execution. Reuse the original
// ledger checks for exact ordering, charges, completion and interruption.
function decode(study, b, raw) {
  const receipts = new Map();
  const block = readLedger(study, b, raw.split('\n').map(line => {
    if (!line) return line;
    const row = JSON.parse(line);
    if (!Object.hasOwn(row, 'consulted')) return line;
    if (typeof row.consulted !== 'boolean' || !Array.isArray(row.tools) || receipts.has(row.id)) {
      throw new Error('Invalid source receipt.');
    }
    receipts.set(row.id, row.consulted);
    delete row.consulted;
    return JSON.stringify(row);
  }).join('\n'));
  for (const t of block.trials) {
    if (t.status !== 'unmetered') {
      if (!receipts.has(t.id)) throw new Error('Missing source receipt.');
      t.consulted = receipts.get(t.id);
    }
  }
  return block;
}

async function prefix(study, block) {
  assert.ok(affected(block));
  const raw = await readFile(path(block), 'utf8');
  assert.ok(raw.endsWith('\n'));
  // Supply only a provisional stop marker to the existing parser. There
  // is no affirmative evidence of any specific stream error or extra call.
  const first = { ...block, schedule: block.schedule.slice(0, 5) };
  const { trials } = decode(study, first, raw + line(missing) + line({ complete: study.planSha256 }));
  assert.ok(trials.slice(0, 4).every(t => t.status === 'complete'));
  assert.deepEqual(trials.map(t => t.calls.length), [5, 1, 1, 1, 6]);
  assert.deepEqual(trials[4].calls.slice(-2).map(c => c.output), [2048, 2048]);
  trials[4] = { id: missing.id, status: 'interrupted', calls: trials[4].calls };
  return trials;
}

export async function readTrialBlock(study, b) {
  if (!affected(b) || !await stat(tail).catch(e => { if (e.code !== 'ENOENT') throw e; })) return readBlock(study, b);
  const first = await prefix(study, b);
  const rest = decode(study, { ...b, schedule: b.schedule.slice(5) }, await readFile(tail, 'utf8'));
  return { trials: first.concat(rest.trials) };
}

function version(plan, agent) {
  const actual = execFileSync(executable(agent), ['--version'], { encoding: 'utf8', windowsHide: true }).trim();
  if (plan.agents[agent] !== actual) throw new Error('Unexpected client version.');
}

// A startup timeout can be retried only before any session in this cache
// segment starts. No missing usage or incomplete session can trigger a retry.
async function cold(plan, work) {
  for (let i = 0; i < 3; i++) {
    let started = false;
    try {
      return await withLocalServer(async endpoint => {
        if (!same(await localModel(plan.runtime.model, endpoint), plan.runtime)) throw new Error('Unexpected runtime.');
        await waitForCold(endpoint);
        started = true;
        return work(endpoint);
      }, { context: plan.context, warm: true });
    } catch (error) {
      if (started || i === 2 || !/timed out|timeout/i.test(error.message + ' ' + error.name)) throw error;
      console.log('Server startup timeout before inference. Retrying with a fresh process.');
    }
  }
}

async function collectBlock(study, block, open, inputs, compare) {
  const { plan, planSha256 } = study;
  const { agent, arm, repeat, schedule } = block;
  version(plan, agent);
  const file = affected(block) ? tail : path(block);
  const append = entry => appendFile(file, line(entry));
  let cursor = 0;
  while (cursor < schedule.length) {
    await cold(plan, async endpoint => {
      if (!cursor) await writeFile(file, line({ planSha256, agent, arm, repeat }), { flag: 'wx', mode: 0o600 });
      while (cursor < schedule.length) {
        const { id } = schedule[cursor++];
        const item = study.items.find(t => t.id === id);
        await append({ start: id });
        const { calls, ...row } = await execute({
          open, endpoint, agent, arm, item, plan, onCharge: charge => append({ charge }),
          firstInput(hash) {
            if (!hash || compare && inputs.get(id) !== hash) throw new Error('Unmatched first input for ' + id);
            if (!compare) inputs.set(id, hash);
          },
        });
        await append(row);
        console.log(agent, arm, repeat, id, row.status, 'calls', calls.length, 'lookup', row.consulted ?? '-');
        if (row.status === 'unmetered') return;
        const state = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(10000) });
        const models = (await state.json()).models;
        if (!state.ok || models?.length !== 1 || models[0].digest !== plan.runtime.digest ||
            models[0].context_length !== plan.context) throw new Error('Model or context changed.');
      }
    });
  }
  await append({ complete: planSha256 });
  if (affected(block)) decode(study, block, await readFile(tail, 'utf8'));
  else await readBlock(study, block);
}


async function resume(study, open) {
  const { plan, blocks } = study;
  assert.equal(study.planSha256, '0335d72665f9e976220030dffbf17f265852bc39b918cb2938521b03317d1e83');
  assert.equal(process.version, plan.node);
  for (const b of blocks.slice(0, 4)) await readBlock(study, b);
  const b = blocks[4];
  await prefix(study, b);
  for (const file of [tail, ...blocks.slice(5).map(path)]) {
    await assert.rejects(stat(file), { code: 'ENOENT' }, 'Existing continuation. Refusing to repeat any attempt.');
  }
  for (const agent of ['claude', 'codex']) {
    version(plan, agent);
    await probe(open, agent, plan);
  }
  // The first five original hashes were memory-only. Reconstruct them
  // against a rejecting endpoint, not the model. Label this pair inconclusive.
  const inputs = new Map();
  for (const { id } of b.schedule.slice(0, 5)) {
    const item = study.items.find(t => t.id === id);
    const { agent, arm } = b;
    await open({ item, agent, arm }, run => bridge({ agent, run, limit: 1, model: plan.runtime.model },
      ({ packet, index, reject }) => {
        const { paired, hash } = prepare(agent, arm, item, packet, index);
        assert.equal(hash, plan.toolHashes[agent]);
        assert.ok(paired && !index);
        inputs.set(id, paired);
        reject();
      }));
  }
  assert.equal(inputs.size, 5);
  console.log('Verified five reconstructed openings without inference. Continuing with 27 untouched attempts.');
  await collectBlock(study, { ...b, schedule: b.schedule.slice(5) }, open, inputs, false);
  await collectBlock(study, blocks[5], open, inputs, true);
  const matched = new Map();
  await collectBlock(study, blocks[6], open, matched, false);
  await collectBlock(study, blocks[7], open, matched, true);
  console.log('Continuation complete. Claude repeat two has a broken cache history and an incomplete attempt.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  if (process.argv[2] === 'remaining') await withProjects(open => resume(study, open));
  else if (process.argv[2] === 'audit') {
    await prefix(study, study.blocks[4]);
    console.log('Interrupted block verified. Six known charges on the incomplete repair.');
  } else throw new Error('Use audit or remaining for the interrupted run only.');
}
