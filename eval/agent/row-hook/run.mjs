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
import { gradeCode } from '../code-grade.mjs';
import { withProjects, fact } from './client.mjs';
import { marker, select } from '../../../profiles/row-hook.mjs';
import { probe } from './probe.mjs';

const source = name => readText(new URL(name, import.meta.url));
const ledger = b => join(local, 'row-hook-' + [b.agent, b.round, b.arm].join('-') + '.jsonl');
const header = (study, b) => ({ planHash: study.planHash, agent: b.agent, round: b.round, arm: b.arm });
const line = value => JSON.stringify(value) + '\n';

export async function protocol() {
  const raw = await source('plan.json'), plan = JSON.parse(raw);
  for (const [name, digest] of Object.entries(plan.sources)) {
    if (sha256(await source(name)) !== digest) throw Error('Changed input ' + name);
  }
  assert.ok(plan.repeats === 2 && plan.uses === 200 && plan.limit === 6 && plan.output === 512);
  const stock = await source('stock.json');
  const records = JSON.parse(stock);
  const queries = JSON.parse(await source('new-queries.json'));
  const others = JSON.parse(await source('others.json'));
  const controls = JSON.parse(await source('new-controls.json'));
  assert.equal(records.length, 24);
  assert.equal(new Set(queries.map(t => t.sku)).size, 12);
  assert.equal(queries.length, 12);
  assert.equal(others.length, 6);
  assert.equal(controls.length, 36);
  assert.equal(new Set([...queries, ...others, ...controls].map(t => t.request)).size, 54);
  const files = { 'stock.json': stock };
  for (const task of others.filter(t => t.workload === 'code')) {
    assert.ok(task.publicTests.length === 2 && task.tests.length === 8);
    assert.deepEqual(Object.keys(task.files), [task.file]);
    assert.equal(await gradeCode(task.files[task.file], task.publicTests), false);
    assert.equal(await gradeCode(task.files[task.file], task.tests), false);
    assert.equal(await gradeCode(task.reference, [...task.publicTests, ...task.tests]), true);
    files[task.file] = task.files[task.file];
  }
  assert.equal(Object.keys(files).length, 3);
  const lookup = queries.map(t => {
    assert.equal(String(records.find(r => r.sku === t.sku)[t.field]), t.expected);
    assert.ok(['aisle', 'units', 'bin'].includes(t.field));
    return { ...t, files, workload: 'extraction' };
  });
  const schedule = [];
  for (const [i, lang] of ['en','es','fr'].entries()) {
    assert.equal(controls.filter(c => c.language === lang).length, 12);
    const type = ['code','classification','writing'][i];
    const group = lookup.filter(t => t.language === lang).sort((a, b) => a.id.localeCompare(b.id));
    assert.deepEqual(group.map(t => t.id), [1,2,3,4].map(n => lang + '-' + n));
    const extra = ['en','es'].map(l => {
      const t = others.find(t => t.language === l && t.workload === type);
      assert.equal(t.id, type + '-' + l);
      if (type === 'writing') assert.ok(Array.isArray(t.expected) && t.expected.length === 4);
      if (type === 'classification') assert.equal(typeof t.expected, 'string');
      return { ...t, files };
    });
    schedule.push(group[0], extra[0], group[1], group[2], extra[1], group[3]);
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
  return { plan, planHash: sha256(raw), blocks, tasks: schedule, controls,
    earlier: JSON.parse(await source('controls.json')) };
}

// Screen before any inference. No expected field or answer reaches the hook.
export function screen(study) {
  const schema = { file: 'stock.json', key: 'sku', fields: ['aisle', 'units', 'bin'] };
  const selected = [], wrong = [], controls = [];
  for (const [i, c] of [...study.controls, ...study.earlier].entries()) {
    if (select(c.request, schema)) controls.push(i + 1);
  }
  for (const t of study.tasks) {
    const data = fact(t);
    if (data === null) continue;
    if (t.workload !== 'extraction') { wrong.push(t.id); continue; }
    const expected = JSON.parse(t.files['stock.json']).find(r => r.sku === t.sku);
    if (data !== marker + 'stock.json ' + JSON.stringify({ sku: t.sku, [t.field]: expected[t.field] })) wrong.push(t.id);
    else selected.push(t.id);
  }
  return { selected, wrong, controls };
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
    const { id, ...row } = data.shift();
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
          // Unknown usage disqualifies this agent's price comparison. Keep the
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
  if (process.argv[2] === '--verify') {
    console.log('Verified 18 tasks, 72 controls, 2 repair suites and', Object.keys(study.plan.sources).length, 'frozen inputs.');
    return;
  }
  if (process.argv[2] !== '--collect') throw Error('Choose --verify or --collect.');
  assert.ok(checked.selected.length > 0 && !checked.wrong.length && !checked.controls.length,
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
    for (const block of study.blocks.slice(first)) await collect(study, open, block);
  });
  const rows = await readTrials(study);
  console.log('Complete:', rows.length, 'matched:', rows.filter(row => row.matched).length,
    'missing:', rows.filter(row => row.status === 'unmetered').length);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
