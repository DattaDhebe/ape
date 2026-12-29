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
import { readLedger } from '../checked/run.mjs';
import { withProjects } from './client.mjs';
import { check, examples, preflight } from './probe.mjs';
import { execute } from './transport.mjs';
import { attempt } from '../tool-guide/supplement.mjs';
import { singleLabel } from '../../../profiles/label-hook.mjs';
import { literalCheck } from '../../../profiles/accept-literal.mjs';

export const source = file => readText(new URL(file, import.meta.url));
export const languages = ['en', 'es', 'fr'];
export const arms = ['baseline', 'optimized'];

export function outcome({ labels, expected }, { status, answer }) {
  if (status !== 'complete') return 'incomplete';
  const text = answer.trim();
  if (text === expected) return 'correct';
  if (labels.includes(text)) return 'wrong';
  const value = literalCheck('--label', labels.join('/'))(answer);
  if (value.accepted) return value.text === expected ? 'wrappedCorrect' : 'wrappedWrong';
  return 'other';
}

export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [file, hash] of Object.entries(plan.sources)) {
    if (sha256(await source(file)) !== hash) throw Error('Changed study file ' + file);
  }
  const tasks = JSON.parse(await source('choices.json'));
  const controls = JSON.parse(await source('controls.json'));
  const items = tasks.flatMap((task, i) => languages.map(language => {
    const request = task.request[language], expected = task.expected[language], labels = task.labels[language];
    if (task.id !== 'choice-0' + (i + 1) || labels.length !== 3 ||
        !literalCheck('--label', labels.join('/')) || !labels.includes(expected) ||
        !labels.every(label => request.includes(label))) throw Error('Invalid choices ' + task.id);
    return { id: task.id + '-' + language, language, request, expected, labels };
  }));
  if (items.length !== 24 || controls.length !== 36 ||
      new Set(controls.map(c => c.id)).size !== 36 ||
      languages.some(l => controls.filter(c => c.language === l).length !== 12) ||
      new Set([...items, ...controls].map(t => t.request).concat(examples)).size !== 62 ||
      [...items, ...controls].some(t => typeof t.request !== 'string' || !t.request.trim() || t.request.includes('\uFFFD'))) {
    throw Error('Unexpected inventory.');
  }
  const blocks = [];
  for (const repeat of [1, 2]) {
    const agents = Object.keys(plan.agents);
    const order = repeat === 1 ? agents : agents.reverse();
    const schedule = (repeat === 1 ? items : items.toReversed()).map(({ id, request }) => ({ id, request }));
    for (const agent of order) for (const arm of (agent === order[0] ? arms : arms.toReversed())) {
      blocks.push({ agent, arm, repeat, schedule });
    }
  }
  return { plan, planSha256: sha256(raw), items, controls, blocks };
}

export function audit({ items, controls }) {
  const counts = list => languages.map(l => list.filter(t => t.language === l && singleLabel(t.request)).length);
  return { selected: counts(items), falsePositives: counts(controls) };
}

const path = b => join(local, ['label-hook', b.agent, b.arm, b.repeat].join('-') + '.jsonl');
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
          firstInput(hash, active) {
            const expected = arm === 'optimized' && singleLabel(item.request);
            if (!hash || active !== expected) throw Error('Unverified selection.');
            if (!inputs.has(id)) inputs.set(id, { hash, arm });
            else {
              const other = inputs.get(id);
              if (other.hash !== hash || other.arm === arm) throw Error('Unmatched opening for ' + id);
              inputs.delete(id);
            }
          },
        }, execute);
        await append(row);
        if (cursor % 8 === 0) console.log(agent, arm, repeat, cursor, 'complete');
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
      if (i !== first++) throw Error('Gap in collection.');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  if (first % 2) throw Error('Resume requires two complete blocks.');
  for (let i = first; i < study.blocks.length; i += 2) {
    const inputs = new Map();
    for (const block of study.blocks.slice(i, i + 2)) await collectBlock(study, block, open, inputs);
    if (inputs.size) throw Error('Missing first inputs.');
    console.log('Matched all 24 opening inputs.');
  }
}

// All controls use both fresh real clients against a scripted local
// rejection before inference. Keep only the number of verified pairs.
export async function screen(study, open) {
  const counts = {};
  for (const agent of Object.keys(study.plan.agents)) {
    counts[agent] = 0;
    for (const { request } of study.controls) {
      await check(open, study.plan, agent, request, singleLabel(request));
      counts[agent]++;
    }
    console.log(agent, counts[agent], 'control openings matched.');
  }
  return counts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  const action = process.argv[2];
  console.log(study.planSha256, audit(study));
  if (action === 'collect' || action === 'mock') {
    if (process.version !== study.plan.node) throw Error('Unexpected Node version.');
    for (const agent of Object.keys(study.plan.agents)) version(study.plan, agent);
    await withProjects(async open => {
      await preflight(open, study.plan);
      if (action === 'mock') {
        const controls = await screen(study, open);
        await mkdir(local, { recursive: true });
        await writeFile(join(local, 'label-hook-controls.local.json'), line({
          planSha256: study.planSha256, controls }), { flag: 'wx', mode: 0o600 });
      } else await collect(study, open);
    });
  } else if (action !== 'audit') throw Error('Use audit, mock or collect.');
}
