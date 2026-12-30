// Separate follow-up collector for the exact stopped prefix in continuation.md.
// Preserve all original starts. Do not write to any of the original ledgers.
import assert from 'node:assert/strict';
import { appendFile, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { local } from '../collect.mjs';
import { readLedger } from '../checked/run.mjs';
import { version } from '../warm-path/transport.mjs';
import { withProjects } from '../observed-failure/client.mjs';
import { cold } from '../observed-failure/boot.mjs';
import { prepare } from '../grounded/prepare.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { probe } from './probe.mjs';
import { execute } from './transport.mjs';
import { protocol, ledger } from './run.mjs';

const line = o => JSON.stringify(o)+'\n';
const path = (b,name = 'public-pair-followup') => join(local,[name,b.agent,b.arm,b.repeat].join('-')+'.jsonl');
const absent = file => assert.rejects(stat(file),{code:'ENOENT'},'Refusing to repeat a started block.');
const affected = b => b.agent === 'claude' && b.arm === 'baseline' && b.repeat === 1;

export function prefix(study,raw) {
  assert.equal(study.planSha256,'64421df426b020adce91803de5a785dd39cb32fa4dee96c1b2c5d566f118c45f');
  const block = study.blocks[3];
  assert.ok(affected(block) && raw.endsWith('\n'));
  const entries = raw.slice(0,-1).split('\n');
  assert.equal(entries.length,16);
  assert.ok(entries.every(t => JSON.stringify(JSON.parse(t)) === t));
  // These two terminators frame a private copy for the parser. Never infer
  // a final charge, completion or tool receipt from a missing record.
  const stop = { id:'pair-02',status:'unmetered',problem:'no-final' };
  const start = { ...block,schedule:block.schedule.slice(0,2) };
  const data = readLedger(study,start,raw+line(stop)+line({complete:study.planSha256}));
  assert.deepEqual(data.trials.map(t => [t.id,t.status,t.calls.length]),[
    ['pair-01','limit',8],['pair-02','unmetered',4],
  ]);
  assert.ok(data.trials.every(t => t.calls.every(c =>
    Object.keys(c).sort().join(',') === 'cacheRead,cacheWrite,extraCost,input,output' &&
    Object.values(c).every(n => Number.isSafeInteger(n) && n >= 0) && c.output > 0 && c.input+c.cacheRead > 0)));
  return data.trials;
}

const stopped = async study => prefix(study,await readFile(path(study.blocks[3],'public-pair'),'utf8'));
const tail = b => affected(b) ? {...b,schedule:b.schedule.slice(2)} : b;
export async function readFollowup(study,b) {
  if (b.repeat === 1 && !affected(b)) return ledger(study,b);
  const {trials} = readLedger(study,tail(b),await readFile(path(b),'utf8'));
  return {trials:affected(b) ? [...await stopped(study),...trials] : trials};
}

// Reject unexpected models and non-streaming requests before inference as
// usual. If the bridge stops after matched charges, keep them, count a
// failure, invalidate the price and start the next task cold.
export async function guarded(options,run = execute) {
  const known = [];
  try {
    return await run({...options,onCharge:async c => {
      await options.onCharge(c);
      known.push(c);
    }});
  } catch (e) {
    if (e.message !== 'Unexpected client settings.' || !known.length ||
        known.length >= options.plan.limit || !e.stack?.includes('workspace/bridge.mjs:')) throw e;
    console.log('Stopped session on rejected settings. Preserving charges.');
    return {id:options.item.id,status:'unmetered',problem:'no-final',calls:known};
  }
}

async function collectBlock(study, block, open, inputs) {
  const { plan, planSha256 } = study;
  const { agent, arm, repeat, schedule } = tail(block);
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
        const { calls, ...row } = await guarded({
          // Both setups use the unmodified manual tool server.
          open: (options, run) => open({ ...options, arm:'baseline' }, run),
          pair:arm === 'pair' ? study.registered.get(id) : null,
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
        console.log(agent, arm, repeat, id, row.status, 'calls', calls.length, 'paired read',row.tools?.some(t => t.pairAt) ?? '-');
        if (row.status === 'unmetered') return;
        const state = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(10000) });
        const models = (await state.json()).models;
        if (!state.ok || models?.length !== 1 || models[0].digest !== plan.runtime.digest ||
            models[0].context_length !== plan.context) throw new Error('Model or context changed.');
      }
    });
  }
  await append({ complete: planSha256 });
  await readFollowup(study,block);
}

async function audit(study) {
  for (const b of study.blocks.slice(0,3)) await ledger(study,b);
  await stopped(study);
  for (const b of study.blocks.slice(4)) await absent(path(b,'public-pair'));
  console.log('Verified 36 finished records, one limit and four known charges on the interrupted task.');
}

async function main(action) {
  assert.ok(['audit','collect'].includes(action));
  const study = await protocol();
  const {blocks,items,plan} = study;
  await audit(study);
  if (action === 'audit') return;
  assert.equal(process.version,plan.node);
  for (const b of blocks.slice(3)) await absent(path(b));
  for (const agent of ['codex','claude']) version(plan,agent);
  await probe(['codex','claude'],plan);
  await withProjects(async open => {
    const b = blocks[3];
    const {agent} = b;
    const prior = new Map();
    // Original opening digests were memory-only. These fresh probes cost no
    // model calls. They cannot restore the lost direct match for round one.
    for (const {id} of tail(b).schedule) {
      const item = items.find(t => t.id === id);
      await open({item,agent,arm:'baseline'},run => bridge({agent,run,limit:1,model:plan.runtime.model},
        ({packet,index,reject}) => {
          const {paired,hash} = prepare(agent,'baseline',item,packet,index);
          assert.equal(hash,plan.toolHashes[agent]);
          assert.ok(!index && paired);
          prior.set(id,{hash:paired,arms:new Set(['pair'])});
          reject();
        }));
    }
    assert.equal(prior.size,10);
    await collectBlock(study,b,open,prior);
    assert.ok([...prior.values()].every(t => t.arms.size === 2));
    console.log('Checked ten reconstructed openings. Claude round one remains incomplete.');
    for (const i of [4,6]) {
      const inputs = new Map();
      for (const block of blocks.slice(i,i+2)) await collectBlock(study,block,open,inputs);
      assert.ok(inputs.size === 12 && [...inputs.values()].every(t => t.arms.size === 2));
      console.log('Matched 12 sets of identical opening inputs before tool use.');
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2]).catch(error => {
    console.error('Stopped. Preserve all local records.',error.code ?? error.name,
      error.stack?.split('\n').filter(t => t.includes('eval/agent/')).slice(0,4));
    process.exitCode = 1;
  });
}
