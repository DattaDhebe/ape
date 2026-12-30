// Supplement to 978b451. Never replace original ledgers or repeat a started
// task. Use the same setup, attempt, grader, frozen cases and decision rules.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFile, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { executable } from '../runtime.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { attempt } from './attempt.mjs';
import { verifyRepairs } from './grade.mjs';
import { withProjects } from './client.mjs';
import { probe } from './probe.mjs';
import { summarize } from './score.mjs';
import { protocol } from './run.mjs';

const frozen = 'e6d1b613c7d36811095e80b5d1e8ccee18e18a04aaba230eef2f268d5a58a4fe';
const digests = [
  '22435f132c24a7c2195a61fbb1436e7ff4dde7e9fd2c6139274776fecc639aa6',
  'e6b50806500bde647031dbc17e0ebe3d3b6e894c714e2ed7333894a4fb874be8',
  'a2f71e5329103215a9ff915f1c11139a349508c7a4a23471452f3d29dd89e86b',
];
const stopped = b => b.agent === 'claude' && b.repeat === 1 && b.arm === 'nearby';
const tail = b => stopped(b) ? b.schedule.slice(1) : b.schedule;
const ledger = (b, original = false) => join(local,
  (original ? 'nearby-' : 'nearby-followup-') + [b.agent, b.repeat, b.arm].join('-') + '.jsonl');
const absent = file => assert.rejects(stat(file), { code: 'ENOENT' }, 'A started trial must never be repeated.');
const header = (study, b) => ({ planHash: study.planHash, agent: b.agent, repeat: b.repeat, arm: b.arm });
const line = value => JSON.stringify(value) + '\n';

function failed({ agent, arm, repeat, item }, calls) {
  return { agent, arm, repeat, id: item.id, language: item.language,
    status: 'unmetered', working: false, verified: false, edits: 0, hints: 0, calls };
}

export function interrupted(study, raw) {
  const b = study.blocks[2], item = b.schedule[0];
  assert.ok(study.planHash === frozen && stopped(b) && item.id === 'near-code-01' && sha256(raw) === digests[2],
    'Unexpected interruption boundary.');
  const entries = raw.trimEnd().split('\n').map(s => JSON.parse(s));
  assert.deepEqual(entries.shift(), header(study, b));
  assert.deepEqual(entries.shift(), { started: item.id });
  assert.equal(entries.length, 3);
  return failed({ ...b, item }, entries.map(e => e.charge));
}

// The bridge rejects a model mismatch or non-streaming request before
// forwarding it. Do not infer the missing session end or loosen the guard.
export async function guarded(options, invoke = attempt) {
  const calls = [];
  let matched = false;
  try {
    return await invoke({ ...options,
      firstInput(hash) { options.firstInput(hash); matched = true; },
      async charge(c) { await options.charge(c); calls.push(c); },
    });
  } catch (error) {
    if (error.message !== 'Unexpected client settings.' || !error.stack?.includes('workspace/bridge.mjs:') ||
        !matched || !calls.length || calls.length >= options.plan.limit) throw error;
    return failed(options, calls);
  }
}

export async function readBlock(study, b) {
  const index = study.blocks.indexOf(b);
  assert.ok(index >= 0 && study.planHash === frozen);
  const raw = await readFile(ledger(b, index < 2), 'utf8');
  if (index < 2) assert.equal(sha256(raw), digests[index]);
  const data = raw.trim().split('\n').map(s => JSON.parse(s));
  assert.deepEqual(data.shift(), header(study, b));
  assert.deepEqual(data.pop(), { complete: study.planHash }, 'Incomplete segment. Do not repeat started sessions.');
  const rows = stopped(b) ? [interrupted(study, await readFile(ledger(b, true), 'utf8'))] : [];
  for (const item of tail(b)) {
    assert.deepEqual(data.shift(), { started: item.id });
    const calls = [];
    while (data[0]?.charge) calls.push(data.shift().charge);
    const row = data.shift();
    assert.ok(row && row.agent === b.agent && row.arm === b.arm && row.id === item.id &&
      row.repeat === b.repeat && row.language === item.language && row.calls.length <= study.plan.limit);
    assert.deepEqual(row.calls, calls);
    rows.push(row);
  }
  assert.equal(data.length, 0);
  return rows;
}

