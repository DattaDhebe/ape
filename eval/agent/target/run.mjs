import { execFileSync } from 'node:child_process';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import assert from 'node:assert/strict';
import { readText, sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { executable } from '../runtime.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { gradeCode } from '../code-grade.mjs';
import { withFixture } from '../native/fixture.mjs';
import { probe } from './probe.mjs';
import { execute } from './transport.mjs';
import { verify, record, reviewForm } from './evidence.mjs';
import { draftTarget } from '../../../profiles/draft-target.mjs';
import { totalWords } from '../../../profiles/total-words.mjs';
import { selectRange } from '../../../profiles/word-budget.mjs';
import length from '../../../docs/length/total.js';

export const source = file => readText(new URL(file, import.meta.url));
const cases = async name => JSON.parse(await source(name + '.json'));

function screen(items, select) {
  const matched = [], missed = [], incorrect = [], extra = [];
  for (const { id, request, bounds, lo, hi } of items) {
    const expected = bounds ?? (lo ? [lo, hi] : null);
    const value = select(request);
    const guess = Array.isArray(value) ? value : value && [value.lo, value.hi];
    if (!expected && guess) extra.push(id);
    if (expected) (same(guess, expected) ? matched : guess ? incorrect : missed).push(id);
  }
  return { eligible: matched.length + missed.length + incorrect.length,
    controls: items.length - matched.length - missed.length - incorrect.length, matched, missed, incorrect, extra };
}

export async function screens() {
  const stages = [];
  for (const [name, panel, select] of [['screen', 'tasks', draftTarget],
    ['validation', 'panel', totalWords], ['blind', 'heldout', length.detect]]) {
    const main = await cases(name), tasks = await cases(panel);
    for (const group of [main, tasks]) {
      assert.equal(new Set(group.map(x => x.id)).size, group.length);
      assert.equal(new Set(group.map(x => x.request)).size, group.length);
    }
    stages.push({ name, panel, audit: screen(main, select), selection: screen(tasks, select),
      previous: screen(main, selectRange), previousSelection: screen(tasks, selectRange) });
  }
  return stages;
}

export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [name, hash] of Object.entries(plan.sources)) {
    if (sha256(await source(name)) !== hash) throw Error('Changed study source ' + name);
  }
  assert.deepEqual(await screens(), plan.screens);
  const items = await cases('heldout');
  assert.equal(items.length, 24);
  assert.equal(items.filter(t => t.lo).length, 9);
  assert.equal(plan.uses, 200);
  assert.equal(plan.repeats, 2);
  for (const [i, t] of items.entries()) {
    assert.equal(t.workload, plan.workloads[Math.min(Math.floor(i / 4), 3)]);
    assert.ok(t.id.startsWith('heldout-' + t.workload + '-') && t.request.trim() && !/[\r\n]/.test(t.request));
    if (t.workload === 'writing') {
      assert.equal(t.rubric.length, 4);
      assert.ok(t.rubric.every(c => c.trim()));
      if (t.lo || t.hi) assert.ok(Number.isInteger(t.lo) && Number.isInteger(t.hi) && t.lo >= 15 && t.hi <= 120 && t.hi - t.lo >= 4);
    } else if (t.workload === 'code') {
      assert.ok(t.request.includes(t.buggy) && t.tests.length === 8);
    } else assert.ok(t.expected);
  }
  const order = [0, 12, 4, 13, 8, 14, 5, 15, 9, 16, 1, 17, 10, 18, 2, 19, 6, 20, 3, 21, 7, 22, 11, 23];
  assert.equal(new Set(order).size, items.length);
  const blocks = [];
  for (const repeat of [1, 2]) {
    const schedule = (repeat === 1 ? order : order.toReversed()).map(i => items[i].id);
    for (const [i, agent] of (repeat === 1 ? ['codex', 'claude'] : ['claude', 'codex']).entries()) {
      const arms = ['baseline', 'short', 'fixed', 'target'];
      for (const arm of i ? arms.reverse() : arms) blocks.push({ agent, arm, repeat, schedule });
    }
  }
  return { plan, planSha256: sha256(raw), items, blocks };
}

