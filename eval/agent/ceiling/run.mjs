import assert from 'node:assert/strict';
import { mkdir, appendFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sha256, readText } from '../../run.mjs';
import { local } from '../collect.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { withFixture } from '../native/fixture.mjs';
import { localModel } from '../route/native.mjs';
import { protocol as previous, agents, tasks } from '../constrained/run.mjs';
import { preflight } from '../constrained/probe.mjs';
import { infer, session, version } from '../constrained/native.mjs';
import { shortReply, withBudget } from '../../../profiles/literal-budget.mjs';

export const source = name => readText(new URL(name, import.meta.url));
const data = async file => JSON.parse(await source(file + '.json'));
export const languages = ['en', 'ar', 'sw'];
const arms = ['baseline', 'optimized'];
const line = row => JSON.stringify(row) + '\n';
const file = ({ agent, arm, repeat }) => join(local, 'ceiling-' + agent + '-' + repeat + '-' + arm + '.jsonl');
const header = (study, { agent, arm, repeat }) => ({ hash: study.hash, agent, arm, repeat });
export const limit = (arm, retry) => arm === 'optimized' && !retry ? 16 : 128;

export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  const origin = await previous();
  assert.equal(origin.hash, plan.original);
  for (const [file, digest] of Object.entries(plan.sources)) assert.equal(sha256(await source(file)), digest, file);
  const instructions = await data('instructions');
  const sets = Object.fromEntries(await Promise.all(tasks.map(async task => [task, await data(task)])));
  const items = [];
  for (const task of tasks) {
    assert.equal(sets[task].length, 3);
    assert.equal(new Set(sets[task].map(t => t.id)).size, 3);
    for (const { id, expected } of sets[task]) {
      assert.match(id, /^[a-z]+-0[1-3]$/);
      assert.equal(shortReply(plan.contracts[task])(expected).format, 'plain');
    }
  }
  for (const language of languages) for (let i = 0; i < 3; i++) for (const task of tasks) {
    const { id, input, expected } = sets[task][i];
    const parts = [instructions[task][language], input[language]];
    assert.ok(parts.every(s => typeof s === 'string' && s.trim() && !s.includes('\uFFFD')));
    items.push({ task, language, id, request: parts.join('\n\n'), expected });
  }
  assert.equal(new Set(items.map(t => t.request)).size, 18);
  const blocks = [];
  for (const repeat of [1, 2]) {
    const order = repeat === 1 ? agents : agents.toReversed();
    for (const agent of order) for (const arm of agent === order[0] ? arms : arms.toReversed()) {
      blocks.push({ agent, arm, repeat, schedule: repeat === 1 ? items : items.toReversed() });
    }
  }
  const { uses, repeats, rates, runtime, toolHashes, versions, node, context } = origin.plan;
  return { plan: { ...plan, uses, repeats, rates, runtime, toolHashes, versions, node, context },
    hash: sha256(raw), items, blocks };
}

// Syntactic acceptance never consults the expected answer. A complete,
// well-formed but wrong value has to stand. CLI errors are terminal.
export function result(contract, { status, answer }) {
  assert.ok(['limit', 'invalid', 'exit', 'complete'].includes(status));
  assert.equal(Boolean(answer), status === 'complete');
  const value = status === 'complete' && shortReply(contract)(answer);
  return { status, format: value.format ?? 'none', text: value.text };
}
export const retryable = r => r.format === 'none' && r.status !== 'exit';

export async function readBlock(study, block) {
  const lines = (await readFile(file(block), 'utf8')).split('\n');
  assert.equal(lines.pop(), '');
  const take = () => JSON.parse(lines.shift());
  const meta = take();
  assert.deepEqual(meta, header(study, block));
  const trials = block.schedule.map(({ id, language, task, expected }, index) => {
    const calls = [];
    do {
      assert.deepEqual(take(), { id, language, task, index, retry: calls.length === 1 });
      const { charge } = take();
      const { status, format, text } = result(study.plan.contracts[task], take());
      calls.push({ status, format, pass: text === expected, charge });
    } while (calls.length === 1 && retryable(calls[0]));
    return { id, language, task, calls };
  });
  assert.deepEqual(take(), { complete: study.hash });
  assert.equal(lines.length, 0);
  return { ...meta, trials };
}

async function collectBlock(open, study, block, matched) {
  const { agent, arm, repeat, schedule } = block;
  const { plan } = study;
  const path = file(block);
  const append = row => appendFile(path, line(row));
  await withLocalServer(async endpoint => {
    const model = plan.runtime.model;
    assert.deepEqual(await localModel(model, endpoint), plan.runtime);
    await waitForCold(endpoint);
    await writeFile(path, line(header(study, block)), { flag: 'wx', mode: 0o600 });
    for (const [index, { id, language, task, request }] of schedule.entries()) {
      const contract = plan.contracts[task];
      let original;
      for (const retry of [false, true]) {
        await append({ id, language, task, index, retry });
        const answer = await session(open, {
          agent, request, model, contract, output: 128, active: retry,
          check(hash, opening) {
            assert.equal(hash, plan.toolHashes[agent]);
            if (retry) return assert.equal(opening, original);
            original = opening;
            const key = [language, task, id].join('/');
            if (matched.has(key)) {
              assert.equal(matched.get(key), opening);
              matched.delete(key);
            } else matched.set(key, opening);
          },
          generate(body) {
            const packet = arm === 'optimized' && !retry ? withBudget(body, contract) : body;
            const cap = limit(arm, retry);
            assert.equal(Boolean(packet.text), retry);
            assert.deepEqual(packet, { ...body, max_output_tokens: cap });
            return infer(endpoint, packet, cap);
          },
          charge: charge => append({ charge }),
        });
        await append(answer);
        if (!retryable(result(contract, answer))) break;
      }
      if ((index + 1) % 3 === 0) console.log(agent, repeat, arm, index + 1, 'tasks complete');
    }
    assert.deepEqual(await localModel(model, endpoint), plan.runtime);
  }, { context: plan.context, warm: true });
  await append({ complete: study.hash });
  await readBlock(study, block);
}

async function collect(study) {
  const { plan, blocks } = study;
  assert.equal(process.version, plan.node);
  await mkdir(local, { recursive: true });
  let next = 0;
  for (const [i, block] of blocks.entries()) {
    try {
      await readBlock(study, block);
      assert.equal(i, next++);
    } catch (err) { if (err.code !== 'ENOENT') throw err; }
  }
  assert.equal(next % 2, 0, 'Resume only at completed pair boundaries.');
  await withFixture(async open => {
    for (const agent of agents) {
      const check = await preflight(open, agent);
      assert.equal(check.hash, plan.toolHashes[agent]);
      assert.equal(check.version, plan.versions[agent]);
    }
    for (let i = next; i < blocks.length; i += 2) {
      const matched = new Map();
      const first = blocks[i];
      assert.equal(version(first.agent), plan.versions[first.agent]);
      await collectBlock(open, study, first, matched);
      assert.equal(matched.size, first.schedule.length);
      await collectBlock(open, study, blocks[i + 1], matched);
      assert.equal(matched.size, 0);
      console.log(first.agent, first.repeat, 'all 18 openings matched');
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  console.log(study.hash, study.items.length, 'localized tasks and', study.blocks.length, 'blocks');
  if (process.argv[2] === 'collect') await collect(study);
  else if (process.argv[2] !== 'audit') throw Error('Use audit or collect.');
}
