import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { executable } from '../runtime.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { protocol } from '../clubs/run.mjs';
import { withProjects } from '../clubs/client.mjs';
import { headroom } from '../../../profiles/headroom.mjs';
import { execute } from './transport.mjs';
import { probe } from './probe.mjs';

const source = file => readText(new URL(file, import.meta.url));
export const ledger = join(local, 'headroom.jsonl');
const both = first => [first, first.toReversed()].flatMap((items, i) =>
  items.map(t => ({ ...t, round: i + 1 })));

export async function setup() {
  const experiment = JSON.parse(await source('plan.json'));
  const { plan, planHash, tasks } = await protocol();
  assert.equal(experiment.source.manifest, planHash);
  const ids = experiment.source.cases;
  assert.deepEqual(ids, ['code-en', 'code-es', 'code-fr']);
  assert.deepEqual([plan.output, experiment.base, experiment.ceiling, experiment.uses, experiment.rounds],
    [768, 768, 2048, 200, 2]);
  const clients = ['codex', 'claude'];
  const learn = both(clients.flatMap(agent => ids.map(id => ({ agent, id, arm: 'learn' }))));
  const compare = both(clients.flatMap(agent => ids.flatMap(id =>
    (agent === 'codex' ? ['baseline','adaptive'] : ['adaptive','baseline']).map(arm => ({ agent, id, arm })))));
  const adapter = text => text.slice(text.indexOf('const prefix ='), text.indexOf('export async function execute'));
  assert.equal(adapter(await source('transport.mjs')), adapter(await source('../clubs/transport.mjs')));
  const files = ['plan.json', 'transport.mjs', 'run.mjs', 'probe.mjs', 'account.mjs', '../../../profiles/headroom.mjs'];
  const version = sha256(JSON.stringify([planHash, ...await Promise.all(files.map(source))]));
  return { plan, planHash, tasks, learn, compare, version };
}

async function collect(study, open) {
  const { plan, planHash, tasks, version, learn, compare } = study;
  const memory = headroom({ approved: true, ceiling: 2048 });
  await mkdir(local, { recursive: true });
  const line = data => JSON.stringify(data) + '\n';
  await writeFile(ledger, line({ version }), { mode: 0o600, flag: 'wx' });
  const log = data => appendFile(ledger, line(data));
  async function attempt(block) {
    const { agent, id, arm, round } = block;
    const item = tasks.find(task => task.id === id);
    const project = sha256(JSON.stringify([planHash, item.cwd, item.files]));
    let started = false;
    for (let retry = 0; ; retry++) {
      try {
        await withLocalServer(async endpoint => {
          assert.deepEqual(await localModel(plan.runtime.model, endpoint), plan.runtime);
          await waitForCold(endpoint);
          const observer = memory.session({ agent, client: plan.agents[agent], project, runtime: plan.runtime, arm });
          started = true;
          await log({ started: block });
          const row = await execute({ open, agent, item, plan, observer, endpoint, log });
          await log({ row });
          console.log(agent, id, arm, round, row.status, row.failure ?? 'metered',
            'calls', row.calls.length, 'active', +row.active, 'verified pass', +row.passed);
        }, { context: plan.context, warm: true });
        return;
      } catch (error) {
        if (started || retry >= 3 || !error.message.startsWith('Timed out waiting for ')) throw error;
      }
    }
  }
  try {
    for (const block of learn) await attempt(block);
    const learned = memory.freeze();
    await log({ learned });
    console.log('Eligible repeated failures:', learned);
    if (learned) for (const block of compare) await attempt(block);
    await log({ complete: version });
  } finally {
    memory.undo();
    assert.equal(memory.freeze(), 0);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2];
  if (!['--verify', '--probe', '--collect'].includes(mode)) throw Error('Use --verify, --probe or --collect.');
  const study = await setup();
  console.log(study.learn.length, 'learning attempts and up to', study.compare.length, 'matched attempts.', study.version);
  if (mode !== '--verify') {
    assert.equal(process.version, study.plan.node);
    for (const [agent, version] of Object.entries(study.plan.agents)) {
      assert.equal(execFileSync(executable(agent), ['--version'], { encoding: 'utf8', windowsHide: true }).trim(), version);
    }
    await withProjects(async open => {
      await probe(open, study.plan);
      if (mode === '--collect') await collect(study, open);
    });
  }
}
