// A one-time supplement after the original process stopped in Claude
// Standard, repeat 1. Work on a copy. Never alter or retry that attempt.
import { execFileSync } from 'node:child_process';
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { local } from '../collect.mjs';
import { executable } from '../runtime.mjs';
import { localModel } from '../route/native.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { readLedger } from '../checked/run.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { protocol, readBlock } from './run.mjs';
import { withProjects } from './client.mjs';
import { prepare, initial } from './policy.mjs';
import { checkStable } from './probe.mjs';
import { execute } from './transport.mjs';

const line = row => JSON.stringify(row) + '\n';
const agent = 'claude', arm = 'baseline';
const interrupted = 'suite-code-02';

export function boundary(study, raw) {
  const { planSha256, blocks } = study;
  const block = blocks[3];
  assert.equal(planSha256, 'c3c238638df307358b7f66032e0977719c06a852c97bcf1f43f174054fbc8a1b');
  assert.equal(block.schedule[19].id, interrupted);
  if (!raw.endsWith('\n')) throw new Error('Truncated record.');
  // The original file stopped after five complete counters with no
  // terminal result. No assumption about the last outstanding call.
  const failure = line({ id: interrupted, status: 'unmetered', problem: 'no-final' });
  const { trials } = readLedger(study, { ...block, schedule: block.schedule.slice(0, 20) },
    raw + failure + line({ complete: planSha256 }));
  if (trials.at(-1).calls.length !== 5 || trials.flatMap(t => t.calls).length !== 62 ||
      trials.slice(0, -1).some(t => t.status === 'unmetered')) throw new Error('Wrong interruption.');
  return { failure, remaining: block.schedule.slice(20) };
}

// This is a new local input check, without inference. The original four
// optimized fingerprints were in memory and cannot be recovered. These
// pairs are descriptive only, even when the new fingerprints agree.
async function probe(open, plan, item) {
  const arm = 'optimized';
  let digest;
  await open({ item, agent, arm }, run => bridge({
    run, agent, model: plan.runtime.model, limit: plan.limit,
  }, ({ packet, index, reject }) => {
    assert.equal(index, 0);
    const { body, hash } = prepare(agent, arm, item, packet, index);
    assert.equal(hash, plan.toolHashes[agent]);
    digest = initial(agent, arm, body, item, packet);
    return reject();
  }));
  assert.ok(digest);
  return digest;
}

async function supplement() {
  const study = await protocol();
  const { plan, planSha256, blocks, items } = study;
  assert.equal(process.version, plan.node);
  assert.equal(execFileSync(executable(agent), ['--version'], {
    encoding: 'utf8', windowsHide: true,
  }).trim(), plan.agents[agent]);
  for (const block of blocks.slice(0, 3)) await readBlock(study, block);
  const raw = await readFile(join(local, 'interruption.local.jsonl'), 'utf8');
  const { failure, remaining } = boundary(study, raw);
  const file = join(local, 'contract-claude-baseline-1.jsonl');
  const append = row => appendFile(file, line(row));
  await withProjects(async open => {
    await checkStable(open, agent, plan.toolHashes[agent]);
    const inputs = new Map();
    for (const { id } of remaining) {
      inputs.set(id, await probe(open, plan, items.find(t => t.id === id)));
    }
    console.log('Four replacement input checks completed without inference.');
    try {
      await writeFile(file, raw + failure, { flag: 'wx', mode: 0o600 });
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      // The server may have timed out before the first start marker.
      // Any later byte means an attempt may already have been charged.
      if (await readFile(file, 'utf8') !== raw + failure) throw new Error('Supplement already started.');
    }
    let cursor = 0;
    while (cursor < remaining.length) {
      await withLocalServer(async endpoint => {
        assert.deepEqual(await localModel(plan.runtime.model, endpoint), plan.runtime);
        await waitForCold(endpoint);
        while (cursor < remaining.length) {
          const { id } = remaining[cursor++];
          const item = items.find(t => t.id === id);
          await append({ start: id });
          const { calls, ...row } = await execute({
            open, endpoint, agent, arm, item, plan, onCharge: charge => append({ charge }),
            firstInput: value => assert.equal(value, inputs.get(id)),
          });
          await append(row);
          console.log('Supplement', id, row.status, calls.length, 'known calls');
          if (row.status === 'unmetered') return;
          const state = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(10000) });
          const { models } = await state.json();
          assert.ok(state.ok && models.length === 1 && models[0].digest === plan.runtime.digest &&
            models[0].context_length === plan.context);
        }
      }, { context: plan.context, warm: true });
    }
  });
  await append({ complete: planSha256 });
  await readBlock(study, blocks[3]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await supplement();
