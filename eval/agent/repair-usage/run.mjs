import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { protocol } from '../row-hook/run.mjs';
import { withProjects } from '../row-hook/client.mjs';
import { localModel } from '../route/native.mjs';
import { executable } from '../runtime.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { local } from '../collect.mjs';
import { readText, sha256 } from '../../run.mjs';
import { measure } from './measure.mjs';

const source = name => readText(new URL(name, import.meta.url));
export const ledger = join(local, 'repair-usage.jsonl');

export async function setup() {
  const study = await protocol();
  const plan = JSON.parse(await source('plan.json'));
  assert.deepEqual([plan.rounds, plan.call, plan.limits], [2, 3, [512, 2048]]);
  const first = plan.clients.flatMap(agent => plan.tasks.flatMap(id =>
    plan.limits.map(cap => ({ agent, id, cap }))));
  assert.equal(first.length, 8);
  const schedule = [first, first.toReversed()].flatMap((tasks, i) => tasks.map(t => ({ ...t, round: i + 1 })));
  const version = sha256(JSON.stringify([study.planHash, ...await Promise.all(
    ['plan.json', 'measure.mjs', 'run.mjs'].map(source))]));
  return { ...study, schedule, version };
}

async function collect(study) {
  const { plan, schedule, version, tasks } = study;
  assert.equal(process.version, plan.node);
  for (const agent of Object.keys(plan.agents)) {
    const cli = execFileSync(executable(agent), ['--version'], { encoding: 'utf8', windowsHide: true });
    assert.equal(cli.trim(), plan.agents[agent]);
  }
  await mkdir(local, { recursive: true });
  const line = data => JSON.stringify(data) + '\n';
  const log = data => appendFile(ledger, line(data));
  await writeFile(ledger, line({ version }), { flag: 'wx', mode: 0o600 });
  await withProjects(async open => {
    for (const block of schedule) {
      const { agent, id, cap } = block;
      const item = tasks.find(t => t.id === id);
      let started = false;
      for (let retry = 0; ; retry++) {
        try {
          await withLocalServer(async endpoint => {
            assert.deepEqual(await localModel(plan.runtime.model, endpoint), plan.runtime);
            await waitForCold(endpoint);
            started = true;
            await log({ started: block });
            const row = await measure({ agent, cap, item, plan, endpoint, open, log });
            assert.match(row.first, /^[0-9a-f]{64}$/);
            await log({ row });
            console.log(agent, id, 'round', block.round, 'cap', cap, row.status,
              row.missing ?? 'metered', 'third output', row.calls[2]?.output ?? 'unknown', 'pass', +row.passed);
          }, { context: plan.context, warm: true });
          break;
        } catch (error) {
          if (started || retry >= 3 || !error.message.startsWith('Timed out waiting for ')) throw error;
        }
      }
    }
  });
  await log({ complete: version });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await setup();
  if (process.argv[2] === '--verify') console.log(study.schedule.length, 'isolated repair sessions planned.', study.version);
  else if (process.argv[2] === '--collect') await collect(study);
  else throw Error('Choose --verify or --collect.');
}
