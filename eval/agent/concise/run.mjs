import { execFileSync } from 'node:child_process';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { readText, sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { executable } from '../runtime.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { gradeCode } from '../code-grade.mjs';
import { withFixture } from '../native/fixture.mjs';
import { checkStable } from './probe.mjs';
import { execute } from './transport.mjs';
import { unwrap } from '../../../profiles/concise.mjs';
import { verify, record, reviewForm } from './score.mjs';
import assert from 'node:assert/strict';

export { local };
export const source = file => readText(new URL(file, import.meta.url));

export async function screen() {
  const controls = JSON.parse(await source('screen.json'));
  const positives = controls.filter(t => t.expected !== t.answer);
  const negatives = controls.filter(t => t.expected === t.answer);
  const missed = rows => rows.filter(t => unwrap(t.request, t.answer) !== t.expected).map(t => t.id);
  return { positives: positives.length, negatives: negatives.length, misses: missed(positives), extra: missed(negatives) };
}

export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [file, hash] of Object.entries(plan.sources)) {
    const actual = sha256(await source(file));
    if (actual === hash) continue;
    // A post-collection CLI fix lets verify reuse the loaded study instead of
    // importing this module during its own top-level await. The original
    // protocol and all evidence still identify the pre-collection commit.
    const patch = JSON.parse(await source('verification-fix.json'));
    if (file !== 'run.mjs' || patch.before !== hash || patch.after !== actual) {
      throw new Error('Changed study file ' + file);
    }
  }
  const items = JSON.parse(await source('cases.json'));
  if (plan.repeats !== 2 || plan.uses !== 200 || items.length !== 16 || plan.unwrap !== false || plan.limit !== 1 ||
      new Set(items.map(t => t.request)).size !== 16 || !same(await screen(), plan.screen)) throw Error('Unexpected inventory.');
  const order = [0, 4, 8, 12, 5, 9, 13, 1, 10, 14, 2, 6, 15, 3, 7, 11];
  const blocks = [];
  for (const repeat of [1, 2]) {
    const schedule = (repeat === 1 ? order : [...order].reverse()).map(i => {
      const { id, request } = items[i];
      return { id, request };
    });
    for (const [i, agent] of (repeat === 1 ? ['codex', 'claude'] : ['claude', 'codex']).entries()) {
      for (const arm of (i ? ['optimized', 'baseline'] : ['baseline', 'optimized'])) {
        blocks.push({ agent, arm, repeat, schedule });
      }
    }
  }
  return { plan, planSha256: sha256(raw), items, blocks };
}

async function validateFixtures({ items }) {
  for (const t of items) {
    if (t.workload === 'code') {
      const start = t.request.lastIndexOf('\nfunction solve(');
      if (start < 0 || !await gradeCode(t.reference, t.tests) ||
          await gradeCode(t.request.slice(start), t.tests)) throw Error('Invalid repair.');
    }
  }
}

const path = b => join(local, ['concise', b.agent, b.arm, b.repeat].join('-') + '.jsonl');
const line = row => JSON.stringify(row) + '\n';
export async function readBlock(study, block) {
  const { planSha256 } = study;
  const { agent, arm, repeat } = block;
  const raw = await readFile(path(block), 'utf8');
  if (!raw.endsWith('\n')) throw Error('Partial ledger.');
  const entries = raw.trimEnd().split('\n').map(JSON.parse);
  if (!same(entries.shift(), { planSha256, agent, arm, repeat })) throw Error('Unexpected header.');
  const rows = block.schedule.map(({ id }) => {
    if (!same(entries.shift(), { start: id })) throw Error('Missing task.');
    const calls = [];
    while (entries[0]?.charge) calls.push(entries.shift().charge);
    const row = entries.shift();
    if (row?.id !== id || !['complete', 'exit', 'limit', 'unmetered'].includes(row.status) ||
        typeof row.answer !== 'string' || (row.status !== 'complete' && row.answer !== '') ||
        calls.length !== Number(row.status !== 'unmetered')) throw Error('Invalid trial.');
    return { id, status: row.status, calls, agent, arm, repeat, answer: row.answer, delivered: row.answer };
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
        const { id } = schedule[cursor++];
        const item = study.items.find(t => t.id === id);
        await append({ start: id });
        const { calls, ...row } = await execute({
          open, endpoint, agent, arm, item, plan, onCharge: charge => append({ charge }),
          firstInput(hash) {
            if (!hash || compare && inputs.get(id) !== hash) throw new Error('Unmatched first input for ' + id);
            if (!compare) inputs.set(id, hash);
          },
        });
        await append(row);
        console.log(agent, arm, repeat, id, row.status, 'calls', calls.length);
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
  if (first % 2) throw new Error('Resume requires a complete pair.');
  for (let i = first; i < study.blocks.length; i += 2) {
    const inputs = new Map();
    await collectBlock(study, study.blocks[i], open, inputs, false);
    await collectBlock(study, study.blocks[i + 1], open, inputs, true);
    console.log('Matched', inputs.size, 'model inputs outside the native role and clean status.');
  }
}

async function evidence(study, action) {
  const file = new URL('evidence.json', import.meta.url);
  if (action === 'verify') {
    const percent = n => n === null ? 'undefined' : (100 * n).toFixed(2) + '%';
    for (const r of verify(study, JSON.parse(await readText(file)))) {
      const { agent, workload, repeat, baseline: a, optimized: b } = r;
      console.log(agent, workload, repeat, 'passes', a.first, b.first, 'of', a.attempts,
        'gained', r.gained, 'lost', r.lost, 'discounted', percent(r.savings), 'full', percent(r.fullSavings),
        r.inconclusive ? 'inconclusive' : r.meetsTarget ? 'meets target' : 'below target');
    }
    return;
  }
  const ledger = await readLedger(study);
  const forms = [1, 2, 3].map(n => join(local, 'concise-review-' + n + '.local.json'));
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
    console.log('Reproduced all 128 session grades and usage records.');
    return;
  }
  const path = action === 'record' ? file : join(local, 'concise-replication.local.json');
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
      for (const agent of ['codex', 'claude']) {
        version(study.plan, agent);
        await checkStable(open, agent, study.plan.toolHashes[agent]);
      }
      if (action === 'collect') await collect(study, open);
    });
  } else if (['verify', 'blind', 'record', 'replicate', 'replay'].includes(action)) {
    await evidence(study, action);
  } else throw new Error('Use audit, mock, collect, blind, record, replicate, replay or verify.');
}
