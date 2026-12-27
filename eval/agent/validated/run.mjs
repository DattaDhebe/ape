import assert from 'node:assert/strict';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { localModel } from '../route/native.mjs';
import { waitForCold, withLocalServer } from '../context/cold.mjs';
import { gradeCode } from '../code-grade.mjs';
import { withSetup } from '../projected/setup.mjs';
import { withHomeSlot } from '../../../profiles/home.mjs';
import { choose, checkedTurn, inspectReply } from '../../../profiles/validated.mjs';
import { checkOpening, probe } from './probe.mjs';
import { form, record, verify } from './score.mjs';

export const source = path => readText(new URL(path, import.meta.url));
const dir = join(local, 'validated');
const line = row => JSON.stringify(row) + '\n';
const create = { flag: 'wx', mode: 0o600 };

export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [path, hash] of Object.entries(plan.sources)) {
    assert.equal(sha256(await source(path)), hash, 'Changed study source ' + path);
  }
  const indexed = [...JSON.parse(await source('a.json')), ...JSON.parse(await source('b.json'))];
  const items = [];
  for (const [i, language] of ['en','es','fr','en'].entries()) {
    for (let j = 0; j < 4; j++) {
      const workload = plan.workloads[(i + j) % 4];
      const task = indexed.find(t => t.id === workload + '-0' + (i + 1));
      assert.ok(task && task.workload === workload && task.language === language);
      items.push(task);
    }
  }
  const controls = JSON.parse(await source('controls.json'));
  assert.equal(indexed.length, 16);
  assert.equal(controls.length, 24);
  for (const lang of ['en','es','fr']) assert.equal(controls.filter(t => t.language === lang).length, 8);
  assert.equal(new Set([...items, ...controls].map(t => t.request)).size, 40);
  const screen = {
    selected: items.filter(t => choose(t.request)).length,
    wrong: items.filter(t => choose(t.request) && choose(t.request).topic !== t.workload).length,
    falseSelections: controls.filter(t => choose(t.request)).length,
  };
  const blocks = [];
  for (const repeat of [1, 2]) {
    const schedule = repeat === 1 ? items : [...items].reverse();
    for (const [i, agent] of (repeat === 1 ? ['codex','claude'] : ['claude','codex']).entries()) {
      for (const arm of (i ? ['optimized','baseline'] : ['baseline','optimized'])) {
        blocks.push({ agent, arm, repeat, schedule });
      }
    }
  }
  return { plan, hash: sha256(raw), items, controls, screen, blocks };
}

async function audit({ items }) {
  for (const item of items.filter(t => t.workload === 'code')) {
    const start = item.request.lastIndexOf('\nfunction solve(');
    assert.ok(start >= 0 && item.tests.length === 8 && item.tests.every(t => t.preserveInput));
    assert.ok(!await gradeCode(item.request.slice(start), item.tests));
    assert.ok(await gradeCode(item.reference, item.tests));
  }
}

const file = b => join(dir, [b.agent, b.repeat, b.arm].join('-') + '.jsonl');
const header = (s, b) => ({ hash: s.hash, agent: b.agent, arm: b.arm, repeat: b.repeat });

export async function readBlock(study, b) {
  const text = await readFile(file(b), 'utf8');
  assert.ok(text.endsWith('\n'));
  const rows = text.trimEnd().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(rows.shift(), header(study, b));
  const { plan } = study;
  const { agent, arm, repeat } = b;
  const result = [];
  for (const { id, request } of b.schedule) {
    assert.deepEqual(rows.shift(), { start: id });
    const choice = arm === 'optimized' ? choose(request) : null;
    const calls = [];
    let retry;
    do {
      const { charge } = rows.shift();
      const { runtime, call, input, output, cacheRead, cacheWrite, extraCost, answer } = charge;
      const active = !calls.length && choice;
      assert.deepEqual(runtime, plan.runtime);
      assert.ok(call.compact === !!active && call.tools === plan.tools[agent] &&
        call.guide === plan.guide && !call.topic && (call.developerParts ?? 0) === (agent === 'codex' ? 3 : 0));
      assert.ok(!extraCost && !cacheWrite && input + output + cacheRead < plan.context && input + cacheRead > 0 &&
        output > 0 && [input, output, cacheRead, cacheWrite].every(k => Number.isSafeInteger(k) && k >= 0));
      if (!result.length && !calls.length) assert.equal(cacheRead, 0);
      const check = inspectReply(request, answer, active);
      calls.push({ input, output, cacheRead, cacheWrite, extraCost, answer, delivered: check.text });
      retry = check.retry;
    } while (retry);
    const selected = choice?.topic ?? null;
    assert.deepEqual(rows.shift(), { done: id, selected, count: calls.length });
    result.push({ agent, arm, repeat, id, selected, calls });
  }
  assert.deepEqual(rows, [{ complete: study.hash }]);
  return result;
}