export async function collect(study, open, block, pairs) {
  const { plan } = study;
  const { agent, arm, repeat } = block;
  const schedule = tail(block);
  const path = ledger(block);
  const add = row => appendFile(path, line(row));
  let next = 0;
  while (next < schedule.length) {
    await withLocalServer(async endpoint => {
      assert.deepEqual(await localModel(plan.runtime.model, endpoint), plan.runtime);
      await waitForCold(endpoint);
      if (!next) await writeFile(path, line(header(study, block)), { mode: 0o600, flag: 'wx' });
      while (next < schedule.length) {
        const item = schedule[next++];
        await add({ started: item.id });
        const row = await guarded({
          open, agent, arm, item, repeat, plan, endpoint, charge: charge => add({ charge }),
          firstInput(hash) {
            const old = pairs.get(item.id);
            if (old) {
              assert.ok(old.hash === hash && old.arm !== arm, 'Initial model inputs do not match.');
              old.matched = true;
            } else pairs.set(item.id, { hash, arm });
          },
        });
        await add(row);
        console.log(agent, repeat, arm, item.id, row.status, 'calls', row.calls.length,
          'edits', row.edits, 'hints', row.hints, 'working', +row.working, 'verified', +row.verified);
        // Unknown usage disqualifies this agent's price comparison. Keep the
        // failed attempt. Only remaining tasks may start on a fresh server.
        if (row.status === 'unmetered') return;
        // Match the fresh start of the untouched seven-task tail in both
        // setups. Only the interrupted pairing lacks an opening digest.
        if (agent === 'claude' && repeat === 1 && item.id === 'near-code-01') return;
        const state = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(10000) });
        const { models } = await state.json();
        assert.ok(state.ok && models.length === 1 && models[0].digest === plan.runtime.digest &&
          models[0].context_length === plan.context, 'Local runtime changed.');
      }
    }, { context: plan.context, warm: true });
  }
  await add({ complete: study.planHash });
  await readBlock(study, block);
}

async function main() {
  const study = await protocol();
  assert.equal(study.planHash, frozen);
  for (const b of study.blocks.slice(0, 2)) await readBlock(study, b);
  interrupted(study, await readFile(ledger(study.blocks[2], true), 'utf8'));
  for (const b of study.blocks.slice(3)) await absent(ledger(b, true));
  if (process.argv[2] === '--collect') {
    assert.equal(process.version, study.plan.node);
    await verifyRepairs();
    let first = 2;
    for (const [i, b] of study.blocks.entries()) {
      if (i < 2) continue;
      try {
        await readBlock(study, b);
        assert.equal(i, first++, 'Missing earlier pair.');
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    assert.equal(first % 2, 0, 'Resume only after complete paired blocks.');
    for (const b of study.blocks.slice(first)) await absent(ledger(b));
    await withProjects(async open => {
      for (const agent of ['codex', 'claude']) {
        const version = execFileSync(executable(agent), ['--version'],
          { windowsHide: true, stdio: 'pipe', encoding: 'utf8' }).trim();
        assert.equal(version, study.plan.agents[agent]);
        assert.equal(await probe(open, agent), study.plan.tools[agent]);
        console.log(agent, 'verified matching controls and native delivery');
      }
      for (let i = first; i < study.blocks.length; i += 2) {
        const pairs = new Map();
        await collect(study, open, study.blocks[i], pairs);
        await collect(study, open, study.blocks[i + 1], pairs);
        assert.equal(pairs.size, 8);
        const unmatched = [...pairs].filter(([, entry]) => !entry.matched).map(([id]) => id);
        assert.deepEqual(unmatched, i === 2 ? ['near-code-01'] : []);
      }
    });
  } else if (process.argv[2] === '--verify') {
    for (const b of study.blocks.slice(2)) await absent(ledger(b));
    console.log('16 finished sessions and 3 charges on start 17. 47 untouched starts.');
    return;
  } else if (process.argv[2] !== '--report') throw Error('Use --verify, --collect or --report.');
  const rows = (await Promise.all(study.blocks.map(b => readBlock(study, b)))).flat();
  const result = summarize(rows);
  assert.ok(result.claude.decision.inconclusive && result.claude.pooled.savings === null);
  await writeFile(join(local, 'nearby-summary.json'), JSON.stringify(result, null, 2) + '\n');
  await writeFile(join(local, 'nearby-evidence.json'), JSON.stringify({ planHash: study.planHash, rows }, null, 2) + '\n');
  for (const agent of ['codex', 'claude']) console.log(agent, result[agent].decision.label);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
