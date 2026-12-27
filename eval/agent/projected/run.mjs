import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile, appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { matches, readText, sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { gradeCode } from '../code-grade.mjs';
import { localModel } from '../route/native.mjs';
import { waitForCold, withLocalServer } from '../context/cold.mjs';
import { validateUsage } from '../delivery/run.mjs';
import { projected } from '../../../docs/fields/projected.mjs';
import { projectAnswer } from '../../../profiles/project-answer.mjs';
import { mock, withSetup } from './setup.mjs';

export const source = path => readText(new URL(path, import.meta.url));
export const dir = join(local, 'projected');
export const languages = ['en', 'es', 'fr'];
export const workloads = ['extraction', 'classification', 'code', 'writing'];

export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [path, digest] of Object.entries(plan.sources)) {
    assert.equal(sha256(await source(path)), digest, 'Changed study source ' + path);
  }
  const extract = JSON.parse(await source('extraction.json'));
  const mixed = JSON.parse(await source('mixed.json'));
  const controls = JSON.parse(await source('controls.json'));
  const items = extract.flatMap((item, i) => mixed[i] ? [item, mixed[i]] : [item]);
  assert.equal(items.length, 21);
  assert.equal(new Set(items.map(t => t.id)).size, 21);
  assert.equal(new Set([...items, ...controls].map(t => t.request)).size, 81);
  const screen = {};
  for (const language of languages) {
    const select = arr => arr.filter(t => t.language === language);
    const rows = select(items);
    assert.deepEqual(workloads.map(w => rows.filter(t => t.workload === w).length), [4, 1, 1, 1]);
    assert.equal(select(controls).length, 20);
    assert.equal(select(extract).filter(t => t.direct).length, 3);
    const result = { matched: 0, incorrect: 0, falseSelections: 0 };
    for (const item of [...rows, ...select(controls)]) {
      const choice = projected(item.request);
      if (!choice) continue;
      if (item.workload !== 'extraction' || item.direct !== true) result.falseSelections++;
      else if (choice.language !== language || !matches(choice.text, item.expected)) result.incorrect++;
      else result.matched++;
    }
    screen[language] = result;
  }
  const scores = Object.values(screen);
  const eligible = scores.every(s => !s.incorrect && !s.falseSelections) &&
    scores.reduce((sum, s) => sum + s.matched, 0) >= 3;
  const blocks = [['codex', 1], ['claude', 1], ['claude', 2], ['codex', 2]].map(([agent, repeat]) =>
    ({ agent, repeat, schedule: repeat === 1 ? items : [...items].reverse() }));
  return { plan, hash: sha256(raw), items, blocks, screen, eligible };
}

const file = (b, task) => join(dir, [b.agent, b.repeat, task.id].join('-') + '.jsonl');
const line = row => JSON.stringify(row) + '\n';
const header = (s, b, task) => ({ plan: s.hash, agent: b.agent, repeat: b.repeat, id: task.id });

export async function readPair(study, block, task) {
  const raw = await readFile(file(block, task), 'utf8');
  assert.ok(raw.endsWith('\n'));
  const [start, ...rows] = raw.trimEnd().split('\n').map(t => JSON.parse(t));
  assert.deepEqual(start, header(study, block, task));
  assert.deepEqual(rows.pop(), { complete: true });
  const expected = projected(task.request);
  if (block.repeat === 2) rows.reverse();
  assert.equal(rows.length, expected ? 2 : 1);
  const [model, hit] = rows;
  if (expected) assert.deepEqual(hit, { local: expected.text });
  const { plan } = study;
  validateUsage(block.agent, model, true);
  assert.deepEqual(model.runtime, plan.runtime);
  assert.equal(model.call.tools, plan.tools[block.agent]);
  assert.equal(model.call.guide, sha256((await source('../../../profiles/coding.md')).trimEnd()));
  assert.equal(model.call.compact, false);
  assert.equal(model.call.topic, null);
  assert.equal(model.call.developerParts ?? 0, block.agent === 'codex' ? 3 : 0);
  assert.equal(typeof model.answer, 'string');
  return { model, hit };
}

async function collectPair(study, block, task, cwd) {
  const { plan } = study;
  const { agent, repeat } = block;
  const path = file(block, task);
  try { await readPair(study, block, task); return; }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const expected = projected(task.request);
  for (let n = 0; ; n++) {
    let started = false;
    try {
      await withLocalServer(async endpoint => {
        assert.deepEqual(await localModel(plan.runtime.model, endpoint), plan.runtime);
        await waitForCold(endpoint);
        started = true;
        await writeFile(path, line(header(study, block, task)), { flag: 'wx', mode: 0o600 });
        const turn = { agent, cwd, version: plan.agents[agent], request: task.request, endpoint };
        // A match bypasses generation. Never send a second charge on a
        // failed activation. Nonmatches share the original exact call.
        const runs = expected ? [false, true] : [false];
        for (const active of repeat === 1 ? runs : runs.reverse()) {
          let verified = false;
          const answer = await projectAnswer(turn, active, ok => {
            if (!ok || verified) throw Error('Unexpected project or client state.');
            verified = true;
          });
          await appendFile(path, line(answer.result ?? { local: answer.text }));
          assert.ok(verified && active === (answer.result === null));
          const state = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(8000) });
          const models = (await state.json()).models;
          assert.ok(state.ok);
          if (active && repeat === 2) assert.deepEqual(models, []);
          else assert.ok(models.length === 1 && models[0].digest === plan.runtime.digest &&
            models[0].context_length === plan.context);
        }
        await appendFile(path, line({ complete: true }));
      }, { context: plan.context, warm: true });
      break;
    } catch (error) {
      if (started || n >= 2 || !/timeout|timed out/i.test(error.name + error.message)) throw error;
    }
  }
  await readPair(study, block, task);
  console.log(agent, repeat, task.id, expected ? 'separate local answer' : 'shared call');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  console.log(study.hash, study.screen, 'eligible for inference', study.eligible);
  for (const task of study.items.filter(t => t.workload === 'code')) {
    assert.ok(task.tests.length === 8 && task.tests.every(t => t.preserveInput === true));
    assert.ok(!await gradeCode(task.original, task.tests) && await gradeCode(task.reference, task.tests));
  }
  const action = process.argv[2];
  if (action === 'collect' || action === 'mock') {
    assert.ok(study.eligible);
    assert.equal(process.version, study.plan.node);
    await withSetup(async cwd => {
      await mock(study.plan, cwd);
      if (action === 'collect') {
        await mkdir(dir, { recursive: true, mode: 0o700 });
        for (const block of study.blocks) for (const task of block.schedule) await collectPair(study, block, task, cwd);
      }
    });
  } else assert.equal(action, 'audit');
}
