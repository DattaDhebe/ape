import assert from 'node:assert/strict';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { execute } from './transport.mjs';
import { screen } from './screen.mjs';
import { paths, pin as approval } from './layout.mjs';
import { probe } from './probe.mjs';
import { withProjects } from './client.mjs';
import { gradeCode } from '../code-grade.mjs';

const source = name => readText(new URL(name, import.meta.url));
const ledger = b => join(local, 'clubs-' + [b.agent, b.round, b.arm].join('-') + '.jsonl');
const header = (study, b) => ({ planHash: study.planHash, agent: b.agent, round: b.round, arm: b.arm });
const line = value => JSON.stringify(value) + '\n';

export async function protocol() {
  const plan = JSON.parse(await source('plan.json'));
  const pin = JSON.parse(await source('sources.json'));
  for (const [file, hash] of Object.entries(pin.sources)) {
    if (sha256(await source(file)) !== hash) throw Error('Changed clubs input ' + file);
  }
  plan.toolHashes = pin.toolHashes;
  assert.deepEqual(approval, pin.approval);
  const selection = await screen();
  assert.equal(selection.summary.inference, true, 'A named task lost the required reference.');
  assert.deepEqual(selection, pin.selection);
  const fixes = JSON.parse(await source('repairs.json'));
  const items = [...fixes, ...JSON.parse(await source('requests.json'))];
  const files = Object.assign({}, ...fixes.map(f => f.files));
  assert.equal(Object.keys(files).length, 3);
  assert.equal(items.length, 21);
  assert.equal(new Set(items.map(t => t.request)).size, 21);
  assert.equal(new Set(plan.order).size, 21);
  assert.equal(plan.order.length, 21);
  for (const t of items) {
    const stem = t.workload + '-' + t.language;
    assert.ok(t.workload === 'extraction' ? [1, 2, 3, 4].some(i => t.id === stem + '-' + i) : t.id === stem);
    assert.ok(t.cwd === '' || paths.includes(t.cwd));
    if (t.workload === 'code') {
      assert.deepEqual(Object.keys(t.files), [t.file]);
      assert.equal(t.publicTests.length, 2);
      assert.equal(t.tests.length, 8);
      assert.equal(await gradeCode(t.files[t.file], t.publicTests), false);
      assert.equal(await gradeCode(t.files[t.file], t.tests), false);
      assert.equal(await gradeCode(t.reference, [...t.publicTests, ...t.tests]), true);
    } else if (t.workload === 'writing') {
      assert.ok(Array.isArray(t.expected) && t.expected.length === 4);
    } else assert.equal(typeof t.expected, 'string');
  }
  const tasks = plan.order.map(id => {
    const t = items.find(t => t.id === id);
    assert.ok(t);
    return { ...t, files };
  });
  const first = ['codex', 'claude'].flatMap(agent => {
    const arms = ['baseline', 'optimized'];
    if (agent === 'claude') arms.reverse();
    return arms.map(arm => ({ agent, arm }));
  });
  const blocks = [1, 2].flatMap(round =>
    (round === 1 ? first : first.toReversed()).map(b =>
      ({ ...b, round, schedule: round === 1 ? tasks : tasks.toReversed() })));
  return { plan, blocks, tasks, selection, planHash: sha256(await source('sources.json')) };
}

