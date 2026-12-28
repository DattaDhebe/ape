// Preserve the stopped collection. Only the five untouched cold blocks
// may run here, and only after rechecking the original interruption.
import { execFileSync } from 'node:child_process';
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { executable } from '../runtime.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { readLedger } from '../checked/run.mjs';
import { protocol, readBlock, source } from './run.mjs';
import { withProjects } from './client.mjs';
import { checkStable } from './probe.mjs';
import { execute } from './transport.mjs';

const frozen = 'a4e43edeef4d58a9edc5d5fcc58e1c6f0e536a776eb9a81d0f680ef386268f20';
const stopped = 6;
const file = (b, extra = false) => join(local, (extra ? 'tool-guide-supplement-' : 'tool-guide-') +
  [b.agent, b.arm, b.repeat].join('-') + '.jsonl');
const line = row => JSON.stringify(row) + '\n';

export function interruptedBlock(study, raw) {
  const b = study.blocks[stopped];
  const id = 'suite-code-01';
  if (study.planSha256 !== frozen || b.agent !== 'claude' || b.arm !== 'baseline' || b.repeat !== 2 ||
      b.schedule.length !== 15 || b.schedule.at(-1).id !== id || !raw.endsWith('\n')) {
    throw Error('Unexpected interruption boundary.');
  }
  const charges = [[2083, 50, 21], [636, 72, 2133], [54, 58, 2819]].map(
    ([input, output, cacheRead]) => ({ charge: { input, output, cacheRead, cacheWrite: 0, extraCost: 0 } }));
  const tail = raw.slice(0, -1).split('\n').slice(-4).map(s => JSON.parse(s));
  if (!same(tail, [{ start: id }, ...charges])) throw Error('Unexpected final charges.');
  // In memory only. No inference or reconstructed tool history for this row.
  const block = readLedger(study, b, raw + line({ id, status: 'unmetered', problem: 'no-final' }) +
    line({ complete: frozen }));
  if (block.trials.slice(0, -1).some(t => t.status === 'unmetered')) throw Error('Unexpected earlier gap.');
  return block;
}

export async function supplementalBlock(study, b) {
  const i = study.blocks.indexOf(b);
  if (i < 0 || study.planSha256 !== frozen) throw Error('Wrong study.');
  if (i < stopped) return readBlock(study, b);
  if (i === stopped) return interruptedBlock(study, await readFile(file(b), 'utf8'));
  await absent(file(b));
  return readLedger(study, b, await readFile(file(b, true), 'utf8'));
}

async function absent(path) {
  try { await readFile(path); } catch (e) {
    if (e.code === 'ENOENT') return;
    throw e;
  }
  throw Error('Another block exists. Do not recollect any attempt.');
}

// The bridge rejects an unexpected model or non-streaming request before
// forwarding it. Never change settings or retry the attempt. As with the
// original stop, keep known usage and withhold the affected bill.
export async function attempt(params, invoke = execute) {
  let opened = false;
  const calls = [];
  try {
    return await invoke({ ...params, firstInput(...args) {
      params.firstInput(...args);
      opened = true;
    }, async onCharge(charge) {
      await params.onCharge(charge);
      calls.push(charge);
    } });
  } catch (error) {
    if (!(error instanceof Error) || error.message !== 'Unexpected client settings.' || !opened || !calls.length ||
        calls.length >= params.plan.limit) throw error;
    return { id: params.item.id, status: 'unmetered', problem: 'no-final', calls };
  }
}

function version(plan, agent) {
  const actual = execFileSync(executable(agent), ['--version'], { encoding: 'utf8', windowsHide: true }).trim();
  if (plan.agents[agent] !== actual) throw Error('Unexpected client version.');
}

async function collectBlock(study, block, open, inputs) {
  const { agent, arm, repeat, schedule } = block;
  const { plan, planSha256 } = study;
  version(plan, agent);
  const path = file(block, true);
  const append = row => appendFile(path, line(row));
  let cursor = 0;
  while (cursor < schedule.length) {
    await withLocalServer(async endpoint => {
      if (!same(await localModel(plan.runtime.model, endpoint), plan.runtime)) throw Error('Unexpected runtime.');
      await waitForCold(endpoint);
      if (!cursor) await writeFile(path, line({ planSha256, agent, arm, repeat }), { flag: 'wx', mode: 0o600 });
      while (cursor < schedule.length) {
        const { id } = schedule[cursor++];
        await append({ start: id });
        const { calls, ...row } = await attempt({
          open, endpoint, agent, arm, item: study.items.find(t => t.id === id), plan,
          onCharge: charge => append({ charge }),
          firstInput(hash, installed) {
            const previous = inputs.get(id) ?? { hash, arms: new Set() };
            if (!hash || hash !== previous.hash || previous.arms.has(arm) ||
                (arm === 'baseline' ? installed !== null : !installed ||
                  previous.installed && previous.installed !== installed)) throw Error('Mismatched opening.');
            if (installed) previous.installed = installed;
            previous.arms.add(arm);
            inputs.set(id, previous);
          },
        });
        await append(row);
        console.log(agent, arm, repeat, id, row.status, 'calls', calls.length, row.problem ?? '');
        if (row.status === 'unmetered') return;
        const state = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(10000) });
        const models = (await state.json()).models;
        if (!state.ok || models?.length !== 1 || models[0].digest !== plan.runtime.digest ||
            models[0].context_length !== plan.context) throw Error('Model or context changed.');
      }
    }, { context: plan.context, warm: true });
  }
  await append({ complete: planSha256 });
  await supplementalBlock(study, block);
}

async function boundary(study) {
  for (const b of study.blocks.slice(0, stopped + 1)) await supplementalBlock(study, b);
  for (const b of study.blocks.slice(stopped + 1)) {
    await absent(file(b));
    await absent(file(b, true));
  }
  if (study.blocks.length !== 12) throw Error('Unexpected schedule.');
  console.log('Verified 105 prior starts. Five untouched blocks remain.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const action = process.argv[2];
  if (!['audit', 'collect'].includes(action)) throw Error('Use audit or collect.');
  const study = await protocol();
  await boundary(study);
  if (action === 'collect') {
    const { plan } = study;
    if (process.version !== plan.node) throw Error('Unexpected Node version.');
    for (const [p, hash] of Object.entries(plan.setupSources)) {
      if (sha256(await source(p)) !== hash) throw Error('Changed installer file.');
    }
    await withProjects(async open => {
      for (const agent of ['claude', 'codex']) {
        version(plan, agent);
        await checkStable(open, agent, plan.toolHashes[agent]);
      }
      for (const [agent, size] of [['claude', 2], ['codex', 3]]) {
        const inputs = new Map();
        const blocks = study.blocks.slice(stopped + 1).filter(b => b.agent === agent);
        if (blocks.length !== size) throw Error('Unexpected remaining blocks.');
        for (const b of blocks) await collectBlock(study, b, open, inputs);
        if (inputs.size !== 15 || [...inputs.values()].some(t => t.arms.size !== size)) throw Error('Missing opening.');
        console.log('Matched 15 sets of', size, agent, 'openings in the supplement.');
      }
    });
  }
}
