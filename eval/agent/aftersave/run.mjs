import { appendFileSync } from 'node:fs';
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
import { confirmation } from '../../../profiles/finish-save.mjs';
import { readLedger } from '../checked/run.mjs';
import { withProjects } from './client.mjs';
import { checkStable, example } from './probe.mjs';
import { execute } from './transport.mjs';

export const source = file => readText(new URL(file, import.meta.url));
export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [file, hash] of Object.entries(plan.sources)) {
    if (sha256(await source(file)) !== hash) throw new Error('Changed study file ' + file);
  }
  const repairs = [...JSON.parse(await source('repairs-a.json')), ...JSON.parse(await source('repairs-b.json'))];
  const tasks = JSON.parse(await source('controls.json'));
  const items = [...repairs, ...tasks];
  if (plan.repeats !== 2 || plan.uses !== 200 || items.length !== 14 ||
      new Set([...items.map(t => t.request), example.request]).size !== 15) throw new Error('Unexpected inventory.');
  for (const workload of plan.workloads) {
    const subset = items.filter(t => t.workload === workload);
    const code = workload === 'code';
    if (subset.length !== (code ? 8 : 2) || subset.some((t, i) => t.id !== 'aftersave-' + workload + '-0' + (i + 1) ||
        !['en', 'es', 'fr'].includes(t.language) || Object.keys(t.files).length !== 4 || (code ?
          t.countsOnly !== ![3, 7].includes(i) || !Object.hasOwn(t.files, t.file) || t.publicTests.length !== 2 || t.regressions.length !== 4 || t.tests.length !== 8 ||
          ![...t.publicTests, ...t.regressions, ...t.tests].every(c => c.preserveInput === true) ||
          t.request.includes(t.file) !== [0, 2, 5, 7].includes(i) || !/tests?\b|pruebas/i.test(t.request) :
          t.countsOnly !== undefined || t.inline !== (i === 0) || t.report !== 'green' || t.file !== undefined ||
          (t.inline ? t.source !== undefined : !Object.hasOwn(t.files, t.source))))) {
      throw new Error('Invalid ' + workload + ' tasks.');
    }
  }
  // Balance both small and large suites on named and unnamed repairs.
  repairs.forEach((t, i) => { t.report = [0, 5, 7].includes(i) ? 'focus' : 'green'; });
  const order = [0, 8, 4, 10, 1, 12, 5, 9, 2, 11, 6, 13, 3, 7];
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
  for (const item of items.filter(t => t.workload === 'code')) {
    const original = item.files[item.file];
    if (Buffer.byteLength(original) > 1024 || !original.trim() || await gradeCode(original, item.tests) ||
        await gradeCode(original, item.regressions) ||
        item.publicTests[0].input === undefined || item.publicTests[1].input === undefined ||
        await gradeCode(original, [item.publicTests[0]]) ||
        !await gradeCode(original, [item.publicTests[1]]) ||
        !await gradeCode(item.reference, [...item.publicTests, ...item.regressions, ...item.tests])) {
      throw new Error('Original failure or reference not verified for ' + item.id);
    }
  }
}

const path = b => join(local, ['aftersave', b.agent, b.arm, b.repeat].join('-') + '.jsonl');
const line = row => JSON.stringify(row) + '\n';
// Metering, order and completion are checked by the original ledger parser.
// The private terminal transcript must agree with the direct tool receipts.
export async function readBlock(study, b, inputs, compare) {
  const receipts = new Map();
  const raw = await readFile(path(b), 'utf8');
  let active = null;
  const openings = new Set();
  const cleaned = raw.split('\n').flatMap(line => {
    if (!line) return line;
    const row = JSON.parse(line);
    if (row.start) active = row.start;
    if (Object.hasOwn(row, 'opening')) {
      if (!active || Object.keys(row).length !== 1 || openings.has(active)) throw Error('Invalid opening.');
      openings.add(active);
      opening(inputs, compare, active, row.opening);
      return [];
    }
    if (!Object.hasOwn(row, 'host')) return line;
    const { id, host, proof, reply, delivered, consulted, finish, ...rest } = row;
    if (id !== active || !openings.has(id) || receipts.has(id) || !Array.isArray(host) || typeof finish !== 'boolean') throw Error('Invalid host trace.');
    if (row.status !== 'unmetered') {
      const item = study.items.find(t => t.id === id);
      if (typeof consulted !== 'boolean' || typeof reply !== 'string' || delivered !== reply ||
          (proof !== null && (!item?.countsOnly || b.arm !== 'optimized' || !proof?.text ||
            proof.text !== confirmation(item.language, proof.suite, proof.regression))) ||
          (finish ? !proof || reply !== proof.text || row.status !== 'complete' :
            proof !== null && row.status === 'complete')) throw Error('Unverified final delivery.');
    } else if (finish || [proof, reply, delivered, consulted].some(v => v !== undefined)) throw Error('Unmetered delivery.');
    receipts.set(id, { host, proof, reply, consulted, finish });
    active = null;
    return JSON.stringify({ id, ...rest });
  }).join('\n');
  const block = readLedger(study, b, cleaned);
  for (const t of block.trials) {
    if (!receipts.has(t.id)) throw Error('Missing trace.');
    Object.assign(t, receipts.get(t.id));
  }
  return block;
}
function opening(inputs, compare, id, hash) {
  if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash) || (compare && inputs?.get(id) !== hash)) {
    throw Error('Unmatched opening for ' + id);
  }
  if (!compare) inputs?.set(id, hash);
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
  try {
    await readBlock(study, block, inputs, compare);
    return;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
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
            opening(inputs, compare, id, hash);
            appendFileSync(file, line({ opening: hash }));
          },
        });
        await append(row);
        console.log(agent, arm, repeat, id, row.status, 'metered', calls.length, 'host tests', row.host.length, 'local finish', row.finish);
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
  for (let i = 0; i < study.blocks.length; i += 2) {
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
      study.items.length * study.blocks.length, 'sessions, eight initial failures and eight reference fixes verified.');
  } else if (action === 'mock' || action === 'collect') {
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