async function validateFixtures({ items }) {
  for (const t of items.filter(x => x.workload === 'code')) {
    const tests = t.tests.map(test => ({ ...test, preserveInput: true }));
    assert.ok(await gradeCode(t.reference, tests));
    assert.ok(!await gradeCode(t.buggy, tests));
  }
}

const path = b => join(local, ['target', b.agent, b.arm, b.repeat].join('-') + '.jsonl');
const line = row => JSON.stringify(row) + '\n';
export async function readBlock(study, block) {
  const { planSha256 } = study;
  const { agent, arm, repeat } = block;
  const raw = await readFile(path(block), 'utf8');
  if (!raw.endsWith('\n')) throw Error('Partial ledger.');
  const entries = raw.trimEnd().split('\n').map(JSON.parse);
  if (!same(entries.shift(), { planSha256, agent, arm, repeat })) throw Error('Unexpected header.');
  const rows = block.schedule.map(id => {
    if (!same(entries.shift(), { start: id })) throw Error('Missing task.');
    const calls = [];
    while (entries[0]?.charge) calls.push(entries.shift().charge);
    const row = entries.shift();
    if (row?.id !== id || !['complete', 'exit', 'limit', 'unmetered'].includes(row.status) ||
        typeof row.answer !== 'string' || (row.status !== 'complete' && row.answer !== '') ||
        calls.length !== Number(row.status !== 'unmetered')) throw Error('Invalid trial.');
    return { id, status: row.status, calls, agent, arm, repeat, answer: row.answer };
  });
  if (!same(entries, [{ complete: planSha256 }])) throw Error('Incomplete block.');
  return rows;
}

export const readLedger = async study => (await Promise.all(study.blocks.map(b => readBlock(study, b)))).flat();
function version(plan, agent) {
  const actual = execFileSync(executable(agent), ['--version'], { encoding: 'utf8', windowsHide: true }).trim();
  if (plan.agents[agent] !== actual) throw new Error('Unexpected client version.');
}

// A startup timeout can be retried only before any session in this cache
// segment starts. No missing usage or incomplete session can trigger a retry.
async function cold(plan, work) {
  for (let i = 0; i < 3; i++) {
    let started = false;
    try {
      return await withLocalServer(async endpoint => {
        if (!same(await localModel(plan.runtime.model, endpoint), plan.runtime)) throw new Error('Unexpected runtime.');
        await waitForCold(endpoint);
        started = true;
        return work(endpoint);
      }, { context: plan.context, warm: true });
    } catch (error) {
      if (started || i === 2 || !/timed out|timeout/i.test(error.message + ' ' + error.name)) throw error;
      console.log('Server startup timeout before inference. Retrying with a fresh process.');
    }
  }
}

async function collectBlock(study, block, open, inputs, compare) {
  const { plan, planSha256 } = study;
  const { agent, arm, repeat, schedule } = block;
  version(plan, agent);
  const file = path(block);
  const append = entry => appendFile(file, line(entry));
  let cursor = 0;
  while (cursor < schedule.length) {
    await cold(plan, async endpoint => {
      if (!cursor) await writeFile(file, line({ planSha256, agent, arm, repeat }), { flag: 'wx', mode: 0o600 });
      while (cursor < schedule.length) {
        const id = schedule[cursor++];
        const item = study.items.find(t => t.id === id);
        await append({ start: id });
        const { calls, ...row } = await execute({
          open, endpoint, agent, arm, item, plan, onCharge: charge => append({ charge }),
          firstInput(hash, changed) {
            assert.equal(changed, arm === 'fixed' || arm === 'target' && !!length.detect(item.request));
            if (!hash || compare && inputs.get(id) !== hash) throw new Error('Unmatched first input for ' + id);
            if (!compare) inputs.set(id, hash);
          },
        });
        await append(row);
        if (cursor % 6 === 0 || row.status !== 'complete') console.log(agent, arm, repeat, cursor, row.status);
        if (row.status === 'unmetered') return;
        const state = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(10000) });
        const models = (await state.json()).models;
        if (!state.ok || models?.length !== 1 || models[0].digest !== plan.runtime.digest ||
            models[0].context_length !== plan.context) throw new Error('Model or context changed.');
      }
    });
  }
  await append({ complete: planSha256 });
  await readBlock(study, block);
}

