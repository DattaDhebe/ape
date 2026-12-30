import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, appendFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { executable } from '../runtime.mjs';
import { localModel } from '../route/native.mjs';
import { waitForCold, withLocalServer } from '../context/cold.mjs';
import { checkStable } from '../boundary/probe.mjs';
import { execute } from '../boundary/transport.mjs';
import { withProjects } from '../boundary/client.mjs';
import { correct } from '../local-files/panel.mjs';
import { protocol, screen, schedule, withApproval, summarize } from './panel.mjs';

const path = b => join(local, 'known-query-' + [b.agent, b.repeat, b.arm, b.entry.project.language].join('-') + '.jsonl');
const line = v => JSON.stringify(v) + '\n';
const header = (study, b) => ({ planHash: study.planHash, agent: b.agent, repeat: b.repeat,
  arm: b.arm, language: b.entry.project.language });
const input = item => sha256(JSON.stringify([item.request, item.files]));
const segments = study => study.blocks.flatMap(b => b.projects.map(entry => ({ ...b, entry })));

async function read(study, b) {
  const lines = (await readFile(path(b), 'utf8')).trim().split('\n').map(s => JSON.parse(s));
  assert.deepEqual(lines.shift(), header(study, b));
  assert.deepEqual(lines.pop(), { done: study.planHash }, 'Started sessions cannot be replayed.');
  const items = [];
  for (const item of schedule(b, b.entry)) {
    assert.deepEqual(lines.shift(), { started: item.id, input: input(item) });
    const opening = lines[0]?.opening ? lines.shift().opening : null;
    const calls = [];
    while (lines[0]?.charge) calls.push(lines.shift().charge);
    const row = lines.shift();
    assert.ok(row && row.id === item.id && row.agent === b.agent && row.arm === b.arm &&
      row.language === item.language && row.repeat === b.repeat);
    assert.deepEqual(row.calls, calls);
    if (!row.direct) assert.match(opening, /^[0-9a-f]{64}$/);
    else assert.equal(opening, null);
    items.push({ row, opening, identity: input(item) });
  }
  assert.equal(lines.length, 0);
  return items;
}

async function collect(study, b, open) {
  const { plan } = study;
  const { agent, arm, repeat, entry } = b;
  const list = schedule(b, entry);
  const add = x => appendFile(path(b), line(x));
  async function run(resolver) {
    let cursor = 0, retries = 0;
    while (cursor < list.length) {
      let started = false;
      try {
        await withLocalServer(async endpoint => {
          assert.deepEqual(await localModel(plan.runtime.model, endpoint), plan.runtime);
          await waitForCold(endpoint);
          started = true;
          if (!cursor) await writeFile(path(b), line(header(study, b)), { flag: 'wx', mode: 0o600 });
          while (cursor < list.length) {
            const item = list[cursor++];
            const { id, language } = item;
            await add({ started: id, input: input(item) });
            const direct = await resolver?.answer(item.request);
            const base = { agent, repeat, arm, id, language };
            if (direct) {
              const source = direct.path === item.source;
              await add({ ...base, direct: true, status: 'complete', calls: [], source,
                passed: source && correct(direct.text, item.expected) });
              continue;
            }
            // Use the identical original client path for both model arms.
            // Only fixed counters and grades leave the temporary fixture.
            const pending = [];
            const trial = await execute({ open, endpoint, agent, arm: 'baseline', item, plan,
              firstInput(hash) {
                assert.match(hash, /^[0-9a-f]{64}$/);
                pending.push({ opening: hash });
              },
              async onCharge(charge) {
                for (const event of pending.splice(0)) await add(event);
                await add({ charge });
              },
            });
            for (const event of pending) await add(event);
            const { calls, status } = trial;
            const source = trial.consulted === true;
            await add({ ...base, direct: false, status, calls, source,
              passed: status === 'complete' && source && correct(trial.answer, item.expected) });
            if (status === 'unmetered') return;
            const state = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(10000) });
            const { models } = await state.json();
            assert.ok(state.ok && models.length === 1 && models[0].digest === plan.runtime.digest &&
              models[0].context_length === plan.context, 'Changed provider settings.');
          }
        }, { context: plan.context, warm: true });
      } catch (error) {
        if (started || ++retries > 3 || !/timeout|timed out/i.test(error.message + ' ' + error.name)) throw error;
        console.log('Starting a new cold server before issuing any requests.');
      }
    }
  }
  if (arm === 'local') await withApproval(entry, agent, run);
  else await run(null);
  await add({ done: study.planHash });
  const saved = await read(study, b);
  console.log(agent, arm, repeat, entry.project.language, 'local', saved.filter(x => x.row.direct).length,
    'passed', saved.filter(x => x.row.passed).length, 'calls', saved.flatMap(x => x.row.calls).length,
    'missing', saved.filter(x => x.row.status === 'unmetered').length);
}

async function main(mode) {
  const study = await protocol(), all = segments(study);
  if (mode === '--verify' || mode === '--collect') {
    console.log('Offline eligibility gate', await screen(study));
    if (mode === '--verify') return;
  }
  if (mode === '--collect' || mode === '--controls') {
    assert.equal(process.version, study.plan.node);
    await mkdir(local, { recursive: true });
    let first = 0;
    for (const [i, b] of all.entries()) {
      try {
        await read(study, b);
        assert.equal(first++, i, 'A prior ledger is absent.');
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    await withProjects(async open => {
      for (const agent of ['codex', 'claude']) {
        const version = execFileSync(executable(agent), ['--version'],
          { windowsHide: true, stdio: 'pipe', encoding: 'utf8' }).trim();
        assert.equal(version, study.plan.agents[agent]);
        await checkStable(open, agent, study.plan.toolHashes[agent]);
      }
      if (mode === '--collect') for (const b of all.slice(first)) await collect(study, b, open);
    });
    if (mode === '--controls') return;
  } else if (mode !== '--report') throw Error('Use --verify, --controls, --collect or --report.');
  const entries = (await Promise.all(all.map(b => read(study, b)))).flat();
  const rows = entries.map(({ row: a, opening, identity }) => {
    const pairs = entries.filter(({ row: b }) => a.id === b.id && a.repeat === b.repeat &&
      a.agent === b.agent && a.arm !== b.arm);
    assert.equal(pairs.length, 1);
    const [pair] = pairs;
    const matched = pair.identity === identity && (a.direct || pair.row.direct || opening === pair.opening);
    return { ...a, matched };
  });
  const summary = summarize(rows);
  await writeFile(join(local, 'known-query-evidence.json'), JSON.stringify({ planHash: study.planHash, rows }, null, 2) + '\n');
  await writeFile(join(local, 'known-query-summary.json'), JSON.stringify(summary, null, 2) + '\n');
  for (const agent of ['codex', 'claude']) console.log(agent, summary[agent].decision.label);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2]);