async function readBlock(study, b) {
  const data = (await readFile(ledger(b), 'utf8')).trim().split('\n').map(s => JSON.parse(s));
  assert.deepEqual(data.shift(), header(study, b));
  assert.deepEqual(data.pop(), { complete: study.planHash }, 'Incomplete segment. Do not repeat started sessions.');
  const rows = [];
  for (const item of b.schedule) {
    assert.deepEqual(data.shift(), { started: item.id });
    const calls = [];
    let dispatched = 0, opening = null;
    while (data[0]?.dispatch) {
      const entry = data.shift();
      assert.equal(entry.dispatch, ++dispatched);
      if (dispatched === 1) {
        opening = entry.opening;
        assert.match(opening, /^[0-9a-f]{64}$/);
      }
      if (!data[0]?.charge) break;
      calls.push(data.shift().charge);
    }
    const failure = data[0]?.failure ? data.shift().failure : null;
    const { id, ...row } = data.shift();
    assert.equal(row.failure, failure);
    assert.equal(!!failure, row.status === 'unmetered');
    assert.equal(id, item.id);
    assert.equal(dispatched, calls.length + Number(row.status === 'unmetered'));
    assert.deepEqual(row.calls, calls);
    rows.push({ id, ...row, opening, agent: b.agent, arm: b.arm, round: b.round,
      language: item.language, workload: item.workload });
  }
  assert.equal(data.length, 0);
  return rows;
}

export async function readTrials(study) {
  const rows = (await Promise.all(study.blocks.map(b => readBlock(study, b)))).flat();
  return rows.map(({ opening, ...a }) => {
    const pair = rows.filter(b => a.agent === b.agent && a.round === b.round && a.id === b.id);
    assert.equal(pair.length, 2);
    return { ...a, matched: !!opening && pair.every(b => b.opening === opening) };
  });
}

async function collect(study, open, block) {
  const { plan } = study;
  const { agent, arm, round, schedule } = block;
  const path = ledger(block);
  const add = row => appendFile(path, line(row));
  let next = 0;
  let retries = 0;
  while (next < schedule.length) {
    let started = false;
    try {
      await withLocalServer(async endpoint => {
        assert.deepEqual(await localModel(plan.runtime.model, endpoint), plan.runtime);
        await waitForCold(endpoint);
        started = true;
        if (!next) await writeFile(path, line(header(study, block)), { mode: 0o600, flag: 'wx' });
        while (next < schedule.length) {
          const item = schedule[next++];
          await add({ started: item.id });
          const row = await execute({
            open, agent, arm, item, plan, approval, endpoint, log: add,
          });
          await add({ id: item.id, ...row });
          console.log(agent, round, arm, item.id, row.status, 'calls', row.calls.length,
            'active', +row.active, 'tools', row.tools.length);
          // Unknown usage disqualifies the affected price comparisons. Keep the
          // failed attempt. Only remaining tasks may start on a fresh server.
          if (row.status === 'unmetered') return;
          if (!row.calls.length) continue;
          const state = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(10000) });
          const { models } = await state.json();
          assert.ok(state.ok && models.length === 1 && models[0].digest === plan.runtime.digest &&
            models[0].context_length === plan.context, 'Local runtime changed.');
        }
      }, { context: plan.context, warm: true });
    } catch (error) {
      if (started || !error.message.startsWith('Timed out waiting for ') || ++retries > 3) throw error;
      console.log('Retrying cold server startup before issuing any request.');
    }
  }
  await add({ complete: study.planHash });
  await readBlock(study, block);
}

async function main() {
  const study = await protocol();
  if (process.argv[2] === '--verify') {
    console.log('Verified', study.blocks.length, 'blocks and 21 tasks.', study.planHash);
    return;
  }
  const onlyProbe = process.argv[2] === '--probe';
  if (!onlyProbe && process.argv[2] !== '--collect') throw Error('Choose --verify, --probe or --collect.');
  assert.equal(process.version, study.plan.node);
  await mkdir(local, { recursive: true });
  let first = 0;
  for (const [index, b] of study.blocks.entries()) {
    try {
      await readBlock(study, b);
      assert.equal(first++, index, 'Missing earlier segment.');
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  await withProjects(async open => {
    await probe(open, study.plan);
    if (onlyProbe) return;
    for (const block of study.blocks.slice(first)) await collect(study, open, block);
  });
  if (onlyProbe) return;
  const rows = await readTrials(study);
  console.log('Complete:', rows.length, 'matched:', rows.filter(row => row.matched).length,
    'missing:', rows.filter(row => row.status === 'unmetered').length);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
