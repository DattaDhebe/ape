import assert from 'node:assert/strict';
import { writeFile, appendFile, readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { withFixture } from '../native/fixture.mjs';
import { localModel } from '../route/native.mjs';
import { preflight } from '../constrained/probe.mjs';
import { session, infer, version } from '../constrained/native.mjs';
import { result, retryable, protocol as schedule } from '../ceiling/run.mjs';
import { summarize } from '../ceiling/report.mjs';
import { withGloss } from '../../../profiles/app-gloss.mjs';
import { shortReply } from '../../../profiles/literal-budget.mjs';

const at = file => new URL(file, import.meta.url);
const source = file => readText(at(file));
const read = async file => JSON.parse(await source(file + '.json'));
const line = row => JSON.stringify(row) + '\n';
const file = ({ agent, repeat, arm }) => join(local, 'gloss-' + agent + '-' + repeat + '-' + arm + '.jsonl');
const header = ({ hash }, { agent, repeat, arm }) => ({ hash, agent, repeat, arm });
const workflows = { classification: 'support', extraction: 'pickup' };

export async function protocol() {
  const previous = await schedule();
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  assert.equal(previous.hash, plan.original);
  for (const [key, digest] of Object.entries(plan.sources)) assert.equal(sha256(await source(key)), digest, key);
  const instructions = await read('../ceiling/instructions');
  const cases = { classification: await read('classification'), extraction: await read('extraction') };
  for (const set of Object.values(cases)) assert.equal(set.length, 3);
  const items = previous.items.map(({ language, task, id }) => {
    const { input, expected } = cases[task].find(t => t.id === id);
    assert.equal(shortReply(previous.plan.contracts[task])(expected).format, 'plain');
    const note = input[language];
    assert.ok(typeof note === 'string' && note.trim() && !note.includes('\uFFFD'));
    return { language, task, id, expected, request: instructions[task][language] + '\n\n' + note };
  });
  assert.equal(new Set([...items, ...previous.items].map(t => t.request)).size, 36);
  const blocks = previous.blocks.map(({ agent, repeat, arm }) => ({
    agent, repeat, arm, schedule: repeat === 1 ? items : items.toReversed(),
  }));
  return { hash: sha256(raw), plan: { ...previous.plan, ...plan }, blocks, items, limit: () => 128 };
}

async function readBlock(study, block) {
  const lines = (await readFile(file(block), 'utf8')).split('\n');
  const take = () => JSON.parse(lines.shift());
  const meta = take();
  assert.deepEqual(meta, header(study, block));
  const trials = block.schedule.map(({ language, task, id, expected }, index) => {
    const calls = [];
    do {
      assert.deepEqual(take(), { index, retry: !!calls.length });
      const { charge } = take();
      const { text, status, format } = result(study.plan.contracts[task], take());
      calls.push({ status, format, charge, pass: text === expected });
    } while (calls.length === 1 && retryable(calls[0]));
    return { id, language, task, calls };
  });
  assert.deepEqual(take(), { complete: study.hash });
  assert.deepEqual(lines, ['']);
  return { ...meta, trials };
}

async function collectBlock(open, study, block, matched) {
  const { agent, arm, repeat } = block;
  const { plan } = study;
  const model = plan.runtime.model;
  const add = row => appendFile(file(block), line(row));
  await withLocalServer(async endpoint => {
    assert.deepEqual(await localModel(model, endpoint), plan.runtime);
    await waitForCold(endpoint);
    await writeFile(file(block), line(header(study, block)), { flag: 'wx', mode: 0o600 });
    for (const [index, { task, language, request }] of block.schedule.entries()) {
      const contract = plan.contracts[task];
      let initial;
      for (const retry of [false, true]) {
        await add({ index, retry });
        const response = await session(open, {
          agent, request, model, contract, output: 128, active: retry,
          check(hash, opening) {
            assert.equal(hash, plan.toolHashes[agent]);
            if (retry) return assert.equal(opening, initial);
            initial = opening;
            if (matched.has(index)) {
              assert.equal(matched.get(index), opening);
              matched.delete(index);
            } else matched.set(index, opening);
          },
          generate(body) {
            const packet = arm === 'baseline' ? body : withGloss(body, workflows[task], language, contract);
            assert.equal(packet !== body, arm === 'optimized' && !retry && language === 'sw');
            assert.deepEqual({ ...packet, instructions: body.instructions }, body);
            assert.ok(packet.instructions.startsWith(body.instructions));
            return infer(endpoint, packet, 128);
          },
          charge: charge => add({ charge }),
        });
        await add(response);
        if (!retryable(result(contract, response))) break;
      }
      if ((index + 1) % 6 === 0) console.log(agent, repeat, arm, index + 1, 'completed');
    }
    assert.deepEqual(await localModel(model, endpoint), plan.runtime);
  }, { context: plan.context, warm: true });
  await add({ complete: study.hash });
  await readBlock(study, block);
}

async function collect(study) {
  const { plan, blocks } = study;
  assert.equal(process.version, plan.node);
  await mkdir(local, { recursive: true });
  let next = 0;
  for (const [i, block] of blocks.entries()) {
    try { await readBlock(study, block); assert.equal(i, next++); }
    catch (err) { if (err.code !== 'ENOENT') throw err; }
  }
  assert.equal(next % 2, 0, 'Resume only at completed pair boundaries.');
  await withFixture(async open => {
    for (const agent of ['codex', 'claude']) {
      const probe = await preflight(open, agent);
      assert.equal(probe.version, plan.versions[agent]);
      assert.equal(probe.hash, plan.toolHashes[agent]);
    }
    for (let i = next; i < blocks.length; i += 2) {
      const matched = new Map();
      const { agent, repeat } = blocks[i];
      assert.equal(version(agent), plan.versions[agent]);
      await collectBlock(open, study, blocks[i], matched);
      assert.equal(matched.size, 18);
      await collectBlock(open, study, blocks[i + 1], matched);
      assert.equal(matched.size, 0);
      console.log(agent, repeat, 'all 18 openings matched');
    }
  });
}

export async function published() {
  return summarize(await protocol(), await read('evidence'));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const study = await protocol();
  const action = process.argv[2];
  console.log(study.hash, study.items.length, 'localized requests and', study.blocks.length, 'blocks');
  if (action === 'collect') await collect(study);
  else if (action !== 'audit') {
    assert.ok(['record', 'replay', 'verify'].includes(action));
    if (action !== 'verify') {
      const data = await Promise.all(study.blocks.map(b => readBlock(study, b)));
      summarize(study, data);
      if (action === 'record') await writeFile(at('evidence.json'), '[\n' +
        data.map(b => JSON.stringify(b)).join(',\n') + '\n]\n', { flag: 'wx' });
      else assert.deepEqual(data, await read('evidence'));
    }
    const reports = await published();
    for (const r of reports.filter(r => r.language === 'all' && !r.repeat)) {
      const side = a => [a.first, a.success, a.attempts, a.calls, a.tokens].join('/');
      console.log(r.agent, r.task, side(r.baseline), side(r.optimized), r.savings, r.fullSavings);
    }
  }
}
