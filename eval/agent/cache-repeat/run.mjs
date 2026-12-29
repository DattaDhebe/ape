import assert from 'node:assert/strict';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { localModel } from '../route/native.mjs';
import { waitForCold, withLocalServer } from '../context/cold.mjs';
import { gradeCode } from '../code-grade.mjs';
import { withProject } from '../warm-path/client.mjs';
import { ask, version, matching, probe } from '../warm-path/transport.mjs';

export const source = file => readText(new URL(file, import.meta.url));
export const dir = join(local, 'cache-repeat');
export const create = { flag: 'wx', mode: 0o600 };
export const arms = ['baseline', 'installed', 'optimized'];
export const languages = ['en', 'es', 'fr'];

export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [file, hash] of Object.entries(plan.sources)) {
    assert.equal(sha256(await source(file)), hash, 'Changed study file ' + file);
  }
  const all = (await Promise.all(['code','exact','writing'].map(async n => JSON.parse(await source(n + '.json'))))).flat();
  // Each group contains one task per workload, covering three languages.
  // Reverse the groups AND their internal order in round two. Across both
  // rounds one task per language/workload opens a cold server exactly once.
  const items = [];
  for (let n = 0; n < 24; n++) {
    const group = Math.floor(n / 4), pos = n % 4;
    const sequence = group % 3 === 1 ? [2,1,3,0] : [0,1,3,2];
    const w = (sequence[pos] + Math.floor(group / 3)) % 4;
    const lang = (group + pos) % 3;
    const half = (w + lang + Number(pos === 1 || pos === 2)) % 2;
    const i = lang + 3 * half;
    const workload = plan.workloads[w];
    const item = all.find(t => t.id === workload + '-0' + (i + 1));
    assert.ok(item && item.workload === workload && item.language === languages[i % 3] &&
      item.request.trim() === item.request && item.request.length > 50);
    if (workload === 'writing') assert.ok(item.lo > 0 && item.hi >= item.lo && item.rubric.length === 4);
    if (workload === 'extraction') assert.ok(item.expected && item.expected.constructor === Object);
    if (workload === 'classification') assert.ok(item.request.includes(item.expected) && item.expected.trim());
    items.push(item);
  }
  assert.ok(all.length === 24 && new Set(items.map(t => t.request)).size === 24);
  assert.equal(new Set(items.map(t => t.id)).size, 24);
  for (const group of plan.workloads) for (const lang of languages) {
    assert.equal(items.filter((t,i) => (i%4 === 0 || i%4 === 3) &&
      t.workload === group && t.language === lang).length, 1);
  }
  for (const name of ['code','exact','writing']) {
    const prior = JSON.parse(await source('../warm-path/' + name + '.json'));
    assert.ok(prior.every(p => !items.some(t => t.request === p.request)));
  }
  const blocks = [];
  for (const repeat of [1, 2]) {
    const agents = ['codex','claude'];
    const schedule = (repeat === 1 ? items : items.toReversed()).map(t => t.id);
    for (const [i, agent] of (repeat === 1 ? agents : agents.toReversed()).entries()) {
      for (const arm of i ? arms.toReversed() : arms) blocks.push({ agent, arm, repeat, schedule });
    }
  }
  return { plan, hash: sha256(raw), items, blocks };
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
const line = x => JSON.stringify(x) + '\n';

export async function readBlock(study, b) {
  const text = await readFile(file(b), 'utf8');
  assert.ok(text.endsWith('\n'));
  const rows = text.trimEnd().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(rows.shift(), header(study, b));
  const result = [];
  let coldStart = true;
  for (const [i,id] of b.schedule.entries()) {
    if (i % 4 === 0) coldStart = true;
    assert.deepEqual(rows.shift(), { start: id });
    const usage = rows[0].charge ? rows.shift().charge : null;
    const { done, status, answer } = rows.shift();
    assert.ok(done === id && ['complete','unmetered','exit'].includes(status) &&
      (status === 'unmetered') === !usage && typeof answer === 'string' &&
      (status === 'complete' || answer === ''));
    if (coldStart && usage) assert.equal(usage.cacheRead, 0);
    coldStart = !usage;
    result.push({ id, status, answer, usage });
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

async function runBlock(study, block, launch, check) {
  const { plan } = study;
  const { agent, arm, repeat, schedule } = block;
  const append = row => appendFile(file(block), line(row));
  let cursor = 0;
  version(plan, agent);
  while (cursor < schedule.length) {
    await cold(plan, async endpoint => {
      if (!cursor) await writeFile(file(block), line(header(study, block)), create);
      const end = cursor + 4 - cursor % 4;
      while (cursor < end) {
        const id = schedule[cursor++];
        const { request } = study.items.find(t => t.id === id);
        await append({ start: id });
        const row = await ask({ launch, endpoint, agent, arm, plan, request,
          match: (key, home) => check.accept(arm, id, key, home),
          charge: charge => append({ charge }),
        });
        await append({ done: id, ...row });
        if (cursor % 4 === 0 || row.status !== 'complete') console.log(agent, arm, repeat, cursor, row.status);
        if (row.status === 'unmetered') return;
        const state = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(10000) });
        const models = (await state.json()).models;
        assert.ok(state.ok && models?.length === 1 && models[0].digest === plan.runtime.digest &&
          models[0].context_length === plan.context);
      }
    });
  }
  await append({ complete: study.hash });
  await readBlock(study, block);
}

async function collect(study, project) {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  let first = 0;
  for (const [i, b] of study.blocks.entries()) {
    try {
      await readBlock(study, b);
      assert.equal(first++, i);
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
  }
  assert.equal(first % 3, 0, 'Resume only after three matched blocks.');
  for (let i = first; i < study.blocks.length; i += 3) {
    const check = matching(study.blocks[i].agent, study.items.length);
    for (const b of study.blocks.slice(i, i + 3)) {
      await project(b.agent, b.arm, launch => runBlock(study, b, launch, check));
    }
    check.finish();
    console.log('Matched all 24 openings across three setups.');
  }
}

async function main(action) {
  const study = await protocol();
  await audit(study);
  console.log(study.hash, study.blocks.length, 'blocks of', study.items.length);
  if (action === 'audit') return;
  assert.ok(['mock','collect'].includes(action));
  assert.equal(process.version, study.plan.node);
  await withProject(async project => {
    await probe(study.plan, project);
    if (action === 'collect') await collect(study, project);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2]).catch(error => {
    console.error('Study stopped. Keep all private records.', error.code ?? error.name,
      error.stack?.split('\n').filter(t => t.includes('cache-repeat/') || t.includes('warm-path/')).slice(0, 3));
    process.exitCode = 1;
  });
}
