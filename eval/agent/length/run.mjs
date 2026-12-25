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
import { withFixture } from '../native/fixture.mjs';
import { checkStable } from './probe.mjs';
import { execute } from './transport.mjs';
import { draftRange, correction } from '../../../profiles/word-range.mjs';
import { selectRange as second } from '../../../profiles/draft-range.mjs';
import { selectRange } from '../../../profiles/word-budget.mjs';

export { local };
export const source = file => readText(new URL(file, import.meta.url));
const cases = async file => JSON.parse(await source(file + '.json'));
export async function screens() {
  const stages = [];
  for (const [select, audit, panel] of [[draftRange, 'audit', 'tasks'], [second, 'holdout', 'replication'],
    [selectRange, 'screen', 'final']]) {
    const examples = await cases(audit), writing = await cases(panel);
    const positives = examples.filter(t => t.expected);
    const misses = positives.filter(t => !same(select(t.request), t.expected)).map(t => t.id);
    const extra = examples.filter(t => !t.expected && select(t.request)).map(t => t.id);
    const chosen = writing.filter(t => same(select(t.request), [t.lo, t.hi])).map(t => t.id);
    stages.push({ eligible: positives.length, selected: positives.length - misses.length,
      controls: examples.length - positives.length, falsePositives: extra.length,
      writing: writing.length, active: chosen.length, misses, extra, chosen });
  }
  return stages;
}

export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [file, hash] of Object.entries(plan.sources)) {
    if (sha256(await source(file)) !== hash) throw new Error('Changed study file ' + file);
  }
  const items = [...await cases('final'), ...await cases('controls')].map(t => ({ workload: 'writing', ...t }));
  if (plan.repeats !== 2 || plan.uses !== 200 || items.length !== 18 ||
      new Set(items.map(t => t.request)).size !== 18 || !same(await screens(), plan.screens)) throw Error('Unexpected inventory.');
  const order = [12, 0, 6, 14, 1, 7, 16, 2, 8, 13, 3, 9, 15, 4, 10, 17, 5, 11];
  const blocks = [];
  for (const repeat of [1, 2]) {
    const schedule = (repeat === 1 ? order : [...order].reverse()).map(i => {
      const { id, request } = items[i];
      return { id, request };
    });
    for (const [i, agent] of (repeat === 1 ? ['codex', 'claude'] : ['claude', 'codex']).entries()) {
      for (const arm of (i ? ['optimized', 'baseline'] : ['baseline', 'optimized'])) {
        blocks.push({ agent, arm, repeat, schedule });
      }
    }
  }
  return { plan, planSha256: sha256(raw), items, blocks };
}

async function validateFixtures({ items }) {
  for (const t of items) {
    const selection = selectRange(t.request);
    if (selection && (t.workload !== 'writing' || !same(selection, [t.lo, t.hi]))) throw Error('Invalid selection.');
    if (t.workload === 'code' && (!await gradeCode(t.reference, t.tests) ||
        await gradeCode(t.request.slice(t.request.indexOf('function solve(')), t.tests))) throw Error('Invalid repair.');
  }
}

const path = b => join(local, ['length', b.agent, b.arm, b.repeat].join('-') + '.jsonl');
const line = row => JSON.stringify(row) + '\n';
export async function readBlock(study, block) {
  const { planSha256 } = study;
  const { agent, arm, repeat } = block;
  const raw = await readFile(path(block), 'utf8');
  if (!raw.endsWith('\n')) throw Error('Partial ledger.');
  const entries = raw.trimEnd().split('\n').map(JSON.parse);
  if (!same(entries.shift(), { planSha256, agent, arm, repeat })) throw Error('Unexpected header.');
  const rows = block.schedule.map(({ id, request }) => {
    if (!same(entries.shift(), { start: id })) throw Error('Missing task.');
    const calls = [];
    while (entries[0]?.charge) calls.push(entries.shift().charge);
    const row = entries.shift();
    const retry = arm === 'optimized' && !!correction(selectRange(request), row?.answers?.[0]);
    const n = calls.length + Number(row?.status === 'unmetered');
    if (row?.id !== id || !['complete', 'exit', 'limit', 'unmetered'].includes(row.status) ||
        !Array.isArray(row.answers) || row.answers.length !== calls.length || row.answers.some(a => typeof a !== 'string') ||
        n < 1 || n > 1 + Number(retry) || (row.status === 'complete' && n !== 1 + Number(retry))) throw Error('Invalid trial.');
    return { ...row, calls, agent, arm, repeat };
  });
  if (!same(entries, [{ complete: planSha256 }])) throw Error('Incomplete block.');
  return rows;
}

export const readLedger = async study => (await Promise.all(study.blocks.map(b => readBlock(study, b)))).flat();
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
            if (!hash || compare && inputs.get(id) !== hash) throw new Error('Unmatched first input for ' + id);
            if (!compare) inputs.set(id, hash);
          },
        });
        await append(row);
        console.log(agent, arm, repeat, id, row.status, 'calls', calls.length);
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
    console.log('Matched', inputs.size, 'opening model inputs.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  const action = process.argv[2];
  await validateFixtures(study);
  if (action === 'audit') {
    console.log(study.planSha256, study.items.length, 'tasks', study.blocks.length, 'blocks',
      study.items.length * study.blocks.length, 'sessions, two broken and two fixed functions verified.');
  } else if (action === 'mock' || action === 'collect') {
    if (process.version !== study.plan.node) throw new Error('Unexpected Node version.');
    await withFixture(async open => {
      for (const agent of ['codex', 'claude']) {
        version(study.plan, agent);
        await checkStable(open, agent, study.plan.toolHashes[agent]);
      }
      if (action === 'collect') await collect(study, open);
    });
  } else throw new Error('Use audit, mock or collect.');
}
