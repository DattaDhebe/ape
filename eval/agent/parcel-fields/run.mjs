import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { executable } from '../runtime.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { execute } from './transport.mjs';
import { withProjects, schema, fact } from './client.mjs';
import { protocol as frozen } from '../row-hook/run.mjs';
import { gradeCode } from '../code-grade.mjs';
import { select, marker } from '../../../profiles/parcel-hook.mjs';
import { select as rejected } from '../../../profiles/field-hook.mjs';
import { select as previous } from '../../../profiles/row-hook.mjs';

const source = name => readText(new URL(name, import.meta.url));
const ledger = b => join(local, 'parcel-fields-' + [b.agent, b.round, b.arm].join('-') + '.jsonl');
const header = (study, b) => ({ planHash: study.planHash, agent: b.agent, round: b.round, arm: b.arm });
const line = value => JSON.stringify(value) + '\n';

export async function protocol() {
  const base = await frozen();
  const inputs = ['plan.json', 'parcels.json', 'lookups.json', 'others.json', 'controls.json',
    'run.mjs', 'transport.mjs', 'client.mjs', 'review.mjs', '../../../profiles/parcel-hook.mjs',
    '../../../parcel-setup.mjs', '../../../docs/row-hook/dispatch-score.mjs', '../../../docs/row-hook/coverage.mjs',
    '../../../profiles/field-hook.mjs', '../catalog/review.mjs', '../repair-usage/measure.mjs'];
  const planHash = sha256(JSON.stringify([base.planHash, ...await Promise.all(inputs.map(source))]));
  const inventory = await source('parcels.json');
  const records = JSON.parse(inventory);
  const queries = JSON.parse(await source('lookups.json'));
  const others = JSON.parse(await source('others.json'));
  const controls = JSON.parse(await source('controls.json'));
  assert.equal(records.length, 36);
  assert.equal(new Set(queries.map(t => t.tracking)).size, 12);
  assert.equal(queries.length, 12);
  assert.equal(others.length, 9);
  assert.equal(controls.length, 48);
  assert.equal(new Set([...queries, ...others, ...controls].map(t => t.request)).size, 69);
  const files = { 'parcels.json': inventory };
  for (const task of others.filter(t => t.workload === 'code')) {
    assert.ok(task.publicTests.length === 2 && task.tests.length === 8);
    assert.deepEqual(Object.keys(task.files), [task.file]);
    assert.equal(await gradeCode(task.files[task.file], task.publicTests), false);
    assert.equal(await gradeCode(task.files[task.file], task.tests), false);
    assert.equal(await gradeCode(task.reference, [...task.publicTests, ...task.tests]), true);
    files[task.file] = task.files[task.file];
  }
  assert.equal(Object.keys(files).length, 4);
  const lookup = queries.map(t => {
    assert.equal(String(records.find(r => r.tracking === t.tracking)[t.field]), t.expected);
    assert.ok(['depot', 'pieces', 'route'].includes(t.field));
    return { ...t, files, workload: 'extraction' };
  });
  const schedule = [];
  for (const lang of ['en','es','fr']) {
    assert.equal(controls.filter(c => c.language === lang).length, 16);
    const group = lookup.filter(t => t.language === lang).sort((a, b) => a.id.localeCompare(b.id));
    assert.deepEqual(group.map(t => t.id), [1,2,3,4].map(n => lang + '-' + n));
    const extra = ['code', 'classification', 'writing'].map(type => {
      const t = others.find(t => t.language === lang && t.workload === type);
      assert.equal(t.id, type + '-' + lang);
      if (type === 'writing') assert.ok(Array.isArray(t.expected) && t.expected.length === 4);
      if (type === 'classification') assert.equal(typeof t.expected, 'string');
      return { ...t, files };
    });
    schedule.push(group[0], extra[0], group[1], extra[1], group[2], extra[2], group[3]);
  }
  const blocks = [];
  for (const round of [1, 2]) {
    const agents = ['codex', 'claude'];
    if (round === 2) agents.reverse();
    for (const [i, agent] of agents.entries()) {
      const arms = ['baseline', 'optimized'];
      if (i) arms.reverse();
      for (const arm of arms) blocks.push({ agent, round, arm, schedule: round === 1 ? schedule : schedule.toReversed() });
    }
  }
  return { plan: base.plan, planHash, blocks, tasks: schedule, controls,
    earlier: [...base.controls, ...base.earlier] };
}

