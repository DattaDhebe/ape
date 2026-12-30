import assert from 'node:assert/strict';
import { mkdir, writeFile, appendFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { local } from '../collect.mjs';
import { units } from '../recurring/protocol.mjs';
import { usage } from '../refresh/native.mjs';
import { environment } from '../return-code/native.mjs';
import { primary, extra, protocol, practice, label } from './panel.mjs';
import { measure } from './measure.mjs';

const dir = join(local, 'test-state');
const filename = b => join(dir, label(b) + '.jsonl');
const line = row => JSON.stringify(row) + '\n';
const missing = Object.fromEntries(units.map(k => [k, null]));

async function block(study, b) {
  const records = (await readFile(filename(b), 'utf8')).trimEnd().split('\n').map(s => JSON.parse(s));
  assert.deepEqual(records.shift(), { study: study.planHash, start: label(b) });
  assert.deepEqual(records.pop(), { done: label(b) }, 'Partial block. Never repeat a started session.');
  const rows = b.order.map(t => {
    assert.deepEqual(records.shift(), { start: t.id });
    const row = records.shift();
    assert.ok(row.id === t.id && row.arm === b.arm && row.agent === b.agent && row.round === b.round);
    return row;
  });
  assert.equal(records.length, 0);
  return rows;
}

async function collect(study, env, b) {
  const add = row => appendFile(filename(b), line(row));
  await measure(study, env, b, async ask => {
    await writeFile(filename(b), line({ study: study.planHash, start: label(b) }), { flag: 'wx', mode: 0o600 });
    for (const t of b.order) {
      await add({ start: t.id });
      let r;
      try { r = await ask(t); }
      catch (error) {
        if (!/^(codex|claude) failed \(|^(Incomplete |Missing usage or result)/.test(error.message)) throw error;
        r = { status: 'unknown', answer: '', ...missing };
      }
      const passed = ['client', 'verified'].includes(r.status) && r.answer.trim().replaceAll('\r\n', '\n') === t.reference;
      await add({ agent: b.agent, round: b.round, arm: b.arm, id: t.id, status: r.status,
        changed: b.arm === 'compact' && t.changed, passed, settings: r.settings, opening: r.opening, ...usage(r) });
      console.log(label(b), t.id, r.status, r.input, r.cacheRead, r.output, +passed);
    }
    await add({ done: label(b) });
  });
}

export async function publicRows(study) {
  const rows = (await Promise.all(study.blocks.map(b => block(study, b)))).flat();
  return rows.map(({ settings, opening, ...row }) => {
    const group = rows.filter(r => r.id === row.id && r.round === row.round && r.agent === row.agent);
    const guides = group.filter(r => r.arm !== 'original');
    const matched = group.length === 3 && /^[0-9a-f]{64}$/.test(settings) && group.every(r => r.settings === settings) &&
      (!primary.includes(row.agent) || !!guides[0].opening && guides[0].opening === guides[1].opening);
    return { ...row, matched };
  });
}

async function main(action, cohort) {
  const agents = cohort === 'primary' ? primary : cohort === 'extra' ? extra : null;
  assert.ok(agents && ['--verify', '--mock', '--collect'].includes(action));
  const study = await protocol(agents);
  console.log(study.planHash, 'selected', study.tasks.filter(t => t.changed).length,
    'unsafe without phrase check', study.unsafe, 'with check', study.boundUnsafe);
  if (action === '--verify') return;
  const prepare = cohort === 'primary' ? fn => environment(study, fn) : fn => fn(null);
  if (action === '--mock') {
    return prepare(async env => {
      for (const agent of agents) {
        const keys = new Set();
        for (const b of study.blocks.filter(b => b.round === 1 && b.agent === agent)) {
          await measure(study, env, b, async ask => {
            const { settings } = await ask(practice);
            assert.match(settings, /^[0-9a-f]{64}$/);
            keys.add(settings);
          }, true);
        }
        assert.equal(keys.size, 1);
        console.log(agent, 'three fresh setups verified');
      }
    });
  }
  assert.equal(study.plan.node, process.version);
  await mkdir(dir, { recursive: true });
  await prepare(async env => {
    for (const b of study.blocks) {
      try { await block(study, b); }
      catch (error) {
        if (error.code !== 'ENOENT') throw error;
        await collect(study, env, b);
        await block(study, b);
      }
    }
  });
  const rows = await publicRows(study);
  console.log(rows.length, 'attempts,', rows.filter(t => !t.matched).length, 'unmatched');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main(...process.argv.slice(2));
