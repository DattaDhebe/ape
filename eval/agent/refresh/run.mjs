import assert from 'node:assert/strict';
import { mkdir, appendFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { checkUsage } from '../recurring/protocol.mjs';
import { approve, reset, dispatch, protocol, verify } from './panel.mjs';
import { environment, native, zero } from './native.mjs';

export const folder = join(local, 'refresh');
const line = row => JSON.stringify(row) + '\n';
const tag = ({ agent, scenario, round, arm }) => [agent, scenario, round, arm].join('-');
const path = b => join(folder, tag(b) + '.jsonl');
const start = t => ({ started: t.id, request: sha256(t.request) });
const unknown = Object.fromEntries(Object.keys(zero).map(k => [k, null]));

export async function read(study, b) {
  const lines = (await readFile(path(b), 'utf8')).trim().split('\n').map(s => JSON.parse(s));
  assert.deepEqual(lines.shift(), { plan: study.planHash, block: tag(b) });
  assert.deepEqual(lines.pop(), { done: study.planHash }, 'Incomplete block. Do not repeat a started task.');
  const items = [];
  for (const { tasks } of b.projects) for (const task of tasks) {
    assert.deepEqual(lines.shift(), start(task));
    const row = lines.shift();
    assert.equal(row.id, task.id);
    assert.equal(typeof row.answer, 'string');
    assert.equal(row.status === 'local', b.arm === 'local' && task.direct);
    if (row.status === 'local' || row.status === 'unknown') {
      const expected = row.status === 'local' ? zero : unknown;
      for (const [k, v] of Object.entries(expected)) assert.equal(row[k], v);
      assert.equal(row.opening, null);
    } else {
      assert.ok(row.status === 'client' || (b.agent === 'codex' && ['verified', 'metered-exit'].includes(row.status)));
      assert.match(row.opening, /^[0-9a-f]{64}$/);
      checkUsage(row);
    }
    if (['unknown', 'metered-exit'].includes(row.status)) assert.equal(row.answer, '');
    items.push({ task, row, block: b });
  }
  assert.equal(lines.length, 0);
  return items;
}

async function collect(env, study, b) {
  const add = value => appendFile(path(b), line(value));
  await reset(env.cwd, study.entries);
  await native(env, b, async ask => {
    await writeFile(path(b), line({ plan: study.planHash, block: tag(b) }), { mode: 0o600, flag: 'wx' });
    let position = 0;
    for (const { project, tasks } of b.projects) {
      const query = b.arm === 'local' ? await approve(env.cwd, project) : null;
      try {
        for (const task of tasks) {
          await add(start(task));
          const answer = await dispatch(env.cwd, query, task);
          let result;
          if (answer !== undefined) result = { answer, opening: null, status: 'local', ...zero };
          else {
            try { result = await ask(task.request); }
            catch (error) {
              // Never retry an attempted task or turn missing usage into a saving.
              if (!/^(codex|claude) failed \(|^(Incomplete |Missing usage or result)/.test(error.message)) throw error;
              result = { answer: '', opening: null, status: 'unknown', ...unknown };
            }
          }
          await add({ id: task.id, ...result });
          console.log(tag(b), ++position, task.id, result.status, result.input, result.cacheRead, result.output);
        }
      } finally { query?.close(); }
    }
    await add({ done: study.planHash });
  });
  await read(study, b);
}

async function main(action) {
  const study = await protocol();
  console.log(study.planHash, study.blocks.length, 'blocks', await verify(study));
  if (action === '--verify') return;
  if (action !== '--collect') throw Error('Use --verify or --collect.');
  assert.equal(process.version, study.plan.node);
  await mkdir(folder, { recursive: true, mode: 0o700 });
  await environment(study.plan, async env => {
    for (const b of study.blocks) {
      try {
        await read(study, b);
        console.log('Preserved', tag(b));
      } catch (err) {
        if (err.code !== 'ENOENT') throw err;
        await collect(env, study, b);
      }
    }
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main(process.argv[2]);
