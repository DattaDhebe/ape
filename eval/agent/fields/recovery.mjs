// Resume only the untouched portion after the external pause in Claude
// repeat two. Preserve the interrupted ledger and keep it non-qualifying.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFile, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { formatProof } from '../../../profiles/repair-proof.mjs';
import { local } from '../collect.mjs';
import { executable } from '../runtime.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { readLedger } from '../checked/run.mjs';
import { prepare } from '../recovery/transport.mjs';
import { withProjects } from '../boundary/client.mjs';
import { checkStable } from '../boundary/probe.mjs';
import { execute } from '../boundary/transport.mjs';
import { path, readBlock } from './run.mjs';
import { decide, protocol, screen } from './trial.mjs';

const line = row => JSON.stringify(row) + '\n';
const tail = join(local, 'fields-claude-baseline-2-tail.jsonl');
const affected = b => b.agent === 'claude' && b.arm === 'baseline' && b.repeat === 2;
const stop = 14;
const stopped = 'fields-code-02';
export const charges = [
  [2118, 22, 0, 49], [55, 2167, 0, 62], [139, 2254, 0, 283],
  [170, 2520, 0, 34], [1486, 2703, 0, 504], [164, 4543, 0, 35],
];

// This split applies only to the manual baseline. Validate its original
// receipts before sending the stripped rows to the same metering parser.
function decode(study, block, raw) {
  assert.ok(affected(block));
  const receipts = new Map();
  const rows = raw.split('\n').map(entry => {
    if (!entry) return entry;
    const row = JSON.parse(entry);
    if (!Object.hasOwn(row, 'host')) return entry;
    const { host, proof, reply, delivered, consulted, ...rest } = row;
    assert.deepEqual(host, []);
    assert.ok(!receipts.has(rest.id));
    if (rest.status !== 'unmetered') {
      assert.equal(typeof consulted, 'boolean');
      assert.equal(typeof reply, 'string');
      if (proof !== null) {
        assert.equal(rest.status, 'complete');
        assert.ok(proof.text && proof.text === formatProof(proof.before, proof.after));
      }
      assert.equal(delivered, reply + (proof ? '\n\n' + proof.text : ''));
    }
    receipts.set(rest.id, { host, proof, reply, consulted });
    return JSON.stringify(rest);
  }).join('\n');
  const { trials } = readLedger(study, block, rows);
  assert.equal(receipts.size, trials.length);
  return trials.map(t => {
    assert.ok(receipts.has(t.id));
    return { ...t, ...receipts.get(t.id) };
  });
}

async function prefix(study, block) {
  const raw = await readFile(path(block), 'utf8');
  assert.ok(raw.endsWith('\n'));
  assert.equal(block.schedule[stop - 1].id, stopped);
  // Temporary parser sentinel only. The recorded stream ends in six
  // charges. Neither an additional call nor a final price can be inferred.
  const marker = { id: stopped, status: 'unmetered', problem: 'no-final', host: [] };
  const trials = decode(study, { ...block, schedule: block.schedule.slice(0, stop) },
    raw + line(marker) + line({ complete: study.planSha256 }));
  assert.ok(trials.slice(0, -1).every(t => t.status === 'complete'));
  assert.deepEqual(trials.map(t => t.calls.length), [1,3,5,1,1,3,1,5,3,1,1,1,1,6]);
  const last = trials.at(-1);
  assert.deepEqual(last.calls, charges.map(([input, cacheRead, cacheWrite, output]) =>
    ({ input, cacheRead, cacheWrite, output, extraCost: 0 })));
  trials[stop - 1] = { id: stopped, status: 'interrupted', calls: last.calls };
  return trials;
}

export async function readResumed(study, block, routed) {
  if (!affected(block) || !await stat(tail).catch(e => { if (e.code !== 'ENOENT') throw e; })) {
    return readBlock(study, block, routed);
  }
  const start = await prefix(study, block);
  return start.concat(decode(study, { ...block, schedule: block.schedule.slice(stop) }, await readFile(tail, 'utf8')));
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

async function collectBlock(study, block, open, inputs, compare, routed) {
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
        if (arm === 'optimized') {
          const answer = await decide(item);
          assert.deepEqual(answer, routed.get(id) ?? null);
          if (answer) {
            await append({ id, status: 'local', ...answer });
            console.log(agent, arm, repeat, id, 'local, no model call');
            continue;
          }
        }
        const { calls, ...row } = await execute({
          open, endpoint, agent, arm: 'baseline', item, plan, onCharge: charge => append({ charge }),
          firstInput(hash) {
            if (!hash || compare && !routed.has(id) && inputs.get(id) !== hash) throw new Error('Unmatched first input for ' + id);
            if (!compare && !routed.has(id)) inputs.set(id, hash);
          },
        });
        await append(row);
        console.log(agent, arm, repeat, id, row.status, 'metered', calls.length, 'host tests', row.host.length);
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
  else await readBlock(study, block, routed);
}

async function verifyPrefix(study, routed) {
  assert.equal(study.planSha256, '651dd14fba19e92f6fae5a854a826b126f69979e8e884cd775f193d954ae154d');
  assert.equal(process.version, study.plan.node);
  for (const b of study.blocks.slice(0, 4)) await readBlock(study, b, routed);
  await prefix(study, study.blocks[4]);
}

async function resume(study, routed, open) {
  const { plan, blocks } = study;
  for (const file of [tail, ...blocks.slice(5).map(path)]) {
    await assert.rejects(stat(file), { code: 'ENOENT' }, 'Refusing to duplicate a started attempt.');
  }
  for (const agent of ['claude', 'codex']) {
    version(plan, agent);
    await checkStable(open, agent, plan.toolHashes[agent]);
  }
  // The original opening digests only lived in memory. Reconstruct the
  // overlapping part against a rejecting endpoint. No inference or credit.
  const inputs = new Map();
  const block = blocks[4], { agent, arm } = block;
  for (const { id } of block.schedule.slice(0, stop)) {
    if (routed.has(id)) continue;
    const item = study.items.find(t => t.id === id);
    await open({ item, agent, arm, completed: () => false }, run =>
      bridge({ agent, run, limit: 1, model: plan.runtime.model }, ({ packet, index, reject }) => {
        const { paired, hash } = prepare(agent, arm, item, packet, index);
        assert.equal(hash, plan.toolHashes[agent]);
        assert.ok(paired && !index);
        inputs.set(id, paired);
        reject();
      }));
  }
  assert.equal(inputs.size, 12);
  console.log('Reconstructed 12 openings without inference. Resuming 74 untouched attempts.');
  await collectBlock(study, { ...block, schedule: block.schedule.slice(stop) }, open, inputs, false, routed);
  await collectBlock(study, blocks[5], open, inputs, true, routed);
  console.log('Claude Code complete. Its interrupted repeat cannot qualify.');
  const fresh = new Map();
  await collectBlock(study, blocks[6], open, fresh, false, routed);
  await collectBlock(study, blocks[7], open, fresh, true, routed);
  assert.equal(fresh.size, 19);
  console.log('Codex matched all 19 common openings in the second round.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  const routed = await screen(study);
  await verifyPrefix(study, routed);
  if (process.argv[2] === 'remaining') await withProjects(open => resume(study, routed, open));
  else if (process.argv[2] === 'check') console.log('Verified 101 completed attempts and 6 charges on the interrupted repair.');
  else throw Error('Use check or remaining.');
}