// The previous selector is a descriptive comparison only. Count even a
// syntactic activation on a negative control whose ID is absent.
function evaluate(study, choose) {
  const selected = [], wrong = [], controls = [];
  const prior = { file: 'stock.json', key: 'sku', fields: ['aisle', 'units', 'bin'] };
  for (const [i, c] of [...study.controls, ...study.earlier].entries()) {
    if (choose(c.request, i < study.controls.length ? schema : prior)) controls.push(i + 1);
  }
  for (const t of study.tasks) {
    const hit = choose(t.request, schema);
    if (!hit) continue;
    if (t.workload !== 'extraction' || hit.id !== t.tracking || hit.field !== t.field) {
      wrong.push(t.id);
      continue;
    }
    if (choose === select) {
      const record = JSON.parse(t.files[schema.file]).find(r => r.tracking === t.tracking);
      const expected = JSON.stringify({ tracking: t.tracking, [t.field]: record[t.field] });
      if (fact(t) !== marker + schema.file + ' ' + expected) {
        wrong.push(t.id);
        continue;
      }
    }
    selected.push(t.id);
  }
  return { selected, wrong, controls };
}

export function screen(study) {
  return { ...evaluate(study, select), earlier: evaluate(study, previous), rejected: evaluate(study, rejected) };
}

export function guard({ selected, wrong, controls }) {
  return !wrong.length && !controls.length &&
    ['en', 'es', 'fr'].every(l => selected.filter(id => id.startsWith(l + '-')).length >= 2);
}

// Inspect a practice question and a negative control. Block all inference.
async function probe(open, plan, agent) {
  const files = { 'parcels.json': '[{"tracking":"AA-5709","depot":"V-69","pieces":14,"route":"D-483"}]\n' };
  const prompt = 'What is the route for AA-5709 in parcels.json? Return only the value.';
  for (const [request, eligible] of [[prompt, true], ['Do not open parcels.json. ' + prompt, false]]) {
    let first;
    for (const arm of ['baseline', 'optimized']) {
      const r = await execute({ open, agent, arm, item: { request, files }, plan, probe: true });
      assert.equal(r.active, arm !== 'baseline' && eligible);
      first ??= r.opening;
      assert.equal(r.opening, first);
    }
  }
  console.log(agent, 'checked original roles, silent fallback and opening equality.');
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
            open, agent, arm, item, plan, endpoint, log: add,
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
  const checked = screen(study);
  console.log('Request screen:', JSON.stringify(checked));
  console.log('Eligible for inference:', guard(checked));
  if (process.argv[2] === '--verify') {
    console.log('Verified', study.blocks.length, 'blocks and 21 tasks.', study.planHash);
    return;
  }
  const onlyProbe = process.argv[2] === '--probe';
  if (!onlyProbe && process.argv[2] !== '--collect') throw Error('Choose --verify, --probe or --collect.');
  assert.ok(guard(checked),
    'Stop before inference on unsafe or inactive selection.');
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
    for (const agent of ['codex', 'claude']) {
      const version = execFileSync(executable(agent), ['--version'],
        { windowsHide: true, stdio: 'pipe', encoding: 'utf8' }).trim();
      assert.equal(version, study.plan.agents[agent]);
      await probe(open, study.plan, agent);
    }
    if (onlyProbe) return;
    for (const block of study.blocks.slice(first)) await collect(study, open, block);
  });
  if (onlyProbe) return;
  const rows = await readTrials(study);
  console.log('Complete:', rows.length, 'matched:', rows.filter(row => row.matched).length,
    'missing:', rows.filter(row => row.status === 'unmetered').length);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