// A new single-slot server per block. Reuse is possible within a block.
// Restart only if no task in this block has been attempted.
async function cold(plan, work) {
  for (let i = 0; ; i++) {
    let started = false;
    try {
      return await withLocalServer(async endpoint => {
        assert.deepEqual(await localModel(plan.runtime.model, endpoint), plan.runtime);
        await waitForCold(endpoint);
        started = true;
        return work(endpoint);
      }, { context: plan.context, warm: true });
    } catch (error) {
      if (started || i >= 2 || !/timeout|timed out/i.test(error.name + error.message)) throw error;
    }
  }
}

async function collect(study, cwd, slot) {
  const { blocks, plan } = study;
  await mkdir(dir, { recursive: true, mode: 0o700 });
  let existing = 0;
  for (const [i, b] of blocks.entries()) {
    try {
      await readBlock(study, b);
      assert.equal(existing++, i);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  assert.equal(existing % 2, 0, 'Incomplete pair. Preserve the records.');
  const keys = new Map();
  for (let i = existing; i < blocks.length; i++) {
    const b = blocks[i];
    const { agent, arm, repeat } = b;
    const append = row => appendFile(file(b), line(row));
    if (!(i % 2)) keys.clear();
    await cold(plan, async endpoint => {
      await writeFile(file(b), line(header(study, b)), create);
      for (const { id, request } of b.schedule) {
        await append({ start: id });
        let index = 0;
        const active = arm === 'optimized';
        const answer = await checkedTurn({ agent, request, endpoint, cwd, slot, version: plan.agents[agent] }, active, {
          open(turn, run) {
            const selected = active && !index ? choose(request) : null;
            if (i % 2 || index) assert.ok(keys.has(id));
            checkOpening(turn, run, selected, keys.get(id));
            keys.set(id, run.key);
            index++;
          },
          charge: charge => append({ charge }),
        });
        assert.equal(answer.calls.length, index);
        const state = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(8000) });
        const models = (await state.json()).models;
        assert.ok(state.ok && models.length === 1 && models[0].digest === plan.runtime.digest &&
          models[0].context_length === plan.context);
        await append({ done: id, selected: answer.selected, count: index });
        console.log(agent, repeat, arm, id, index, 'metered');
      }
      await append({ complete: study.hash });
      await readBlock(study, b);
    });
  }
}

export async function published() {
  const study = await protocol();
  const data = JSON.parse(await source('evidence.json'));
  const results = verify(study, data);
  const qualified = Object.fromEntries(Object.keys(study.plan.agents).map(agent => [agent,
    !study.screen.falseSelections && !study.screen.wrong &&
    results.some(r => r.agent === agent && r.workload === 'all' && r.repeat === 'all' && r.meetsTarget)]));
  return { study, results, qualified, data };
}

async function main(action) {
  const study = await protocol();
  console.log(study.hash, study.screen);
  if (action === 'verify') {
    const { qualified, results } = await published();
    console.log('Qualified', qualified);
    for (const r of results.filter(t => t.repeat === 'all')) {
      const { agent, workload, baseline: a, optimized: b } = r;
      console.log(agent, workload, 'first', a.first, b.first, 'eventual', a.success, b.success,
        'calls', a.calls, b.calls, 'savings', r.savings, 'full', r.fullSavings);
    }
    return;
  }
  await audit(study);
  if (action === 'audit') return;
  if (action === 'mock' || action === 'collect') {
    assert.equal(process.version, study.plan.node);
    return withSetup(cwd => withHomeSlot(async slot => {
      await probe(study.plan, cwd, slot);
      if (action === 'collect') await collect(study, cwd, slot);
    }));
  }
  assert.ok(['blind','record','replay'].includes(action));
  const ledger = (await Promise.all(study.blocks.map(b => readBlock(study, b)))).flat();
  const paths = [1, 2, 3].map(i => join(dir, 'review-' + i + '.local.json'));
  if (action === 'blind') {
    const panel = form(study, ledger);
    for (const path of paths) await writeFile(path, JSON.stringify(panel, null, 2) + '\n', create);
    console.log(panel.length, 'distinct assignments.');
    return;
  }
  const votes = await Promise.all(paths.map(async path => JSON.parse(await readFile(path, 'utf8'))));
  const data = await record(study, ledger, votes);
  if (action === 'replay') {
    assert.deepEqual(data, JSON.parse(await source('evidence.json')));
    console.log('Matched all charges, checked deliveries and grades.');
  } else {
    const array = rows => '[\n    ' + rows.map(row => JSON.stringify(row)).join(',\n    ') + '\n  ]';
    const json = '{\n  "hash": "' + data.hash + '",\n  "rows": ' + array(data.rows) +
      ',\n  "reviews": ' + array(data.reviews) + '\n}\n';
    await writeFile(new URL('evidence.json', import.meta.url), json, create);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2]).catch(error => {
    console.error('Study stopped. Keep private records.', error.code ?? error.name, error.stack?.split('\n').find(t => t.includes('validated/')));
    process.exitCode = 1;
  });
}
