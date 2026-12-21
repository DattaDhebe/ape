import { execFileSync } from 'node:child_process';
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { local } from '../collect.mjs';
import { executable } from '../runtime.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { checkStable } from './probe.mjs';
import { withFixture } from '../native/fixture.mjs';
import { protocol, parseLedger } from './run.mjs';
import { execute } from './transport.mjs';
import { supplementalBlock } from './supplement.mjs';

const digest = '2457353e820f74290dc4ca7b3157e67addf6c35134eed47a56c65b6f12fd7b43';
const saved = join(local, 'map-supplement-codex-map-4.jsonl');
const target = join(local, 'map-final-codex-map-4.jsonl');
const line = row => JSON.stringify(row) + '\n';

// One observed interruption in the last supplemental block. Never write
// to either earlier collection or resume an attempt that already started.
export function finalPrefix(study, raw) {
  const b = study.blocks[23];
  if (study.planSha256 !== digest || b.agent !== 'codex' || b.arm !== 'map' ||
      b.repeat !== 4 || b.schedule.length !== 16 || !raw.endsWith('\n')) {
    throw new Error('Unexpected collection boundary.');
  }
  const id = b.schedule[2].id;
  const rows = raw.slice(0, -1).split('\n');
  if (id !== 'map-extraction-04' || !same(rows.splice(-3).map(s => JSON.parse(s)), [
    { start: id },
    { charge: { input: 272, output: 56, cacheRead: 5082, cacheWrite: 0, extraCost: 0 } },
    { charge: { input: 76, output: 67, cacheRead: 5388, cacheWrite: 0, extraCost: 0 } },
  ])) throw new Error('Unexpected interrupted session.');
  const { trials } = parseLedger(study, { ...b, schedule: b.schedule.slice(0, 2) },
    rows.join('\n') + '\n' + line({ complete: digest }));
  if (trials.some(t => t.status !== 'complete') || !same(trials.map(t => t.calls.length), [1, 4])) {
    throw new Error('Changed partial block.');
  }
  return raw + line({ id, status: 'unmetered', problem: 'no-final' });
}

async function boundary(study) {
  const prior = [];
  for (const b of study.blocks.slice(0, 23)) prior.push(...(await supplementalBlock(study, b)).trials);
  if (prior.length !== 368 || prior.flatMap(t => t.calls).length !== 828 ||
      !same(prior.filter(t => t.status !== 'complete').map(t => t.id), ['map-code-03'])) {
    throw new Error('Unexpected earlier attempts.');
  }
  return finalPrefix(study, await readFile(saved, 'utf8'));
}

export async function collected(study, block) {
  if (block !== study.blocks[23]) return supplementalBlock(study, block);
  const raw = await readFile(target, 'utf8');
  if (!raw.startsWith(await boundary(study))) throw new Error('Different interrupted prefix.');
  return parseLedger(study, block, raw);
}

function version({ plan }, agent) {
  const actual = execFileSync(executable(agent), ['--version'], { encoding: 'utf8', windowsHide: true }).trim();
  if (plan.agents[agent] !== actual) throw new Error('Unexpected client version.');
}

async function preflight(study, open) {
  for (const agent of Object.keys(study.plan.agents)) {
    version(study, agent);
    for (const arm of ['baseline', 'map', 'optimized']) {
      await checkStable(open, agent, arm, study.plan.toolHashes[agent]);
      console.log('Verified', agent, arm, 'matched inputs, source checks and two save, fail, repair, pass sequences.');
    }
  }
}

async function collect(study, open) {
  const prefix = await boundary(study);
  await preflight(study, open);
  const { plan } = study;
  const block = study.blocks[23];
  const { agent, arm, repeat } = block;
  const append = row => appendFile(target, line(row));
  let cursor = 3;
  while (cursor < block.schedule.length) {
    await withLocalServer(async endpoint => {
      if (!same(await localModel(plan.runtime.model, endpoint), plan.runtime)) throw new Error('Unexpected runtime.');
      await waitForCold(endpoint);
      if (cursor === 3) await writeFile(target, prefix, { flag: 'wx', mode: 0o600 });
      while (cursor < block.schedule.length) {
        const { id } = block.schedule[cursor++];
        const item = study.items.find(t => t.id === id);
        await append({ start: id });
        const { calls, ...row } = await execute({ open, endpoint, agent, arm, item, plan,
          onCharge: charge => append({ charge }) });
        await append(row);
        console.log(agent, arm, repeat, id, row.status, 'calls', calls.length, row.problem ?? '');
        // Break the cache history on a rejected stream. No rerun and no
        // eligibility for the affected comparison. Keep every prior charge.
        if (row.status === 'unmetered') return;
        const state = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(10000) });
        const models = (await state.json()).models;
        if (!state.ok || models?.length !== 1 || models[0].digest !== plan.runtime.digest ||
            models[0].context_length !== plan.context) throw new Error('Model or context changed.');
      }
    }, { context: plan.context, warm: true });
  }
  await append({ complete: study.planSha256 });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  if (process.argv[2] === 'audit') {
    await boundary(study);
    console.log('Verified 369 completed attempts, two interruptions and 13 unstarted sessions.');
  } else if (process.argv[2] === 'collect') await withFixture(open => collect(study, open));
  else throw new Error('Use audit or collect.');
}
