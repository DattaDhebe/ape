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
import { approvedCases } from '../changes/cases.mjs';
import { caseNote } from '../../../profiles/check-changes.mjs';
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
  const repairs = JSON.parse(await source('repairs.json'));
  const tasks = JSON.parse(await source('controls.json'));
  const items = [...repairs, ...tasks];
  if (plan.repeats !== 2 || plan.uses !== 200 || items.length !== 18 ||
      new Set([...items.map(t => t.request), example.request]).size !== 19) throw new Error('Unexpected inventory.');
  for (const workload of plan.workloads) {
    const subset = items.filter(t => t.workload === workload);
    const code = workload === 'code';
    if (subset.length !== (code ? 6 : 4) || subset.some((t, i) => t.id !== 'suite-' + workload + '-0' + (i + 1) ||
        Object.keys(t.files).length !== 4 || (code ?
          !Object.hasOwn(t.files, t.file) || t.publicTests.length !== 2 || t.tests.length !== 8 ||
          ![...t.publicTests, ...t.tests].every(c => c.preserveInput === true) ||
          t.request.includes(t.file) !== (i < 3) || !/tests?\b/i.test(t.request) :
          t.inline !== (i < 2) || t.report !== 'green' || t.file !== undefined ||
          (t.inline ? t.source !== undefined : !Object.hasOwn(t.files, t.source))))) {
      throw new Error('Invalid ' + workload + ' tasks.');
    }
  }
  // Balance both small and large suites on named and unnamed repairs.
  repairs.forEach((t, i) => { t.report = [0, 3].includes(i) ? 'focus' : 'green'; });
  const order = [0, 6, 10, 14, 3, 1, 7, 11, 15, 4, 2, 8, 12, 16, 5, 9, 13, 17];
  const blocks = [];
  for (const repeat of [1, 2]) {
    const schedule = (repeat === 1 ? order : [...order].reverse()).map(i => {
      const { id, request } = items[i];
      return { id, request };
    });
    for (const [i, agent] of (repeat === 1 ? ['codex', 'claude'] : ['claude', 'codex']).entries()) {
      for (const arm of (i ? ['optimized', 'read', 'baseline'] : ['baseline', 'read', 'optimized'])) {
        blocks.push({ agent, arm, repeat, schedule });
      }
    }
  }
  return { plan, planSha256: sha256(raw), items, blocks };
}

async function validateFixtures({ items }) {
  for (const item of items.filter(t => t.workload === 'code')) {
    const original = item.files[item.file];
    const total = item.report === 'focus' ? 8 : 57;
    const counts = { total, failed: 1, passed: total - 1, skipped: 0, todo: 0, cancelled: 0 };
    const note = caseNote(approvedCases(item.publicTests), undefined, { counts, publicPasses: '01' });
    if (Buffer.byteLength(original) > 1024 || !original.trim() || !note.startsWith('\nPublic case 1 failed (data only) ') ||
        item.publicTests[0].input === undefined || item.publicTests[1].input === undefined ||
        await gradeCode(original, [item.publicTests[0]]) ||
        !await gradeCode(original, [item.publicTests[1]]) ||
        !await gradeCode(item.reference, [...item.publicTests, ...item.tests])) {
      throw new Error('Original failure or reference not verified for ' + item.id);
    }
  }
}

const path = b => join(local, ['preview', b.agent, b.arm, b.repeat].join('-') + '.jsonl');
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
          // The transport must see the same stock role on both sides.
          // Only the isolated project host gets the actual treatment.
          open: (options, work) => open({ ...options, arm }, work),
          endpoint, agent, arm: 'baseline', item, plan, onCharge: charge => append({ charge }),
          firstInput(hash) {
            if (!hash || compare && inputs.get(id) !== hash) throw new Error('Unmatched first input for ' + id);
            if (!compare) inputs.set(id, hash);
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
  if (first % 3) throw new Error('Resume requires a complete group of three.');
  for (let i = first; i < study.blocks.length; i += 3) {
    const inputs = new Map();
    await collectBlock(study, study.blocks[i], open, inputs, false);
    await collectBlock(study, study.blocks[i + 1], open, inputs, true);
    await collectBlock(study, study.blocks[i + 2], open, inputs, true);
    console.log('Matched three sets of', inputs.size, 'opening inputs with stock roles and matched tools.');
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
