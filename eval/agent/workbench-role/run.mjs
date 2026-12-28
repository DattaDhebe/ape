import { execFileSync } from 'node:child_process';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { readText, sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { executable } from '../runtime.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { targetFor } from '../listing/policy.mjs';
import { gradeCode } from '../code-grade.mjs';
import { readLedger } from '../checked/run.mjs';
import { withProjects } from './client.mjs';
import { checkStable, example } from './probe.mjs';
import { execute } from './transport.mjs';
import { attempt } from '../tool-guide/supplement.mjs';

export const source = file => readText(new URL(file, import.meta.url));
export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [file, hash] of Object.entries(plan.sources)) {
    if (sha256(await source(file)) !== hash) throw new Error('Changed study file ' + file);
  }
  const repairs = JSON.parse(await source('repairs.json'));
  const tasks = [...JSON.parse(await source('exact.json')), ...JSON.parse(await source('writing.json'))];
  const items = [...repairs, ...tasks];
  const languages = ['en', 'es', 'fr'];
  if (plan.repeats !== 2 || plan.uses !== 200 || items.length !== 24 ||
      new Set([...items, example].map(t => t.request)).size !== 25) throw new Error('Unexpected inventory.');
  for (const workload of plan.workloads) {
    const subset = items.filter(t => t.workload === workload);
    const code = workload === 'code';
    if (subset.length !== 6 ||
        languages.some(l => subset.filter(t => t.language === l).length !== 2) ||
        subset.some((t, i) => t.id !== 'suite-' + workload + '-0' + (i + 1) ||
        Object.keys(t.files).length !== 4 || (code ?
          !Object.hasOwn(t.files, t.file) || t.publicTests.length !== 2 || t.extraTests.length !== 3 || t.tests.length !== 8 ||
          ![...t.publicTests, ...t.extraTests, ...t.tests].every(c => c.preserveInput === true) || !t.request.includes(t.file) :
          t.inline !== (i < 3) || t.file !== undefined || !!targetFor(t) === t.inline ||
          (i >= 3 && !t.request.includes(targetFor(t))) ||
          (workload === 'writing' ? t.rubric?.length !== 4 : !t.expected)))) {
      throw new Error('Invalid ' + workload + ' tasks.');
    }
  }
  // The workspace grader checks publicTests + tests. Include all five
  // public cases in independent scoring, but never send the other eight
  // to the project tool server.
  for (const item of repairs) {
    item.tests = [...item.extraTests, ...item.tests];
    if (new Set([...item.publicTests, ...item.tests].map(t => JSON.stringify(t.input))).size !== 13) {
      throw Error('Duplicate test input.');
    }
  }
  if (new Set(items.map(t => t.id)).size !== items.length ||
      items.some(t => Object.keys(t.files).some(path => !/^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[a-z0-9]+$/.test(path)))) throw Error('Invalid workspace.');
  const order = [0, 6, 15, 18, 1, 10, 13, 22, 2, 8, 17, 20, 3, 9, 12, 21, 4, 7, 16, 19, 5, 11, 14, 23];
  if (order.length !== items.length || new Set(order).size !== items.length) throw Error('Unbalanced schedule.');
  const blocks = [];
  for (const repeat of [1, 2]) {
    const schedule = (repeat === 1 ? order : [...order].reverse()).map(i => {
      const { id, request } = items[i];
      return { id, request };
    });
    for (const [i, agent] of (repeat === 1 ? ['codex', 'claude'] : ['claude', 'codex']).entries()) {
      for (const arm of (i ? ['optimized', 'counts', 'baseline'] : ['baseline', 'counts', 'optimized'])) {
        blocks.push({ agent, arm, repeat, schedule });
      }
    }
  }
  return { plan, planSha256: sha256(raw), items, blocks };
}

async function validateFixtures({ items }) {
  for (const item of items) {
    if (!item.file) continue;
    const original = item.files[item.file];
    let extraFailures = 0;
    for (const test of item.extraTests) if (!await gradeCode(original, [test])) extraFailures++;
    if (extraFailures !== 1 || await gradeCode(original, [item.publicTests[0]]) ||
        !await gradeCode(original, [item.publicTests[1]]) ||
        !await gradeCode(item.reference, [...item.publicTests, ...item.tests])) {
      throw new Error('Original failure or reference not verified for ' + item.id);
    }
  }
}

const path = b => join(local, ['workbench-role', b.agent, b.arm, b.repeat].join('-') + '.jsonl');
const line = row => JSON.stringify(row) + '\n';
export const readBlock = async (study, b) => readLedger(study, b, await readFile(path(b), 'utf8'));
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
        const { calls, ...row } = await attempt({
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
        }, execute);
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
  if (first % 3) throw new Error('Resume requires three complete blocks.');
  for (let i = first; i < study.blocks.length; i += 3) {
    const inputs = new Map();
    for (const block of study.blocks.slice(i, i + 3)) await collectBlock(study, block, open, inputs);
    if (inputs.size !== study.items.length || [...inputs.values()].some(t => t.arms.size !== 3)) {
      throw new Error('Missing first inputs.');
    }
    console.log('Matched', inputs.size, 'sets of opening inputs including identical native roles on the two installed arms.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  const action = process.argv[2];
  await validateFixtures(study);
  if (action === 'audit') {
    console.log(study.planSha256, study.items.length, 'tasks', study.blocks.length, 'blocks',
      study.items.length * study.blocks.length, 'sessions, six initial failures, six reference fixes and nine source documents verified.');
  } else if (action === 'mock' || action === 'collect') {
    // Live sessions require the frozen test and reporter installer.
    for (const [file, hash] of Object.entries(study.plan.setupSources)) {
      if (sha256(await source(file)) !== hash) throw new Error('Use the frozen installer for ' + file);
    }
    if (process.version !== study.plan.node) throw new Error('Unexpected Node version.');
    await withProjects(async open => {
      for (const agent of ['codex', 'claude']) {
        version(study.plan, agent);
        await checkStable(open, agent, study.plan.toolHashes[agent]);
      }
      if (action === 'collect') await collect(study, open);
    });
  } else throw new Error('Use audit, mock or collect.');
}
