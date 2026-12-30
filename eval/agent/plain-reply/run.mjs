import assert from 'node:assert/strict';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { local } from '../collect.mjs';
import { units } from '../recurring/protocol.mjs';
import { usage } from '../refresh/native.mjs';
import { environment, native, practice } from '../return-code/native.mjs';
import { validate } from '../return-code/score.mjs';
import { protocol, grade, screen } from './panel.mjs';

const dir = join(local, 'plain-reply');
const name = b => [b.agent, b.round, b.arm].join('-');
const path = b => join(dir, name(b) + '.jsonl');
const line = data => JSON.stringify(data) + '\n';
const missing = { status: 'unknown', settings: null, opening: null, answer: '',
  ...Object.fromEntries(units.map(k => [k, null])) };

async function block(study, b) {
  const lines = (await readFile(path(b), 'utf8')).trimEnd().split('\n').map(s => JSON.parse(s));
  assert.deepEqual(lines.shift(), { started: name(b), study: study.planHash });
  assert.deepEqual(lines.pop(), { done: study.planHash }, 'Never repeat a started block.');
  const rows = [];
  for (const t of b.order) {
    assert.deepEqual(lines.shift(), { id: t.id });
    const record = lines.shift();
    assert.equal(record.id, t.id);
    if (record.status !== 'unknown') {
      assert.match(record.settings, /^[a-f0-9]{64}$/);
      assert.match(record.opening, /^[a-f0-9]{64}$/);
    }
    rows.push(record);
  }
  assert.equal(lines.length, 0);
  return rows;
}

async function measure(study, env, b) {
  const add = value => appendFile(path(b), line(value));
  await native(env, study, b, async ask => {
    await writeFile(path(b), line({ started: name(b), study: study.planHash }), { flag: 'wx', mode: 0o600 });
    for (const task of b.order) {
      const { id } = task;
      await add({ id });
      let result;
      try { result = await ask(task.request); }
      catch (e) {
        if (!/^(codex|claude) failed \(|^(Incomplete |Missing usage or result)/.test(e.message)) throw e;
        result = missing;
      }
      // Grade locally without persisting any delivered or raw code.
      const { status, settings, opening } = result;
      await add({ agent: b.agent, round: b.round, arm: b.arm, id, status, settings, opening,
        ...usage(result), ...await grade(task, result.answer) });
      console.log(name(b), id, status, result.input, result.cacheRead, result.output);
    }
    await add({ done: study.planHash });
  });
}

async function main(action) {
  const study = await protocol();
  const gate = await screen(study);
  console.log(study.planHash, gate);
  if (action === '--verify') return;
  if (action === '--mock') return practice(study);
  if (action !== '--collect') throw Error('Use --verify, --mock or --collect.');
  assert.ok(gate.eligible, 'Screen failed. Do not run inference.');
  assert.equal(process.version, study.plan.node);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const records = [];
  await environment(study, async env => {
    for (const b of study.blocks) {
      try { records.push(...await block(study, b)); }
      catch (error) {
        if (error.code !== 'ENOENT') throw error;
        await measure(study, env, b);
        records.push(...await block(study, b));
      }
    }
  });
  const key = r => [r.agent, r.round, r.id].join('/');
  const groups = Map.groupBy(records, key);
  const rows = records.map(({ settings, opening, ...row }) => {
    const group = groups.get(key(row));
    const before = group.filter(t => t.arm !== 'installed');
    const matched = group.every(t => t.settings && t.settings === settings) && before[0].opening === before[1].opening;
    return { ...row, matched };
  });
  validate(study, rows);
  await writeFile(join(dir, 'scores.json'), line(rows), { mode: 0o600, flag: 'wx' });
  console.log(rows.length, 'attempts,', rows.filter(t => !t.matched).length, 'unmatched');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main(process.argv[2]);
