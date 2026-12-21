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
import { protocol, readBlock, parseLedger } from './run.mjs';
import { execute } from './transport.mjs';

// Specific to the paused run. Never continue a partially measured task or
// write into a primary file. Independent replications use run.mjs.
const digest = '2457353e820f74290dc4ca7b3157e67addf6c35134eed47a56c65b6f12fd7b43';
const interrupted = 19;
const fileName = b => [b.agent, b.arm, b.repeat].join('-') + '.jsonl';
const primary = b => join(local, 'map-' + fileName(b));
const path = b => join(local, 'map-supplement-' + fileName(b));
const header = ({ planSha256 }, { agent, arm, repeat }) => ({ planSha256, agent, arm, repeat });
const line = row => JSON.stringify(row) + '\n';

export function interruptedPrefix(study, raw) {
  const block = study.blocks[interrupted];
  if (study.planSha256 !== digest || fileName(block) !== 'claude-optimized-4.jsonl' ||
      !raw.endsWith('\n')) throw new Error('Unexpected collection boundary.');
  const id = block.schedule[13].id;
  const rows = raw.slice(0, -1).split('\n');
  if (id !== 'map-code-03' || !same(rows.splice(-4).map(s => JSON.parse(s)), [
    { start: id },
    { charge: { input: 1160, output: 24, cacheRead: 21, cacheWrite: 0, extraCost: 0 } },
    { charge: { input: 59, output: 28, cacheRead: 1183, cacheWrite: 0, extraCost: 0 } },
    { charge: { input: 55, output: 25, cacheRead: 1269, cacheWrite: 0, extraCost: 0 } },
  ])) throw new Error('Unexpected interrupted session.');
  const prior = parseLedger(study, { ...block, schedule: block.schedule.slice(0, 13) },
    rows.join('\n') + '\n' + line({ complete: digest }));
  if (prior.trials.some(t => t.status !== 'complete') ||
      prior.trials.reduce((n, t) => n + t.calls.length, 0) !== 35) throw new Error('Changed partial block.');
  // This category denotes an unverified end after the pause. It does not
  // assert that the runtime actually started another model call.
  return raw + line({ id, status: 'unmetered', problem: 'no-final' });
}

async function verifyBoundary(study) {
  let calls = 0;
  for (const b of study.blocks.slice(0, interrupted)) {
    const { trials } = await readBlock(study, b);
    if (trials.some(t => t.status !== 'complete')) throw new Error('Unexpected earlier failure.');
    calls += trials.reduce((n, t) => n + t.calls.length, 0);
  }
  if (calls !== 684) throw new Error('Changed original call count.');
  const prefix = interruptedPrefix(study, await readFile(primary(study.blocks[interrupted]), 'utf8'));
  for (const block of study.blocks.slice(interrupted + 1)) {
    try { await readFile(primary(block)); } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    throw new Error('Primary collection has more attempts.');
  }
  return prefix;
}

export async function supplementalBlock(study, block) {
  const index = study.blocks.indexOf(block);
  if (index < 0 || study.planSha256 !== digest) throw new Error('Unexpected study.');
  if (index < interrupted) return readBlock(study, block);
  const raw = await readFile(path(block), 'utf8');
  if (index === interrupted && !raw.startsWith(await verifyBoundary(study))) {
    throw new Error('Changed partial ledger.');
  }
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
  const prefix = await verifyBoundary(study);
  await preflight(study, open);
  const { plan } = study;
  // An entire 16-project block is a single cache history. Resume only at a
  // verified boundary. Never replace or skip a partial or malformed block.
  let first = -1;
  for (const [index, block] of study.blocks.entries()) {
    if (index < interrupted) continue;
    try {
      await supplementalBlock(study, block);
      if (first !== -1) throw new Error('Unexpected gap between completed blocks.');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      if (first === -1) first = index;
    }
  }
  if (first === -1) return console.log('All map blocks are complete.');
  for (const block of study.blocks.slice(first)) {
    const { agent, arm, repeat } = block;
    version(study, agent);
    const file = path(block);
    const partial = block === study.blocks[interrupted];
    await writeFile(file, partial ? prefix : line(header(study, block)), { flag: 'wx', mode: 0o600 });
    const append = row => appendFile(file, line(row));
    let cursor = partial ? 14 : 0;
    while (cursor < block.schedule.length) {
      await withLocalServer(async endpoint => {
        if (!same(await localModel(plan.runtime.model, endpoint), plan.runtime)) throw new Error('Unexpected runtime.');
        await waitForCold(endpoint);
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
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  if (process.argv[2] === 'audit') {
    await verifyBoundary(study);
    console.log('Verified 317 completed attempts, one pause with three recorded charges and 66 unstarted sessions.');
  } else if (process.argv[2] === 'collect') await withFixture(open => collect(study, open));
  else throw new Error('Use audit or collect.');
}
