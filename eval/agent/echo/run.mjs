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
import policy from '../../../docs/echo/policy.js';
import { runSequence } from '../../../profiles/echo.mjs';
import { summarize } from './report.mjs';
import { checkOpening, probe } from './probe.mjs';
import { form, record } from './score.mjs';

export const source = path => readText(new URL(path, import.meta.url));
const dir = join(local, 'echo');
const line = row => JSON.stringify(row) + '\n';
const create = { flag: 'wx', mode: 0o600 };

export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [path, hash] of Object.entries(plan.sources)) {
    assert.equal(sha256(await source(path)), hash, 'Changed study source ' + path);
  }
  const indexed = (await Promise.all(['repairs-a', 'repairs-b', 'mixed']
    .map(async name => JSON.parse(await source(name + '.json'))))).flat();
  const items = [];
  const controls = JSON.parse(await source('controls.json'));
  for (const [i, language] of ['en', 'es', 'fr'].entries()) {
    assert.equal(controls.filter(t => t.language === language).length, 8);
    for (const [j, workload] of ['code', 'extraction', 'code', 'classification', 'code', 'writing', 'code'].entries()) {
      const number = i + 1 + (workload === 'code' ? j / 2 * 3 : 0);
      const task = indexed.find(t => t.id === workload + '-' + String(number).padStart(2, '0'));
      assert.ok(task && task.workload === workload && task.language === language);
      items.push(task);
    }
  }
  assert.equal(indexed.length, 21);
  assert.equal(controls.length, 24);
  assert.ok(controls.every(t => typeof t.answer === 'string' && t.answer.trim()));
  assert.equal(new Set([...items, ...controls].map(t => t.request)).size, 45);
  const screen = {
    eligible: items.filter(t => policy.eligible(t.request)).length,
    wrong: items.filter(t => policy.eligible(t.request) && t.workload !== 'code').length,
    falseSelections: controls.filter(t => policy.copied(t.request, t.answer)).length,
  };
  const blocks = [];
  for (const repeat of [1, 2]) {
    const schedule = repeat === 1 ? items : [...items].reverse();
    for (const [i, agent] of (repeat === 1 ? ['codex','claude'] : ['claude','codex']).entries()) {
      for (const arm of (i ? ['feedback','repeat','stock'] : ['stock','repeat','feedback'])) {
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
    const calls = [];
    do {
      const { charge } = rows.shift();
      const { runtime, call, input, output, cacheRead, cacheWrite, extraCost, answer } = charge;
      const feedback = calls.length === 1 && arm === 'feedback';
      assert.deepEqual(runtime, plan.runtime);
      // The transport only fingerprints a guide when the final block is the request.
      // checkOpening compares the complete packets in both layouts before inference.
      assert.ok(call.compact === feedback && call.tools === plan.tools[agent] &&
        call.guide === (feedback ? null : plan.guide) && !call.topic &&
        (call.developerParts ?? 0) === (agent === 'codex' ? 3 : 0));
      assert.ok(extraCost === 0 && !cacheWrite && input + output + cacheRead < plan.context && input + cacheRead > 0 &&
        output > 0 && [input, output, cacheRead, cacheWrite].every(k => Number.isSafeInteger(k) && k >= 0));
      if (!result.length && !calls.length) assert.equal(cacheRead, 0);
      calls.push({ input, output, cacheRead, cacheWrite, extraCost, answer, echo: policy.copied(request, answer) });
    } while (calls.length === 1 && arm !== 'stock' && calls[0].echo);
    assert.deepEqual(rows.shift(), { done: id, count: calls.length });
    result.push({ agent, arm, repeat, id, calls });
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
  assert.equal(existing % 3, 0, 'Incomplete triple. Preserve the records.');
  const keys = new Map();
  for (let i = existing; i < blocks.length; i++) {
    const b = blocks[i];
    const { agent, arm, repeat } = b;
    const append = row => appendFile(file(b), line(row));
    if (!(i % 3)) keys.clear();
    await cold(plan, async endpoint => {
      await writeFile(file(b), line(header(study, b)), create);
      for (const { id, request } of b.schedule) {
        await append({ start: id });
        const { results } = await runSequence({ agent, request, endpoint, cwd, slot, version: plan.agents[agent] },
          arm, {
            open(turn, run, retry) {
              if (i % 3 || retry) assert.ok(keys.has(id));
              checkOpening(turn, run, retry && arm === 'feedback', keys.get(id));
              keys.set(id, run.key);
            },
            charge: charge => append({ charge }),
          });
        const state = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(8000) });
        const models = (await state.json()).models;
        assert.ok(state.ok && models.length === 1 && models[0].digest === plan.runtime.digest &&
          models[0].context_length === plan.context);
        await append({ done: id, count: results.length });
        console.log(agent, repeat, arm, id, results.length, 'metered');
      }
      await append({ complete: study.hash });
      await readBlock(study, b);
    });
  }
}

export async function published() {
  const study = await protocol();
  const data = JSON.parse(await source('evidence.json'));
  const { results, qualified } = summarize(study, data);
  return { study, results, qualified, data };
}

async function main(action) {
  const study = await protocol();
  console.log(study.hash, study.screen);
  if (action === 'verify') {
    const { qualified, results } = await published();
    console.log('Qualified', qualified);
    for (const r of results.filter(t => t.round === 'all' && t.language === 'all')) {
      console.log(r.agent, r.workload, Object.values(r.arms).map(a => [a.first, a.success, a.retries]),
        r.comparisons.feedbackVsStock.savings, r.comparisons.feedbackVsRepeat.savings);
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
    console.error('Study stopped. Keep private records.', error.code ?? error.name, error.stack?.split('\n').find(t => t.includes('echo/')));
    process.exitCode = 1;
  });
}
