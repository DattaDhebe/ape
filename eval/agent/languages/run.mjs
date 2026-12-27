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
import { withHarness } from './harness.mjs';

export const source = file => readText(new URL(file, import.meta.url));
export const languages = ['es', 'hi', 'ja'];

export async function protocol(locale) {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  if (!languages.includes(locale) || !same(plan.languages, languages) || plan.uses !== 200 ||
      plan.repeats !== 2 || !same(plan.workloads, ['code', 'extraction', 'classification', 'writing'])) {
    throw Error('Unexpected language or design.');
  }
  for (const [file, hash] of Object.entries(plan.sources)) {
    if (sha256(await source(file)) !== hash) throw Error('Changed study file ' + file);
  }
  const guides = JSON.parse(await source('../../../profiles/languages.json'));
  if (!same(Object.keys(guides), languages) || new Set(Object.values(guides)).size !== 3 ||
      languages.some(k => !guides[k].trim() || /[\r\n]/.test(guides[k]))) throw Error('Invalid translations.');

  const rawItems = [...JSON.parse(await source('repairs.json')), ...JSON.parse(await source('tasks.json'))];
  const items = rawItems.map(({ requests, ...t }, index) => {
    const code = t.workload === 'code', inline = index % 2 === 0;
    const request = requests[locale];
    // Reuse the existing grader's odd/even repair protocol in each language.
    const id = 'suite-' + t.workload + (inline ? '-01' : '-02');
    const target = targetFor(t);
    if (t.workload !== plan.workloads[Math.floor(index / 2)] ||
        !same(Object.keys(requests).sort(), [...languages].sort()) ||
        Object.keys(t.files).length !== 4 || Object.values(t.files).some(v => typeof v !== 'string') ||
        (code ? !target || target !== t.file || request.includes(target) !== inline ||
          t.publicTests.length !== 2 || t.tests.length !== 8 ||
          ![...t.publicTests, ...t.tests].every(c => c.preserveInput === true) :
          t.inline !== inline || !!target === inline || t.file !== undefined ||
          (!inline && !request.includes(target)) || (t.workload === 'writing' ?
            t.rubric.length !== 4 : !t.expected))) throw Error('Unexpected case ' + id);
    return { ...t, id, request, ...(code ? { report: inline ? 'focus' : 'green' } : {}) };
  });
  const prompts = rawItems.flatMap(t => Object.values(t.requests));
  if (items.length !== 8 || new Set(prompts).size !== 24 ||
      prompts.some(p => typeof p !== 'string' || !p.trim() || p.includes('\uFFFD'))) throw Error('Invalid cases.');
  const order = [0, 3, 4, 7, 1, 2, 5, 6];
  const blocks = [];
  for (const repeat of [1, 2]) {
    const schedule = (repeat === 1 ? order : order.toReversed()).map(i => {
      const { id, request } = items[i];
      return { id, request };
    });
    for (const [i, agent] of (repeat === 1 ? ['codex', 'claude'] : ['claude', 'codex']).entries()) {
      const order = ['baseline', 'counts', 'optimized'];
      for (const arm of i ? order.toReversed() : order) blocks.push({ agent, arm, repeat, schedule });
    }
  }
  return { plan, locale, planSha256: sha256(raw + '\n' + locale), items, blocks };
}

async function validateFixtures({ items }) {
  for (const item of items) {
    if (!item.file) continue;
    const original = item.files[item.file];
    if (await gradeCode(original, [item.publicTests[0]]) ||
        !await gradeCode(original, [item.publicTests[1]]) ||
        !await gradeCode(item.reference, [...item.publicTests, ...item.tests])) {
      throw new Error('Original failure or reference not verified for ' + item.id);
    }
  }
}

const path = (study, b) => join(local, ['languages', study.locale, b.agent, b.arm, b.repeat].join('-') + '.jsonl');
const line = row => JSON.stringify(row) + '\n';
export const readBlock = async (study, b) => readLedger(study, b, await readFile(path(study, b), 'utf8'));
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

async function collectBlock(study, block, { open, execute }, inputs) {
  const { plan, planSha256 } = study;
  const { agent, arm, repeat, schedule } = block;
  version(plan, agent);
  const file = path(study, block);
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
          firstInput(hash, installed) {
            const previous = inputs.get(id) ?? { hash, arms: new Set() };
            if (previous.hash !== hash || !hash || previous.arms.has(arm) ||
                (arm === 'baseline' ? installed !== null : !installed ||
                  previous.installed === installed)) {
              throw new Error('Unmatched first input for ' + id);
            }
            if (installed) previous.installed = installed;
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

async function collect(study, harness) {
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
    for (const block of study.blocks.slice(i, i + 3)) await collectBlock(study, block, harness, inputs);
    if (inputs.size !== study.items.length || [...inputs.values()].some(t => t.arms.size !== 3)) {
      throw new Error('Missing first inputs.');
    }
    console.log('Matched', inputs.size, 'sets of opening inputs including both installed guides.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , action, locale, ...extra] = process.argv;
  if (extra.length || !['audit', 'mock', 'collect'].includes(action)) throw Error('Use audit, mock or collect [es|hi|ja].');
  for (const key of locale ? [locale] : languages) {
    const study = await protocol(key);
    await validateFixtures(study);
    console.log(key, study.planSha256, '8 tasks, 96 sessions planned. Both reference fixes verified.');
    if (action === 'audit') continue;
    if (process.version !== study.plan.node) throw Error('Unexpected Node version.');
    await withHarness(study, async harness => {
      for (const agent of ['codex', 'claude']) {
        version(study.plan, agent);
        await harness.checkStable(harness.open, agent, study.plan.toolHashes[agent]);
      }
      if (action === 'collect') await collect(study, harness);
    });
  }
}
