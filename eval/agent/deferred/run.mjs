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
import { readLedger } from '../checked/run.mjs';
import { probe } from './probe.mjs';
import { withProjects } from './client.mjs';
import { execute } from './transport.mjs';

export const source = file => readText(new URL(file, import.meta.url));
export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [file, hash] of Object.entries(plan.sources)) {
    if (sha256(await source(file)) !== hash) throw new Error('Changed study file ' + file);
  }
  const items = [];
  const examples = rows => rows.map(([input, expected]) => ({ input, expected, preserveInput: true }));
  for (const group of ['ordinary', 'dependent']) {
    const tasks = JSON.parse(await source(group + '.json'));
    if (!same(tasks.map(t => t.id), plan.workloads)) throw new Error('Changed task mix.');
    for (const [i, t] of tasks.entries()) {
      if (t.section !== (group === 'ordinary' ? null : i + 1)) throw new Error('Unexpected section.');
      const item = { ...t, id: group + '-' + t.id, group, workload: t.id,
        files: { 'README.md': 'Lantern arts festival reservations and archives.\n' } };
      if (t.section) item.source = 'ape-ref-' + t.section + '.md';
      if (t.id === 'code') {
        item.file = 'solution.js';
        item.files[item.file] = t.starter;
        item.publicTests = examples(t.publicTests);
        item.tests = examples(t.hiddenTests);
      }
      items.push(item);
    }
  }
  if (plan.repeats !== 2 || plan.uses !== 200 || new Set(items.map(t => t.request)).size !== 8) {
    throw new Error('Unexpected inventory.');
  }
  const blocks = [];
  for (const repeat of [1, 2]) {
    const order = [1, 6, 3, 4, 5, 2, 7, 0];
    const schedule = (repeat === 1 ? order : order.reverse()).map(i => ({ id: items[i].id }));
    for (const [i, agent] of (repeat === 1 ? ['codex', 'claude'] : ['claude', 'codex']).entries()) {
      for (const arm of (i ? ['optimized', 'baseline'] : ['baseline', 'optimized'])) {
        blocks.push({ agent, arm, repeat, schedule });
      }
    }
  }
  return { plan, planSha256: sha256(raw), items, blocks };
}

async function validateFixtures({ items }) {
  for (const item of items.filter(t => t.workload === 'code')) {
    if (item.publicTests.length !== 2 || item.tests.length !== 8 ||
        await gradeCode(item.starter, item.publicTests) || await gradeCode(item.starter, item.tests) ||
        !await gradeCode(item.reference, [...item.publicTests, ...item.tests])) {
      throw new Error('Original failure or reference not verified for ' + item.id);
    }
  }
}

const path = b => join(local, ['deferred', b.agent, b.arm, b.repeat].join('-') + '.jsonl');
const line = row => JSON.stringify(row) + '\n';
// Keep the source receipt separate from tool execution. Reuse the original
// ledger checks for exact ordering, charges, completion and interruption.
export async function readBlock(study, b) {
  const receipts = new Map();
  const raw = await readFile(path(b), 'utf8');
  const block = readLedger(study, b, raw.split('\n').map(line => {
    if (!line) return line;
    const row = JSON.parse(line);
    if (!Object.hasOwn(row, 'consulted')) return line;
    if (typeof row.consulted !== 'boolean' || !Array.isArray(row.tools) || receipts.has(row.id)) {
      throw new Error('Invalid source receipt.');
    }
    receipts.set(row.id, row.consulted);
    delete row.consulted;
    return JSON.stringify(row);
  }).join('\n'));
  for (const t of block.trials) {
    if (t.status !== 'unmetered') {
      if (!receipts.has(t.id)) throw new Error('Missing source receipt.');
      t.consulted = receipts.get(t.id);
    }
  }
  return block;
}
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
        console.log(agent, arm, repeat, id, row.status, 'calls', calls.length, 'lookup', row.consulted ?? '-');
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
    console.log('Matched two sets of', inputs.size, 'opening inputs with stock roles and matched tools.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  const action = process.argv[2];
  await validateFixtures(study);
  if (action === 'audit') {
    console.log(study.planSha256, study.items.length, 'tasks', study.blocks.length, 'blocks',
      study.items.length * study.blocks.length, 'sessions, two initial failures and two reference fixes verified.');
  } else if (action === 'mock' || action === 'collect') {
    if (process.version !== study.plan.node) throw new Error('Unexpected Node version.');
    await withProjects(async open => {
      for (const agent of ['codex', 'claude']) {
        version(study.plan, agent);
        await probe(open, agent, study.plan);
      }
      if (action === 'collect') await collect(study, open);
    });
  } else throw new Error('Use audit, mock or collect.');
}