async function collect(study, open) {
  await mkdir(local, { recursive: true });
  let first = 0;
  for (const [i, block] of study.blocks.entries()) {
    try {
      await readBlock(study, block);
      if (i !== first) throw new Error('Gap in collection.');
      first++;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  if (first % 4) throw new Error('Only resume after four matched blocks.');
  for (let i = first; i < study.blocks.length; i += 4) {
    const inputs = new Map();
    for (let j = 0; j < 4; j++) await collectBlock(study, study.blocks[i + j], open, inputs, j > 0);
    console.log('Matched', inputs.size, 'model inputs outside the native role and clean status.');
  }
}

export async function published(study) {
  return verify(study, JSON.parse(await source('evidence.json')));
}

async function evidence(study, action) {
  const file = new URL('evidence.json', import.meta.url);
  if (action === 'verify') {
    const { rows, reviews } = await published(study);
    console.log('Verified', rows.length, 'sessions and', reviews.length, 'anonymous writing reviews.');
    return;
  }
  const ledger = await readLedger(study);
  const forms = [1, 2, 3].map(n => join(local, 'target-review-' + n + '.local.json'));
  const create = { flag: 'wx', mode: 0o600 };
  if (action === 'blind') {
    const original = reviewForm(study, ledger);
    for (const path of forms) await writeFile(path, JSON.stringify(original, null, 2) + '\n', create);
    console.log(original.length, 'distinct writing responses for blinded review.');
    return;
  }
  const votes = await Promise.all(forms.map(async path => JSON.parse(await readText(path))));
  const data = await record(study, ledger, votes);
  if (action === 'replay') {
    assert.deepEqual(JSON.parse(await readText(file)), data);
    console.log('Reproduced all 384 session grades and usage records.');
    return;
  }
  const path = action === 'record' ? file : join(local, 'target-replication.local.json');
  const list = rows => '[\n    ' + rows.map(row => JSON.stringify(row)).join(',\n    ') + '\n  ]';
  const text = '{\n  "planSha256": "' + data.planSha256 + '",\n  "rows": ' + list(data.rows) +
    ',\n  "reviews": ' + list(data.reviews) + '\n}\n';
  assert.deepEqual(JSON.parse(text), data);
  await writeFile(path, text, create);
  console.log(data.rows.length, 'anonymous sessions and', data.reviews.length, 'reviews recorded.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  const action = process.argv[2];
  await validateFixtures(study);
  if (action === 'audit') {
    console.log(study.planSha256, study.items.length, 'tasks', study.blocks.length, 'blocks',
      study.items.length * study.blocks.length, 'sessions, four broken and four fixed functions verified.');
  } else if (action === 'mock' || action === 'collect') {
    if (process.version !== study.plan.node) throw new Error('Unexpected Node version.');
    await withFixture(async open => {
      for (const agent of ['codex', 'claude']) version(study.plan, agent);
      await probe(open, study.plan);
      if (action === 'collect') await collect(study, open);
    });
  } else if (['verify', 'blind', 'record', 'replicate', 'replay'].includes(action)) {
    await evidence(study, action);
  } else throw new Error('Use audit, mock, collect, blind, record, replicate, replay or verify.');
}
