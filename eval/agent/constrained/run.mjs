import assert from 'node:assert/strict';
import { mkdir, writeFile, appendFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { withFixture } from '../native/fixture.mjs';
import { session, infer, version } from './native.mjs';
import { preflight } from './probe.mjs';

export const source = file => readText(new URL(file, import.meta.url));
export const languages = ['en', 'ar', 'fr', 'zh-Hans', 'sw', 'pt-BR'];
export const tasks = ['classification', 'extraction'];
export const agents = ['codex', 'claude'];
const arms = ['baseline', 'optimized'];
const digest = request => sha256(JSON.stringify(request));

export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [name, hash] of Object.entries(plan.sources)) {
    if (sha256(await source(name)) !== hash) throw Error('Use the frozen source for ' + name);
  }
  const groups = JSON.parse(await source('tasks.json'));
  assert.deepEqual(groups.map(g => g.task), tasks);
  const items = [];
  const complete = translations => {
    assert.deepEqual(Object.keys(translations).sort(), [...languages].sort());
    assert.ok(Object.values(translations).every(s => typeof s === 'string' && s.trim() && !s.includes('\uFFFD')));
  };
  for (const group of groups) {
    assert.equal(group.cases.length, 5);
    complete(group.instructions);
    for (const entry of group.cases) {
      complete(entry.input);
      assert.ok(/^[a-z0-9-]+$/.test(entry.id));
      assert.ok(group.task === 'classification' ? plan.contracts.classification.labels.includes(entry.expected) :
        /^(DX-[0-9]{4}|NONE)$/.test(entry.expected));
    }
  }
  for (const language of languages) {
    for (let index = 0; index < 5; index++) for (const { task, instructions, cases } of groups) {
      const { id, input, expected } = cases[index];
      items.push({ language, task, id, request: instructions[language] + '\n\n' + input[language], expected });
    }
  }
  assert.equal(new Set(items.map(t => t.request)).size, 60);
  assert.equal(new Set(items.map(t => [t.language, t.task, t.id].join('/'))).size, 60);
  const blocks = [];
  for (const repeat of [1, 2]) {
    const order = repeat === 1 ? agents : agents.toReversed();
    for (const agent of order) for (const arm of agent === order[0] ? arms : arms.toReversed()) {
      blocks.push({ agent, arm, repeat, schedule: repeat === 1 ? items : items.toReversed() });
    }
  }
  return { plan, hash: sha256(raw), items, blocks };
}

const file = (agent, repeat, arm) => join(local, ['constrained', agent, repeat, arm].join('-') + '.jsonl');
const json = row => JSON.stringify(row) + '\n';
const header = ({ hash }, { agent, arm, repeat }) => ({ hash, agent, arm, repeat });

export async function blockData(study, block) {
  const { agent, repeat, arm, schedule } = block;
  const raw = await readFile(file(agent, repeat, arm), 'utf8');
  if (!raw.endsWith('\n')) throw Error('Truncated local ledger.');
  const records = raw.slice(0, -1).split('\n').map(r => JSON.parse(r));
  assert.deepEqual(records.shift(), header(study, block));
  const trials = schedule.map(({ language, task, id, expected }, index) => {
    assert.deepEqual(records.shift(), { language, task, id, index });
    const { charge } = records.shift();
    const final = records.shift();
    const { status, answer } = final;
    assert.ok(Object.keys(final).join(' ') === 'status answer' && typeof answer === 'string');
    assert.equal(Boolean(answer), status === 'complete');
    return { language, task, id, status, charge, pass: status === 'complete' && answer === expected };
  });
  assert.deepEqual(records, [{ complete: study.hash }]);
  return { ...header(study, block), trials };
}

async function collectBlock(open, study, block, matched) {
  const { agent, repeat, arm, schedule } = block;
  const { plan } = study;
  const path = file(agent, repeat, arm);
  const append = row => appendFile(path, json(row));
  await withLocalServer(async endpoint => {
    const model = plan.runtime.model;
    assert.deepEqual(await localModel(model, endpoint), plan.runtime);
    await waitForCold(endpoint);
    await writeFile(path, json(header(study, block)), { flag: 'wx', mode: 0o600 });
    for (const [index, { language, task, id, request }] of schedule.entries()) {
      await append({ language, task, id, index });
      // Keep the same application contract in both configurations.
      // Never pass the reference answer or case ID to the client or decoder.
      const result = await session(open, {
        agent, request, contract: plan.contracts[task], model, output: plan.output, active: arm === 'optimized',
        check(hash, opening) {
          if (hash !== plan.toolHashes[agent]) throw Error('Native settings changed.');
          const key = digest([language, task, id]);
          if (matched.has(key)) {
            if (matched.get(key) !== opening) throw Error('Unmatched provider input.');
            matched.delete(key);
          } else matched.set(key, opening);
        },
        generate: body => infer(endpoint, body, plan.output),
        charge: charge => append({ charge }),
      });
      await append(result);
      if ((index + 1) % 10 === 0) console.log(agent, repeat, arm, index + 1, 'completed');
    }
    assert.deepEqual(await localModel(model, endpoint), plan.runtime);
  }, { context: plan.context, warm: true });
  await append({ complete: study.hash });
  await blockData(study, block);
}

async function collect(study) {
  const { plan, blocks } = study;
  assert.equal(process.version, plan.node);
  await mkdir(local, { recursive: true });
  let next = 0;
  for (const [i, block] of blocks.entries()) {
    try {
      await blockData(study, block);
      if (i !== next++) throw Error('Gap in collection.');
    } catch (err) { if (err.code !== 'ENOENT') throw err; }
  }
  if (next % 2) throw Error('Cannot resume an incomplete matched pair.');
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
      assert.equal(matched.size, 60);
      await collectBlock(open, study, blocks[i + 1], matched);
      assert.equal(matched.size, 0);
      console.log(first.agent, first.repeat, 'all 60 openings matched');
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  console.log(study.hash, study.items.length, 'localized tasks and', study.blocks.length, 'blocks');
  if (process.argv[2] === 'collect') await collect(study);
  else if (process.argv[2] !== 'audit') throw Error('Use audit or collect.');
}
