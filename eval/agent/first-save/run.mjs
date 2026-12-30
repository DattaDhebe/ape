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
import { verifyRepairs } from './grade.mjs';
import { withProjects } from '../nearby/client.mjs';
import { probe } from './probe.mjs';
import { summarize } from './score.mjs';

const source = name => readText(new URL(name, import.meta.url));
const ledger = b => join(local, 'first-save-' + [b.agent, b.repeat, b.arm].join('-') + '.jsonl');
const header = (study, b) => ({ planHash: study.planHash, agent: b.agent, repeat: b.repeat, arm: b.arm });
const line = value => JSON.stringify(value) + '\n';

export async function protocol() {
  const raw = await source('plan.json'), plan = JSON.parse(raw);
  for (const [name, digest] of Object.entries(plan.sources)) {
    if (sha256(await source(name)) !== digest) throw Error('Changed input ' + name);
  }
  assert.ok(plan.repeats === 2 && plan.uses === 200 && plan.limit === 8 && plan.output === 1024);
  const items = JSON.parse(await source('repairs.json'));
  const blocks = [];
  for (const repeat of [1, 2]) {
    const agents = repeat === 1 ? ['codex', 'claude'] : ['claude', 'codex'];
    const schedule = repeat === 1 ? items : [...items].reverse();
    for (const [i, agent] of agents.entries()) {
      for (const arm of i ? ['guide', 'baseline'] : ['baseline', 'guide']) {
        blocks.push({ agent, arm, repeat, schedule });
      }
    }
  }
  return { plan, planHash: sha256(raw), blocks };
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
    const row = data.shift();
    assert.ok(row && row.agent === b.agent && row.arm === b.arm && row.id === item.id &&
      row.repeat === b.repeat && row.language === item.language && row.calls.length <= study.plan.limit);
    assert.equal(row.forwarded, dispatched);
    assert.deepEqual(row.calls.map(({ action, ...usage }) => usage), calls);
    rows.push({ opening, row });
  }
  assert.equal(data.length, 0);
  return rows;
}

async function collect(study, open, block) {
  const { plan } = study;
  const { agent, arm, repeat, schedule } = block;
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
            open, agent, arm, item, repeat, plan, endpoint, log: add,
          });
          await add(row);
          console.log(agent, repeat, arm, item.id, row.status, 'calls', row.calls.length,
            'cue', row.cue, 'edits', row.edits, 'first', +row.firstWorking, 'working', +row.working, 'verified', +row.verified);
          // Unknown usage disqualifies this agent's price comparison. Keep the
          // failed attempt. Only remaining tasks may start on a fresh server.
          if (row.status === 'unmetered') return;
          if (!row.forwarded) continue;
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
    await verifyRepairs();
    console.log('Verified 4 held-out repairs and', Object.keys(study.plan.sources).length, 'frozen inputs.');
    return;
  }
  if (process.argv[2] === '--collect') {
    assert.equal(process.version, study.plan.node);
    await verifyRepairs();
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
        assert.equal(await probe(open, agent), study.plan.tools[agent]);
        console.log(agent, 'verified matching controls and native delivery');
      }
      for (const block of study.blocks.slice(first)) await collect(study, open, block);
    });
  } else if (process.argv[2] !== '--report') throw Error('Use --verify, --collect or --report.');
  const entries = (await Promise.all(study.blocks.map(b => readBlock(study, b)))).flat();
  const rows = entries.map(({ opening, row: a }) => {
    const pair = entries.filter(({ row: b }) => a.agent === b.agent && a.repeat === b.repeat && a.id === b.id && a.arm !== b.arm);
    assert.equal(pair.length, 1);
    return { ...a, matched: !!opening && opening === pair[0].opening };
  });
  const result = summarize(rows);
  await writeFile(join(local, 'first-save-summary.json'), JSON.stringify(result, null, 2) + '\n');
  await writeFile(join(local, 'first-save-evidence.json'), JSON.stringify({ planHash: study.planHash, rows }, null, 2) + '\n');
  for (const agent of ['codex', 'claude']) console.log(agent, result[agent].decision.label);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
