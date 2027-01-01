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
import { attempt } from './attempt.mjs';
import { gradeRepair } from '../nearby/grade.mjs';
import { withProjects } from '../nearby/client.mjs';
import { probe } from './probe.mjs';
import { variants } from './project.mjs';

const source = name => readText(new URL(name, import.meta.url));
const ledger = b => join(local, 'catalog-' + [b.agent, b.round, b.arm].join('-') + '.jsonl');
const header = (study, b) => ({ planHash: study.planHash, agent: b.agent, round: b.round, arm: b.arm });
const line = value => JSON.stringify(value) + '\n';
export const key = r => [r.agent, r.round, r.arm, r.workload, r.language].join('-');

export async function protocol() {
  const raw = await source('plan.json'), plan = JSON.parse(raw);
  for (const [name, digest] of Object.entries(plan.sources)) {
    if (sha256(await source(name)) !== digest) throw Error('Changed input ' + name);
  }
  assert.ok(plan.repeats === 2 && plan.uses === 200 && plan.limit === 8 && plan.output === 1024);
  const guides = await variants((await source('catalog.json')).trimEnd());
  const tasks = JSON.parse(await source('tasks.json'));
  assert.equal(tasks.length, 8);
  assert.equal(new Set(tasks.map(t => t.request)).size, 8);
  for (const language of ['en', 'es']) {
    for (const type of ['extraction', 'classification', 'writing', 'code']) {
      const t = tasks.find(t => t.language === language && t.workload === type);
      assert.equal(t.id, type + '-' + language);
      if (type === 'writing') assert.ok(Array.isArray(t.expected) && t.expected.length === 4);
      else if (type !== 'code') assert.ok(typeof t.expected === 'string' && t.expected.trim());
      else {
        assert.ok(t.publicTests.length === 3 && t.tests.length === 8);
        assert.equal(await gradeRepair(t, t.files[t.file], 'public'), false);
        assert.equal(await gradeRepair(t, t.files[t.file], 'hidden'), false);
        assert.equal(await gradeRepair(t, t.reference), true);
      }
    }
  }
  // Non-editing tasks have the same editor and verification capabilities.
  // Keep grading metadata outside the client and penalize unsolicited edits.
  const schedule = tasks.map(t => ({ ...tasks.find(c => c.workload === 'code' && c.language === t.language), ...t }));
  const blocks = [];
  for (const round of [1, 2]) {
    const agents = ['codex', 'claude'];
    if (round === 2) agents.reverse();
    for (const [i, agent] of agents.entries()) {
      const arms = ['original', 'installed', 'packed'];
      if (i) arms.reverse();
      for (const arm of arms) blocks.push({ agent, round, arm,
        schedule: round === 1 ? schedule : schedule.toReversed() });
    }
  }
  return { plan, planHash: sha256(raw), guides, blocks, tasks };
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
    assert.equal(dispatched, calls.length + Number(row.missing));
    assert.deepEqual(row.calls.map(({ action, ...usage }) => usage), calls);
    rows.push({ ...row, opening, agent: b.agent, arm: b.arm, round: b.round,
      language: item.language, workload: item.workload });
  }
  assert.equal(data.length, 0);
  return rows;
}

export async function readTrials(study) {
  const rows = (await Promise.all(study.blocks.map(b => readBlock(study, b)))).flat();
  return rows.map(({ opening, ...a }) => {
    const triple = rows.filter(b => a.agent === b.agent && a.round === b.round &&
      a.workload === b.workload && a.language === b.language);
    assert.equal(triple.length, 3);
    return { ...a, matched: !!opening && triple.every(b => b.opening === opening) };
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
          const row = await attempt({
            open, agent, arm, item, guides: study.guides, plan, endpoint, log: add,
          });
          await add({ id: item.id, ...row });
          console.log(agent, round, arm, item.id, row.status, 'calls', row.calls.length,
            'edited', +row.edited, 'verified', +row.verified);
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
  if (process.argv[2] === '--verify') {
    console.log('Verified 8 tasks, 2 repair suites, 3 guide variants and', Object.keys(study.plan.sources).length, 'frozen inputs.');
    return;
  }
  if (process.argv[2] !== '--collect') throw Error('Choose --verify or --collect.');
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
    'missing:', rows.filter(row => row.missing).length);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
