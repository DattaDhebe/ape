import assert from 'node:assert/strict';
import { mkdir, appendFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { local } from '../collect.mjs';
import { usage } from '../refresh/native.mjs';
import { checkUsage, units } from '../recurring/protocol.mjs';
import { environment, native, practice } from './native.mjs';
import { protocol, screen, grade } from './panel.mjs';

const dir = join(local, 'return-code');
const label = b => [b.agent, b.round, b.arm].join('-');
const path = b => join(dir, label(b) + '.jsonl');
const header = (study, b) => ({ study: study.planHash, block: label(b) });
const line = record => JSON.stringify(record) + '\n';
const missing = { status: 'unknown', opening: null, settings: null,
  ...Object.fromEntries(units.map(k => [k, null])), answer: '' };

async function read(study, b) {
  const lines = (await readFile(path(b), 'utf8')).trimEnd().split('\n').map(s => JSON.parse(s));
  assert.deepEqual(lines.shift(), header(study, b));
  assert.deepEqual(lines.pop(), { done: study.planHash }, 'Incomplete block. Never rerun a started trial.');
  const list = [];
  for (const task of b.order) {
    assert.deepEqual(lines.shift(), { started: task.id });
    const row = lines.shift();
    assert.equal(row.id, task.id);
    assert.equal(typeof row.answer, 'string');
    if (row.status === 'unknown') assert.deepEqual(row, { id: task.id, ...missing });
    else {
      assert.ok(row.status === 'client' || b.agent === 'codex' && ['verified', 'metered-exit'].includes(row.status));
      if (row.status === 'metered-exit') assert.equal(row.answer, '');
      assert.match(row.opening, /^[0-9a-f]{64}$/);
      assert.match(row.settings, /^[0-9a-f]{64}$/);
      checkUsage(row);
    }
    list.push({ task, row, b });
  }
  assert.equal(lines.length, 0);
  return list;
}

async function collect(env, study, b) {
  const add = value => appendFile(path(b), line(value));
  await native(env, study, b, async ask => {
    await writeFile(path(b), line(header(study, b)), { flag: 'wx', mode: 0o600 });
    for (const { id, request } of b.order) {
      await add({ started: id });
      let row;
      try { row = await ask(request); }
      catch (e) {
        if (!/^(codex|claude) failed \(|^(Incomplete |Missing usage or result)/.test(e.message)) throw e;
        row = missing;
      }
      await add({ id, ...row });
      console.log(label(b), id, row.status, row.input, row.cacheRead, row.output);
    }
    await add({ done: study.planHash });
  });
  await read(study, b);
}

async function score(study) {
  const all = [];
  for (const b of study.blocks) all.push(...await read(study, b));
  const key = ({ b, task }) => [b.agent, b.round, task.id].join('/');
  const groups = Map.groupBy(all, key);
  const rows = [];
  for (const item of all) {
    const { b: { agent, round, arm }, task, row } = item;
    const group = groups.get(key(item));
    const openings = group.filter(p => p.b.arm !== 'installed').map(p => p.row.opening);
    const matched = group.every(p => p.row.settings && p.row.settings === row.settings) &&
      openings.length === 2 && openings[0] === openings[1];
    rows.push({ agent, round, arm, id: task.id, status: row.status, matched,
      ...usage(row), ...await grade(task, row.answer) });
  }
  await writeFile(join(dir, 'scores.json'), JSON.stringify(rows) + '\n', { mode: 0o600, flag: 'wx' });
  console.log(rows.length, 'recorded calls,', rows.filter(t => !t.matched).length, 'unmatched rows');
}

async function main(action) {
  const study = await protocol();
  if (action === '--grade') return score(study);
  if (action === '--mock') return practice(study);
  const check = await screen(study);
  console.log(study.planHash, check);
  if (action === '--verify') return;
  if (action !== '--collect') throw Error('Use --verify, --mock, --collect or --grade.');
  assert.equal(process.version, study.plan.node);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await environment(study, async env => {
    for (const b of study.blocks) {
      try {
        await read(study, b);
        console.log('Preserved', label(b));
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
        await collect(env, study, b);
      }
    }
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main(process.argv[2]);
