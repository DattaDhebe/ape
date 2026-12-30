import assert from 'node:assert/strict';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { readLedger } from '../checked/run.mjs';
import { version } from '../warm-path/transport.mjs';
import { withProjects } from '../observed-failure/client.mjs';
import { protocol as previous } from '../observed-failure/run.mjs';
import { cold } from '../observed-failure/boot.mjs';
import { gradeCode } from '../code-grade.mjs';
import { render } from '../suite-feedback/render.mjs';
import { execute } from './transport.mjs';
import { register } from './context.mjs';
import { probe } from './probe.mjs';

export const source = name => readText(new URL(name,import.meta.url));

export async function protocol() {
  const parent = await previous();
  const raw = await source('plan.json');
  const spec = JSON.parse(raw);
  assert.equal(spec.parent,parent.planSha256);
  for (const [file,hash] of Object.entries(spec.sources)) assert.equal(sha256(await source(file)),hash,file);
  const languages = ['en','fr','es'];
  const items = (await Promise.all(languages.map(async l => JSON.parse(await source(l+'.json')))))
    .flat().sort((a,b) => a.id.localeCompare(b.id));
  assert.equal(items.length,12);
  assert.equal(new Set([...items,...parent.items].map(t => t.request)).size,24);
  const registered = new Map();
  for (const [i,item] of items.entries()) {
    assert.equal(item.id,'pair-'+String(i+1).padStart(2,'0'));
    assert.equal(item.language,languages[i%3]);
    assert.ok(item.workload === 'code' && item.request.includes(item.file));
    const {publicTests,extraTests,tests} = item;
    assert.deepEqual([publicTests.length,extraTests.length,tests.length],[2,3,8]);
    const all = [...publicTests,...extraTests,...tests];
    assert.ok(all.every(t => t.preserveInput === true));
    assert.equal(new Set(all.map(t => JSON.stringify(t.input))).size,13);
    const pair = register(item,!spec.noSharing.includes(item.id));
    if (pair) registered.set(item.id,pair);
  }
  for (const language of languages) assert.ok(items.filter(t =>
    t.language === language && registered.has(t.id)).length >= 2,'Insufficient coverage for '+language);
  // Preserve the exact original settings, tools and reversed second round.
  const blocks = parent.blocks.map(b => ({ ...b, arm:b.arm === 'baseline' ? 'baseline' : 'pair',
    schedule:b.schedule.map(t => ({id:t.id.replace('observed-','pair-')})) }));
  return {plan:parent.plan,planSha256:sha256(raw),blocks,items,registered};
}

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

const path = b => join(local, ['public-pair',b.agent,b.arm,b.repeat].join('-')+'.jsonl');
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
  assert.ok(['audit','mock','collect'].includes(action));
  const study = await protocol();
  console.log(study.planSha256,study.items.length,'fresh projects,',study.registered.size,'enabled,',study.blocks.length,'blocks');
  assert.equal(process.version,study.plan.node);
  if (action === 'audit') {
    await audit(study.items);
    console.log('Verified initial failures and reference fixes.');
    return;
  }
  const agents = ['codex','claude'];
  for (const agent of agents) version(study.plan,agent);
  await probe(agents,study.plan);
  if (action === 'collect') await withProjects(open => collect(study,open));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2]).catch(error => {
    console.error('Stopped. Preserve the local records.',error.code ?? error.name,
      error.stack?.split('\n').filter(t => t.includes('eval/agent/')).slice(0,4));
    process.exitCode = 1;
  });
}
