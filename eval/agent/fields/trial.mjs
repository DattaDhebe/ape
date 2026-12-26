// The first screen is kept executable. Ten independent extractions replace
// every request used to change wording support. No model ran on that screen.
import { execFileSync } from 'node:child_process';
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import assert from 'node:assert/strict';
import { matches, sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { gradeCode } from '../code-grade.mjs';
import { executable } from '../runtime.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { withProjects } from '../boundary/client.mjs';
import { checkStable } from '../boundary/probe.mjs';
import { execute } from '../boundary/transport.mjs';
import { withProject } from '../../../scripts/check-setup.mjs';
import { fieldSession } from '../../../profiles/pick.mjs';
import { protocol as initial, path, source, readBlock, screen as previous } from './run.mjs';

const line = row => JSON.stringify(row) + '\n';

export async function protocol() {
  const study = await initial();
  const raw = await source('trial.json');
  const plan = JSON.parse(raw);
  assert.equal(plan.initial, study.planSha256);
  for (const [file, digest] of Object.entries(plan.sources)) {
    assert.equal(sha256(await source(file)), digest, 'Changed trial input ' + file);
  }
  const extracts = JSON.parse(await source('fresh.json'));
  const exceptions = JSON.parse(await source('exceptions.json'));
  assert.equal(extracts.length, 10);
  assert.equal(exceptions.length, 48);
  const controls = [...study.controls, ...exceptions];
  assert.equal(new Set([...controls, ...study.items, ...extracts].map(t => t.request)).size, 128);
  const items = study.items.map(t => {
    if (t.workload !== 'extraction') return t;
    const replacement = extracts.find(e => e.id === t.id);
    assert.equal(replacement.workload, t.workload);
    assert.equal(Object.keys(replacement.files).length, 4);
    assert.ok(replacement.inline ? !replacement.source : Object.hasOwn(replacement.files, replacement.source));
    return { ...replacement, report: 'green' };
  });
  assert.equal(extracts.filter(e => e.source).length, 8);
  for (const block of study.blocks) for (const t of block.schedule) {
    t.request = items.find(i => i.id === t.id).request;
  }
  return { ...study, items, controls, plan: { ...study.plan, ...plan }, planSha256: sha256(raw) };
}

async function route(files, requests) {
  const selected = Object.keys(files).filter(name => name.endsWith('.json'));
  if (!selected.length) return requests.map(() => null);
  let decisions;
  await withProject(async ({ cwd }) => {
    for (const name of selected) {
      assert.match(name, /^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.json$/);
      const file = join(cwd, name);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, files[name], { flag: 'wx' });
    }
    const session = await fieldSession(cwd, selected);
    decisions = [];
    for (const request of requests) decisions.push(session ? await session(request) : null);
  });
  return decisions;
}

export const decide = async ({ files, request }) => (await route(files, [request]))[0];

export async function screen(study) {
  const files = {
    'package.json': '{"name":"mock","version":"1.2.3","private":true,"rank":4,"label":"A","dependencies":{"math":"2"}}',
    'teams.json': '[{"id":"T1","name":"Green","size":6,"active":true},{"id":"T2","name":"Blue","size":4,"active":false}]',
  };
  const negatives = await route(files, study.controls.map(t => t.request));
  assert.ok(negatives.every(t => t === null), 'Incorrect local answer on a control.');
  const routed = new Map();
  for (const item of study.items) {
    const direct = await decide(item);
    if (!direct) continue;
    assert.equal(item.workload, 'extraction');
    assert.equal(direct.path, item.source);
    assert.ok(matches(direct.text, item.expected), 'Incorrect local answer.');
    routed.set(item.id, direct);
  }
  return routed;
}

async function validateFixtures({ items }) {
  for (const item of items.filter(t => t.workload === 'code')) {
    const original = item.files[item.file];
    if (Buffer.byteLength(original) > 1024 || !original.trim() || await gradeCode(original, item.tests) ||
        item.publicTests[0].input === undefined || item.publicTests[1].input === undefined ||
        await gradeCode(original, [item.publicTests[0]]) ||
        !await gradeCode(original, [item.publicTests[1]]) ||
        !await gradeCode(item.reference, [...item.publicTests, ...item.tests])) {
      throw new Error('Original failure or reference not verified for ' + item.id);
    }
  }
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

async function collectBlock(study, block, open, inputs, compare, routed) {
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
        if (arm === 'optimized') {
          const answer = await decide(item);
          assert.deepEqual(answer, routed.get(id) ?? null);
          if (answer) {
            await append({ id, status: 'local', ...answer });
            console.log(agent, arm, repeat, id, 'local, no model call');
            continue;
          }
        }
        const { calls, ...row } = await execute({
          open, endpoint, agent, arm: 'baseline', item, plan, onCharge: charge => append({ charge }),
          firstInput(hash) {
            if (!hash || compare && !routed.has(id) && inputs.get(id) !== hash) throw new Error('Unmatched first input for ' + id);
            if (!compare && !routed.has(id)) inputs.set(id, hash);
          },
        });
        await append(row);
        console.log(agent, arm, repeat, id, row.status, 'metered', calls.length, 'host tests', row.host.length);
        if (row.status === 'unmetered') return;
        const state = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(10000) });
        const models = (await state.json()).models;
        if (!state.ok || models?.length !== 1 || models[0].digest !== plan.runtime.digest ||
            models[0].context_length !== plan.context) throw new Error('Model or context changed.');
      }
    });
  }
  await append({ complete: planSha256 });
  await readBlock(study, block, routed);
}

async function collect(study, open, routed) {
  await mkdir(local, { recursive: true });
  let first = 0;
  for (const [i, block] of study.blocks.entries()) {
    try {
      await readBlock(study, block, routed);
      if (i !== first) throw new Error('Gap in collection.');
      first++;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  if (first % 2) throw new Error('Resume requires a complete pair.');
  for (let i = first; i < study.blocks.length; i += 2) {
    const inputs = new Map();
    await collectBlock(study, study.blocks[i], open, inputs, false, routed);
    await collectBlock(study, study.blocks[i + 1], open, inputs, true, routed);
    console.log('Matched two sets of', inputs.size, 'opening inputs with stock roles and matched tools.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  const action = process.argv[2];
  await validateFixtures(study);
  assert.equal((await previous(await initial())).size, 0);
  const routed = await screen(study);
  console.log('Revised grammar, fresh requests:', routed.size, 'of 10 extractions. All 96 controls left to the agent.');
  assert.ok(routed.size > 0, 'No exposure.');
  if (action === 'audit') {
    console.log(study.planSha256, study.items.length, 'tasks', study.blocks.length, 'blocks',
      study.items.length * study.blocks.length, 'attempts, four initial failures and four reference fixes verified.');
  } else if (action === 'mock' || action === 'collect') {
    if (process.version !== study.plan.node) throw new Error('Unexpected Node version.');
    await withProjects(async open => {
      for (const agent of ['codex', 'claude']) {
        version(study.plan, agent);
        await checkStable(open, agent, study.plan.toolHashes[agent]);
      }
      if (action === 'collect') await collect(study, open, routed);
    });
  } else throw new Error('Use audit, mock or collect.');
}
