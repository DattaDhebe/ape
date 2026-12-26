import { appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { matches, readText, sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { executable } from '../runtime.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { gradeCode } from '../code-grade.mjs';
import { formatProof } from '../../../profiles/repair-proof.mjs';
import { readLedger } from '../checked/run.mjs';
import { withProjects } from './client.mjs';
import { checkStable, example } from './probe.mjs';
import { execute } from './transport.mjs';

import { withProject } from '../../../scripts/check-setup.mjs';
import { fieldSession } from '../../../profiles/field-lookup.mjs';
import assert from 'node:assert/strict';
import { dirname } from 'node:path';

export const source = file => readText(new URL(file, import.meta.url));
export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [file, hash] of Object.entries(plan.sources)) {
    if (sha256(await source(file)) !== hash) throw new Error('Changed study file ' + file);
  }
  const load = async file => JSON.parse(await source(file + '.json'));
  const items = [...await load('repairs'), ...await load('extract'), ...await load('controls')];
  const controls = [...await load('../fields/controls'), ...await load('../fields/exceptions')];
  assert.equal(plan.repeats, 2);
  assert.equal(plan.uses, 200);
  const groups = plan.workloads.map(name => items.filter(item => item.workload === name));
  const [code, extraction] = groups;
  assert.deepEqual(groups.map(g => g.length), [4, 8, 4, 4]);
  assert.equal(controls.length, 96);
  assert.equal(new Set([example, ...items, ...controls].map(i => i.request)).size, 117);
  assert.deepEqual(groups.flat(), items);
  for (const g of groups) for (const [i, t] of g.entries()) {
    assert.equal(t.id, 'integrated-' + t.workload + '-' + String(i + 1).padStart(2, '0'));
    assert.equal(Object.keys(t.files).length, 4);
    for (const [name, value] of Object.entries(t.files)) {
      assert.match(name, /^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[a-z0-9]+$/);
      assert.equal(typeof value, 'string');
    }
    if (t.workload === 'code') {
      assert.equal(t.publicTests.length, 2);
      assert.equal(t.tests.length, 8);
      assert.ok([...t.publicTests, ...t.tests].every(c => c.preserveInput));
      t.report = i % 2 === 0 ? 'focus' : 'green';
    } else {
      assert.equal(t.file, undefined);
      assert.ok(t.inline ? !t.source : Object.hasOwn(t.files, t.source));
      t.report = 'green';
    }
  }
  assert.equal(code.filter(t => t.request.includes(t.file)).length, 2);
  assert.equal(extraction.filter(t => t.source).length, 6);
  const order = [4, 12, 5, 0, 16, 6, 13, 7, 1, 17, 8, 14, 9, 2, 18, 10, 15, 11, 3, 19];
  assert.deepEqual([...order].sort((a,b) => a-b), items.map((_, i) => i));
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
  return { plan, planSha256: sha256(raw), items, blocks, controls };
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

export const path = b => join(local, ['integrated', b.agent, b.arm, b.repeat].join('-') + '.jsonl');
const line = row => JSON.stringify(row) + '\n';

export async function readBlock(study, b, routed, inputs = new Map(), compare = false) {
  const entries = (await readFile(path(b), 'utf8')).split('\n');
  assert.equal(entries.pop(), '');
  const rows = entries.map(entry => JSON.parse(entry));
  const direct = id => b.arm === 'optimized' && routed.get(id);
  const schedule = b.schedule.filter(t => !direct(t.id));
  const manual = [rows.shift()];
  const receipts = new Map(), localRows = new Map();
  for (const { id } of b.schedule) {
    const start = rows.shift();
    assert.deepEqual(start, { start: id });
    const result = direct(id);
    if (result) {
      assert.deepEqual(rows.shift(), { id, status: 'local', ...result });
      localRows.set(id, { id, status: 'local', ...result });
      continue;
    }
    const { opening } = rows.shift();
    checkOpening(inputs, compare, routed, id, opening);
    manual.push(start);
    while (rows[0]?.charge) manual.push(rows.shift());
    const { host, proof, reply, delivered, consulted, ...rest } = rows.shift();
    assert.equal(rest.id, id);
    assert.ok(Array.isArray(host));
    if (b.arm !== 'optimized') assert.deepEqual(host, []);
    if (rest.status !== 'unmetered') {
      assert.equal(typeof consulted, 'boolean');
      assert.equal(typeof reply, 'string');
      if (proof !== null) {
        assert.equal(rest.status, 'complete');
        assert.ok(proof.text && proof.text === formatProof(proof.before, proof.after));
      }
      assert.equal(delivered, reply + (proof ? '\n\n' + proof.text : ''));
    }
    receipts.set(id, { host, proof, reply, consulted });
    manual.push(rest);
  }
  const raw = [...manual, ...rows].map(line).join('');
  const { trials } = readLedger(study, { ...b, schedule }, raw);
  return b.schedule.map(({ id }) => localRows.get(id) ?? { ...trials.shift(), ...receipts.get(id) });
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

function checkOpening(inputs, compare, routed, id, hash) {
  assert.match(hash, /^[a-f0-9]{64}$/);
  if (routed.has(id)) return;
  if (compare) assert.equal(hash, inputs.get(id), 'Unmatched first input for ' + id);
  else inputs.set(id, hash);
}

// Keep the first-input hashes on disk before any provider call. A completed
// block can be resumed without sending a fresh prompt or buying another call.
// Refuse partial blocks rather than silently retrying any started attempt.
async function collectBlock(study, block, open, inputs, compare, routed) {
  const { plan, planSha256 } = study;
  const { agent, arm, repeat, schedule } = block;
  version(plan, agent);
  const file = path(block);
  const append = entry => appendFile(file, line(entry));
  try {
    await readBlock(study, block, routed, inputs, compare);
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
          open, endpoint, agent, arm, item, plan, onCharge: charge => append({ charge }),
          firstInput(hash) {
            checkOpening(inputs, compare, routed, id, hash);
            appendFileSync(file, line({ opening: hash }));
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
  await readBlock(study, block, routed, inputs, compare);
}

async function collect(study, open, routed) {
  await mkdir(local, { recursive: true });
  for (let i = 0; i < study.blocks.length; i += 2) {
    const inputs = new Map();
    await collectBlock(study, study.blocks[i], open, inputs, false, routed);
    await collectBlock(study, study.blocks[i + 1], open, inputs, true, routed);
    assert.equal(inputs.size, study.items.length - routed.size);
    console.log('Matched two sets of', inputs.size, 'opening inputs after checking the installed rule.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  const action = process.argv[2];
  await validateFixtures(study);
  const routed = await screen(study);
  console.log('Local answers', routed.size, 'of 8 extractions. All 96 controls forwarded unchanged.');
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
