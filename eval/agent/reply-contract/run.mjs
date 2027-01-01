import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { local } from '../collect.mjs';
import { withLocalServer } from '../records/recover.mjs';
import { waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { version } from '../route/client.mjs';
import { arms, clients, grade, protocol } from './panel.mjs';
import { environment, project } from './project.mjs';
import { attempt } from './native.mjs';

export const folder = join(local, 'reply-contract');
const ledger = b => join(folder, [b.agent, b.round, b.arm].join('-') + '.jsonl');
const header = (study, b) => ({ version: study.version, agent: b.agent, round: b.round, arm: b.arm });
const end = study => ({ complete: study.version });

export function matched(group) {
  const openings = arms.map(arm => group.find(r => r.arm === arm)?.opening);
  return group.length === 4 && openings.every(Boolean) && new Set(openings).size === 3 &&
    openings[0] === openings[1] && group.every(r => r.paired === openings[0]);
}

async function probe(env, study) {
  const request = 'What is the next whole number after 34?';
  for (const agent of clients) {
    const group = [];
    for (const arm of arms) {
      await project(env, study, arm, async () => {
        const seen = await attempt(env, study, { agent, arm }, request);
        group.push({ arm, ...seen });
      });
    }
    assert.ok(matched(group), 'Changed inputs beyond the guide.');
    console.log(agent, 'fresh setup, matched packets and undo verified');
  }
}

export function parseBlock(study, block, content) {
  const data = content.trim().split('\n').map(s => JSON.parse(s));
  assert.deepEqual(data.shift(), header(study, block));
  assert.deepEqual(data.pop(), end(study), 'Incomplete block. Never replay a started session.');
  const { agent, round, arm } = block;
  const results = [];
  for (const { id, workload, language } of block.order) {
    assert.deepEqual(data.shift(), { started: id });
    const { dispatch, opening, paired } = data.shift();
    assert.equal(dispatch, 1);
    for (const hash of [opening, paired]) assert.match(hash, /^[a-f0-9]{64}$/);
    const { charge, failure } = data.shift();
    const { status, answer, kind, passed, working } = data.shift().row;
    assert.ok(charge ? !failure && status !== 'unmetered' : failure && status === 'unmetered');
    assert.ok(typeof answer === 'string' && !!answer.trim() === (status === 'complete' && workload === 'writing'));
    results.push({ agent, arm, round, id, workload, language, status, calls: charge ? [charge] : [],
      answer, kind, passed, working, opening, paired });
  }
  assert.equal(data.length, 0);
  return results;
}

export async function readTrials(study) {
  const rows = [];
  for (const block of study.blocks) rows.push(...parseBlock(study, block, await readFile(ledger(block), 'utf8')));
  return rows.map(({ opening, paired, ...row }) => ({ ...row, matched: matched(rows.filter(other =>
    other.agent === row.agent && other.round === row.round && other.id === row.id)) }));
}

async function collect(env, study, b) {
  const file = ledger(b);
  const previous = await readFile(file, 'utf8').catch(err => { if (err.code !== 'ENOENT') throw err; });
  if (previous !== undefined) return parseBlock(study, b, previous);
  const { runtime, context } = study.plan;
  const log = (value, flag = 'a') => writeFile(file, JSON.stringify(value) + '\n', { flag, mode: 0o600, flush: true });
  await project(env, study, b.arm, () => withLocalServer(async endpoint => {
    assert.deepEqual(await localModel(runtime.model, endpoint), runtime);
    await waitForCold(endpoint);
    await log(header(study, b), 'wx');
    for (const task of b.order) {
      await log({ started: task.id });
      const { status, answer } = await attempt(env, study, b, task.request, endpoint, log);
      const score = status === 'complete' ? await grade(task, answer) : { kind: 'failed', working: false, passed: false };
      await log({ row: { status, ...score, answer: task.workload === 'writing' ? answer : '' } });
    }
  }, { context, warm: true }));
  await log(end(study));
  return parseBlock(study, b, await readFile(file, 'utf8'));
}

async function run(mode) {
  assert.ok(['--collect', '--probe', '--verify'].includes(mode));
  const study = await protocol();
  console.log(study.tasks.length, 'cases,', study.blocks.length, 'blocks verified');
  if (mode === '--verify') return;
  assert.equal(process.version, study.plan.node);
  for (const agent of clients) version(study, agent);
  await environment(study, async env => {
    await probe(env, study);
    if (mode === '--probe') return;
    await mkdir(folder, { mode: 0o700, recursive: true });
    for (const block of study.blocks) {
      const rows = await collect(env, study, block);
      console.log(block.round, block.agent, block.arm, rows.length, 'attempts,',
        rows.filter(r => r.calls.length).length, 'metered,', rows.filter(r => r.status === 'complete').length, 'delivered');
    }
    const rows = await readTrials(study);
    console.log(rows.filter(r => r.matched).length, 'of', rows.length, 'matched.');
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await run(process.argv[2]);
}
