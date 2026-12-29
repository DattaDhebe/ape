// Independent experiment on the untouched suffix. The original ledgers
// are never opened for writing, resumed or used to select a subset by score.
import assert from 'node:assert/strict';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { readLedger } from '../checked/run.mjs';
import { execute } from './transport.mjs';
import { version } from '../warm-path/transport.mjs';
import { withProjects } from './client.mjs';
import { checkStable } from './probe.mjs';
import { protocol, source } from './run.mjs';
import { cold } from './boot.mjs';

export async function design() {
  const original = await protocol();
  const raw = await source('holdout.json');
  const design = JSON.parse(raw);
  assert.equal(design.parent,original.planSha256);
  assert.deepEqual(design.ids,original.items.slice(6).map(t => t.id));
  for (const [file,hash] of Object.entries(design.sources)) assert.equal(sha256(await source(file)),hash,file);
  const items = original.items.slice(6);
  const blocks = original.blocks.map(b => ({ ...b, schedule:b.schedule.filter(t => design.ids.includes(t.id)) }));
  return { parent:design.parent, plan:original.plan, planSha256:sha256(raw), items, blocks };
}

const path = b => join(local, ['observed-holdout',b.agent,b.arm,b.repeat].join('-')+'.jsonl');
const line = row => JSON.stringify(row)+'\n';
export const ledger = async (study,b) => readLedger(study,b,await readFile(path(b),'utf8'));

async function collectBlock(study, block, open, inputs) {
  const { plan, planSha256 } = study;
  const { agent, arm, repeat, schedule } = block;
  version(plan, agent);
  const file = path(block);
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
          // The native guides, prompt and tools are identical. Only the tool
          // server knows when to run the independently authorized suite.
          open: (options, run) => open({ ...options, arm }, run),
          endpoint, agent, item, plan, onCharge: charge => append({ charge }),
          firstInput(hash) {
            const previous = inputs.get(id) ?? { hash, arms: new Set() };
            if (previous.hash !== hash || !hash || previous.arms.has(arm)) {
              throw new Error('Unmatched first input for ' + id);
            }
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
  await ledger(study, block);
}

async function collect(study, open) {
  await mkdir(local, { recursive: true });
  let first = 0;
  for (const [i, block] of study.blocks.entries()) {
    try {
      await ledger(study, block);
      if (i !== first) throw new Error('Gap in collection.');
      first++;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  if (first % 2) throw new Error('Resume requires complete pairs of blocks.');
  for (let i = first; i < study.blocks.length; i += 2) {
    const inputs = new Map();
    for (const block of study.blocks.slice(i, i + 2)) await collectBlock(study, block, open, inputs);
    if (inputs.size !== study.items.length || [...inputs.values()].some(t => t.arms.size !== 2)) {
      throw new Error('Missing first inputs.');
    }
    console.log('Matched', inputs.size, 'sets of identical opening inputs before tool use.');
  }
}

async function main(action) {
  const study = await design();
  console.log(study.planSha256,study.items.length,'untouched projects,',study.blocks.length,'blocks');
  if (action === 'audit') return;
  assert.ok(['mock','collect','startup'].includes(action));
  assert.equal(process.version,study.plan.node);
  if (action === 'startup') return cold(study.plan,async () => console.log('Verified cold local model server.'));
  await withProjects(async open => {
    for (const agent of ['codex','claude']) {
      version(study.plan,agent);
      await checkStable(open,agent,study.plan.toolHashes[agent]);
    }
    if (action === 'collect') await collect(study,open);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2]).catch(error => {
    console.error('Stopped. Preserve all local records.',error.code ?? error.name,
      error.stack?.split('\n').filter(t => t.includes('eval/agent/')).slice(0,4));
    process.exitCode = 1;
  });
}
