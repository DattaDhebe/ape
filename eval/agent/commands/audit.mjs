import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { experiment } from '../work/project.mjs';
import { commandAnswer } from '../../../profiles/command-answer.mjs';
import { commandMemory, projectCommand } from '../../../profiles/work.mjs';

const read = name => readText(new URL(name, import.meta.url));

export async function material() {
  const plan = JSON.parse(await read('plan.json'));
  for (const [path, expected] of Object.entries(plan.sources)) assert.equal(sha256(await read(path)), expected);
  const questions = JSON.parse(await read('questions.json'));
  const unique = key => new Set(questions.map(q => q[key].trim().toLowerCase())).size;
  assert.equal(questions.length, 100);
  assert.equal(unique('request'), 100);
  assert.equal(unique('id'), 100);
  for (const [topic, n] of [['test', 20], ['build', 20], [null, 60]]) {
    assert.equal(questions.filter(q => q.expected === topic).length, n);
  }
  return questions;
}

export async function audit(questions, host, manager) {
  const result = { test: 0, build: 0, missed: [], incorrect: [], controls: 0 };
  for (const { id, request, expected } of questions) {
    const actual = await commandAnswer(request, { ...host, fresh: true, enabled: true, commandOnly: true });
    const answer = expected ? projectCommand(manager, expected) : null;
    if (actual !== answer) result[actual ? 'incorrect' : 'missed'].push(id);
    else result[expected ?? 'controls']++;
  }
  // Same eligibility floor as the earlier project-memory screen. A pass
  // is a prerequisite for testing with an agent, never a price claim.
  result.qualifiedForTrial = result.test >= 10 && result.build >= 10 && !result.incorrect.length;
  return result;
}

export async function preview(questions, manager) {
  const current = { manager, fingerprint: 'a'.repeat(64), test: projectCommand(manager, 'test'),
    build: projectCommand(manager, 'build') };
  const memory = commandMemory();
  for (const session of ['1'.repeat(64), '2'.repeat(64)]) {
    for (const command of [current.test, current.build]) {
      memory.observe({ command, session, verified: true, exit: 0, before: current, after: current });
    }
  }
  return audit(questions, { memory, snapshot: async () => current }, manager);
}

export async function check() {
  const questions = await material();
  const result = await preview(questions, 'npm');
  for (const name of ['pnpm', 'yarn']) assert.deepEqual(await preview(questions, name), result);
  return result;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const result = await check();
  console.log(JSON.stringify(result));
  if (process.argv[2] === 'fixture') {
    const questions = await material();
    const confirmed = await experiment(async ({ memory, current }) => {
      const real = await audit(questions, { memory, snapshot: current }, 'npm');
      assert.deepEqual(real, result);
    });
    console.log('Disposable npm project matched.', JSON.stringify(confirmed));
  }
}
