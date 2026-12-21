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
import { gradeCode } from '../code-grade.mjs';
import { parseLedger as previousLedger, protocol as previous } from '../map/run.mjs';
import { withProjects, approval } from './fixture.mjs';
import { checkStable, example } from './probe.mjs';
import { execute } from './transport.mjs';

export const source = file => readText(new URL(file, import.meta.url));
export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [file, hash] of Object.entries(plan.sources)) {
    if (sha256(await source(file)) !== hash) throw new Error('Changed study file ' + file);
  }
  const parent = await previous();
  for (const key of ['agents', 'toolHashes', 'rates', 'runtime', 'context', 'limit', 'uses', 'workloads', 'output', 'temperature']) {
    if (!same(parent.plan[key], plan[key])) throw new Error('Unexpected change in ' + key);
  }
  const items = (await Promise.all(['code.json', 'exact.json', 'writing.json']
    .map(async file => JSON.parse(await source(file))))).flat();
  const groups = plan.workloads.map(w => items.filter(t => t.workload === w));
  const used = new Set([example.request, ...parent.items.map(t => t.request)]);
  if (plan.repeats !== 2 || items.length !== 18 || new Set(items.map(t => t.request)).size !== 18 ||
      groups.some((g, i) => g.length !== (i ? 4 : 6) || g.some((t, j) =>
        t.id !== 'precheck-' + plan.workloads[i] + '-0' + (j + 1) || used.has(t.request) ||
        (i === 0 ? !approval(t) || t.publicTests.length !== 2 || t.tests.length !== 8 || !!t.inline :
          !!approval(t) || t.inline !== (j < 2) || (t.inline ? t.source !== undefined : !Object.hasOwn(t.files, t.source)))))) {
    throw new Error('Invalid task inventory.');
  }

  // Interleave the workloads, then reverse the entire schedule and the arm
  // order. Each client runs both setups at the same temporary path per pair.
  const tasks = [];
  for (let j = 0; j < 4; j++) {
    for (const g of groups) tasks.push(g[j]);
    if (j === 0 || j === 2) tasks.push(groups[0][j ? 5 : 4]);
  }
  const blocks = [];
  for (const repeat of [1, 2]) {
    const schedule = (repeat === 1 ? tasks : tasks.toReversed()).map(({ id, request }) => ({ id, request }));
    for (const agent of repeat === 1 ? ['codex', 'claude'] : ['claude', 'codex']) {
      const controlFirst = (agent === 'codex') === (repeat === 1);
      for (const arm of controlFirst ? ['baseline', 'optimized'] : ['optimized', 'baseline']) {
        blocks.push({ agent, arm, repeat, schedule });
      }
    }
  }
  return { plan, planSha256: sha256(raw), items, blocks };
}

async function validateFixtures({ items }) {
  for (const item of items.filter(t => t.workload === 'code')) {
    const original = item.files[item.file];
    if (await gradeCode(original, [item.publicTests[0]]) ||
        !await gradeCode(original, [item.publicTests[1]]) ||
        !await gradeCode(item.reference, [...item.publicTests, ...item.tests])) {
      throw new Error('Original failure or reference not verified for ' + item.id);
    }
  }
}

const path = b => join(local, ['precheck', b.agent, b.arm, b.repeat].join('-') + '.jsonl');
const line = row => JSON.stringify(row) + '\n';
export function parseLedger(study, block, raw) {
  const observed = [];
  const plain = raw.split('\n').map(s => {
    if (!s) return s;
    const { shownAt, ...entry } = JSON.parse(s);
    if (entry.status) {
      if (shownAt !== null && (!Number.isSafeInteger(shownAt) || shownAt < 2 ||
          block.arm !== 'optimized' || !study.items.find(t => t.id === entry.id)?.file)) {
        throw new Error('Unexpected hook observation.');
      }
      observed.push(shownAt);
    } else if (shownAt !== undefined) throw new Error('Unexpected hook field.');
    return JSON.stringify(entry);
  }).join('\n');
  const result = previousLedger(study, block, plain);
  for (const [i, trial] of result.trials.entries()) {
    trial.shownAt = observed[i];
    if (trial.shownAt > trial.calls.length) throw new Error('Unmetered hook observation.');
  }
  return result;
}

export const readBlock = async (study, b) => parseLedger(study, b, await readFile(path(b), 'utf8'));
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

async function collectBlock(study, block, open, inputs, compare) {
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
          open, endpoint, agent, arm, item, plan, onCharge: charge => append({ charge }),
          firstInput(hash) {
            if (compare && inputs.get(id) !== hash) throw new Error('Unmatched first input for ' + id);
            if (!compare) inputs.set(id, hash);
          },
        });
        await append(row);
        console.log(agent, arm, repeat, id, row.status, 'calls', calls.length, 'example at', row.shownAt ?? '-');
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
  if (first % 2) throw new Error('Resume requires a complete pair.');
  for (let i = first; i < study.blocks.length; i += 2) {
    const inputs = new Map();
    await collectBlock(study, study.blocks[i], open, inputs, false);
    await collectBlock(study, study.blocks[i + 1], open, inputs, true);
    console.log('Matched', inputs.size, 'initial inputs across setups.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  const action = process.argv[2];
  await validateFixtures(study);
  if (action === 'audit') {
    console.log(study.planSha256, study.items.length, 'tasks', study.blocks.length, 'blocks',
      study.items.length * study.blocks.length, 'sessions, six initial failures and six reference fixes verified.');
  } else if (action === 'mock' || action === 'collect') {
    await withProjects(async open => {
      for (const agent of ['codex', 'claude']) {
        version(study.plan, agent);
        await checkStable(open, agent, study.plan.toolHashes[agent]);
      }
      if (action === 'collect') await collect(study, open);
    });
  } else throw new Error('Use audit, mock or collect.');
}
