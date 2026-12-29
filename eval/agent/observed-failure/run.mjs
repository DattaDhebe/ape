import assert from 'node:assert/strict';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { readText, sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { readLedger } from '../checked/run.mjs';
import { execute } from './transport.mjs';
import { version } from '../warm-path/transport.mjs';
import { withProjects } from './client.mjs';
import { checkStable } from './probe.mjs';
import { example } from '../patch-search/probe.mjs';
import { gradeCode } from '../code-grade.mjs';
import { render } from '../suite-feedback/render.mjs';

export const source = name => readText(new URL(name, import.meta.url));

async function audit(items) {
  for (const item of items) {
    const { files, file, publicTests, extraTests, tests, reference } = item;
    const initial = await render('baseline', files[file], publicTests, extraTests);
    assert.ok(initial.passes === 7 && initial.extra);
    for (const group of [publicTests, extraTests]) {
      const passes = await Promise.all(group.map(t => gradeCode(files[file],[t])));
      assert.equal(passes.filter(p => !p).length, 1);
    }
    assert.ok(await gradeCode(reference, [...publicTests, ...extraTests, ...tests]));
    assert.ok(!await gradeCode(files[file], tests));
  }
}

export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [file, hash] of Object.entries(plan.sources)) {
    assert.equal(sha256(await source(file)), hash, file);
  }
  const items = (await Promise.all(['en','fr','es'].map(async l => JSON.parse(await source(l+'.json')))))
    .flat().sort((a,b) => a.id.localeCompare(b.id));
  assert.equal(items.length, 12);
  assert.equal(new Set([...items, example].map(t => t.request)).size, 13);
  for (const [i,item] of items.entries()) {
    const { publicTests, extraTests, tests } = item;
    assert.equal(item.id, 'observed-' + String(i+1).padStart(2,'0'));
    assert.equal(item.language, ['en','fr','es'][i%3]);
    assert.ok(item.workload === 'code' && item.request.includes(item.file));
    assert.deepEqual([publicTests.length, extraTests.length, tests.length], [2,3,8]);
    const all = [...publicTests, ...extraTests, ...tests];
    assert.ok(all.every(t => t.preserveInput === true));
    assert.equal(new Set(all.map(t => JSON.stringify(t.input))).size, 13);
  }
  const blocks = [];
  for (const repeat of [1, 2]) {
    const schedule = (repeat === 1 ? items : items.toReversed()).map(({ id }) => ({ id }));
    for (const [i, agent] of (repeat === 1 ? ['codex', 'claude'] : ['claude', 'codex']).entries()) {
      for (const arm of i ? ['observed', 'baseline'] : ['baseline', 'observed']) {
        blocks.push({ agent, arm, repeat, schedule });
      }
    }
  }
  return { plan, planSha256: sha256(raw), items, blocks };
}

const path = b => join(local, ['observed-failure', b.agent, b.arm, b.repeat].join('-') + '.jsonl');
const line = row => JSON.stringify(row) + '\n';
export const readBlock = async (study, b) => readLedger(study, b, await readFile(path(b), 'utf8'));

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
  await readBlock(study, block);
}

async function collect(study, open) {
  await mkdir(local, { recursive: true });
  let first = 0;
  for (const [i, block] of study.blocks.entries()) {
    try {
      await readBlock(study, block);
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
  const study = await protocol();
  if (action === 'audit') {
    await audit(study.items);
    console.log(study.planSha256, study.items.length, 'tasks,', study.blocks.length, 'blocks.');
    return;
  }
  assert.ok(['mock', 'collect'].includes(action));
  assert.equal(process.version, study.plan.node);
  await withProjects(async open => {
    for (const agent of ['codex', 'claude']) {
      version(study.plan, agent);
      await checkStable(open, agent, study.plan.toolHashes[agent]);
    }
    if (action === 'collect') await collect(study, open);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2]).catch(error => {
    console.error('Stopped. Preserve all local records.', error.code ?? error.name,
      error.stack?.split('\n').filter(t => t.includes('eval/agent/')).slice(0, 4));
    process.exitCode = 1;
  });
}
