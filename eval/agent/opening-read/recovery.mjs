import { execFileSync } from 'node:child_process';
import { appendFile, stat, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { executable } from '../runtime.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { readLedger } from '../checked/run.mjs';
import { withProjects } from '../grounded/client.mjs';
import { checkStable, setup } from './probe.mjs';
import { execute } from './transport.mjs';

import assert from 'node:assert/strict';
import { protocol, readBlock, source } from './run.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { prepare } from '../grounded/prepare.mjs';
import { inputDigest } from '../steady/stability.mjs';

const path = b => join(local, ['opening-read', b.agent, b.arm, b.repeat].join('-') + '.jsonl');
const tail = join(local, 'opening-read-codex-optimized-2-tail.jsonl');
const affected = b => b.agent === 'codex' && b.arm === 'optimized' && b.repeat === 2;
const line = row => JSON.stringify(row) + '\n';
const planHash = '7e40507273456040202b1b504f8e7e2ed7803fd3e4da7d8196f3f70399e42d47';

// The pause ended the client before a final receipt. Use the existing
// unmetered marker in memory only. No extra inference is asserted.
export function pausedPrefix(study, block, raw) {
  assert.equal(study.planSha256, planHash);
  assert.ok(affected(block) && raw.endsWith('\n'));
  const missing = { id: 'suite-code-03', status: 'unmetered', problem: 'no-final' };
  const { trials } = readLedger(study, { ...block, schedule: block.schedule.slice(0, 4) },
    raw + line(missing) + line({ complete: study.planSha256 }));
  assert.ok(trials.slice(0, 3).every(t => t.status === 'complete'));
  assert.deepEqual(trials.map(t => t.calls.length), [1, 1, 2, 3]);
  validateCalls(study, trials);
  return trials;
}

export async function readTrialBlock(study, block) {
  if (!affected(block)) return readBlock(study, block);
  const prefix = pausedPrefix(study, block, await readFile(path(block), 'utf8'));
  const rest = readLedger(study, { ...block, schedule: block.schedule.slice(4) }, await readFile(tail, 'utf8'));
  return { trials: [...prefix, ...rest.trials] };
}

function validateCalls(study, trials) {
  for (const { calls } of trials) for (const c of calls) {
    assert.deepEqual(Object.keys(c).sort(), ['cacheRead', 'cacheWrite', 'extraCost', 'input', 'output']);
    assert.ok(Object.values(c).every(n => Number.isSafeInteger(n) && n >= 0));
    const input = c.input + c.cacheRead + c.cacheWrite;
    assert.ok(input > 0 && c.output > 0 && c.output <= study.plan.output && c.extraCost === 0 &&
      input + c.output < study.plan.context);
  }
}

async function audit(study) {
  const charges = [];
  for (const block of study.blocks.slice(0, 9)) {
    const { trials } = await readBlock(study, block);
    assert.ok(trials.every(t => t.status !== 'unmetered'));
    validateCalls(study, trials);
    charges.push(trials.reduce((n, t) => n + t.calls.length, 0));
  }
  assert.deepEqual(charges, [25, 29, 30, 27, 29, 32, 31, 28, 24]);
  const b = study.blocks[9];
  pausedPrefix(study, b, await readFile(path(b), 'utf8'));
  console.log('Verified 111 closed sessions, one paused repair, 262 known charges. No price inferred for missing usage.');
}

// Same cold server, provider calls, opening checks and charge accounting
// as run.mjs. A separate file receives only the untouched tail.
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

async function collectBlock(study, block, open, inputs) {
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
          firstInput(hash, installed) {
            const previous = inputs.get(id) ?? { hash, arms: new Set() };
            if (previous.hash !== hash || !hash || previous.arms.has(arm) ||
                (arm === 'baseline' ? installed !== null : !installed ||
                  previous.installed && previous.installed !== installed)) {
              throw new Error('Unmatched first input for ' + id);
            }
            if (installed) previous.installed = installed;
            previous.arms.add(arm);
            inputs.set(id, previous);
          },
        });
        await append(row);
        console.log(agent, arm, repeat, id, row.status, 'calls', calls.length, 'reports received', row.tools?.filter(t => t.received).length ?? '-');
        if (row.status === 'unmetered') return;
        const state = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(10000) });
        const models = (await state.json()).models;
        if (!state.ok || models?.length !== 1 || models[0].digest !== plan.runtime.digest ||
            models[0].context_length !== plan.context) throw new Error('Model or context changed.');
      }
    });
  }
  await append({ complete: planSha256 });
  readLedger(study, block, await readFile(file, 'utf8'));
}

async function remaining(study, open) {
  const { blocks, plan } = study;
  assert.equal(process.version, plan.node);
  assert.ok(study.screen.selected && !study.screen.wrong);
  for (const [file, hash] of Object.entries(plan.setupSources)) assert.equal(sha256(await source(file)), hash);
  for (const file of [tail, ...blocks.slice(10).map(path)]) {
    await assert.rejects(stat(file), { code: 'ENOENT' }, 'Refusing to repeat a continuation.');
  }
  for (const agent of ['codex', 'claude']) {
    version(plan, agent);
    await checkStable(open, agent, plan.toolHashes[agent]);
  }
  const inputs = new Map();
  const b = blocks[9];
  const { agent, arm } = b;
  // The first four digests lived in the stopped process. Reconstruct the
  // opening, including the installed guide, without a provider or tools.
  // These comparisons cannot certify what the original session saw.
  for (const { id } of b.schedule.slice(0, 4)) {
    const item = study.items.find(t => t.id === id);
    const { result, tools } = await open({ agent, arm: setup(arm), item }, run =>
      bridge({ agent, model: plan.runtime.model, limit: 1, run }, ({ packet, index, reject }) => {
        assert.equal(index, 0);
        const { body, paired, hash } = prepare(agent, setup(arm), item, packet, index);
        assert.equal(hash, plan.toolHashes[agent]);
        assert.ok(paired && !inputs.has(id));
        inputs.set(id, { hash: paired, installed: inputDigest(agent, body), arms: new Set([arm]) });
        return reject();
      }));
    assert.ok(result.count === 1 && !tools.length);
  }
  assert.equal(inputs.size, 4);
  console.log('Four openings reconstructed without inference. Continuing 32 untouched sessions.');
  await collectBlock(study, { ...b, schedule: b.schedule.slice(4) }, open, inputs);
  await collectBlock(study, blocks[10], open, inputs);
  await collectBlock(study, blocks[11], open, inputs);
  assert.equal(inputs.size, 12);
  assert.ok([...inputs.values()].every(t => t.arms.size === 3));
  console.log('Eight direct matches plus four reconstructed openings. Codex round two remains inconclusive.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  await audit(study);
  if (process.argv[2] === 'remaining') await withProjects(open => remaining(study, open));
  else if (process.argv[2] !== 'audit') throw Error('Use audit or remaining for the paused study only.');
}
