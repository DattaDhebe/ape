import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { gradeCode } from '../code-grade.mjs';
import { plainRepair, plainFunction } from '../../../profiles/plain-function.mjs';

const source = name => readText(new URL(name, import.meta.url));
const setup = fileURLToPath(new URL('../../../setup-entry.mjs', import.meta.url));
export const installed = b => b.arm === 'installed';
export const arms = ['original', 'replicate', 'installed'];
export const agents = ['codex', 'claude'];
const languages = ['en', 'es', 'fr', 'ja'];
const request = t => t.instruction + '\n\n' + t.data;
const fence = code => '\x60\x60\x60js\n' + code + '\n\x60\x60\x60';

export async function protocol() {
  const raw = await source('plan.json'), plan = JSON.parse(raw);
  for (const [file, hash] of Object.entries(plan.sources)) assert.equal(sha256(await source(file)), hash, file);
  const guide = (await source('../../../profiles/coding.md')).trim();
  assert.equal(sha256(guide), plan.guide);
  const cases = JSON.parse(await source('heldout.json'));
  assert.deepEqual(cases.map(t => t.language), [...languages, ...languages]);
  assert.equal(new Set(cases.map(request)).size, 8);
  const tasks = cases.map((t, i) => ({ ...t, request: request(t), id: t.language + (i < 4 ? '-1' : '-2') }));
  const blocks = [];
  for (const round of [1, 2, 3]) {
    const order = [tasks, tasks.toReversed(), tasks.slice(3).concat(tasks.slice(0, 3))][round - 1];
    const modes = arms.slice(round - 1).concat(arms.slice(0, round - 1));
    for (const agent of round === 2 ? agents.toReversed() : agents) {
      for (const arm of agent === 'codex' ? modes : modes.toReversed()) {
        blocks.push({ agent, arm, round, order });
      }
    }
  }
  return { plan, planHash: sha256(raw), guide, tasks, blocks };
}

export async function screen(study) {
  const practice = JSON.parse(await source('practice.json'));
  assert.deepEqual(practice.map(t => t.language), languages);
  const controls = JSON.parse(await source('controls.json'));
  assert.equal(controls.length, 40);
  for (const t of [...practice, ...study.tasks]) {
    assert.ok(t.tests.length === 10 && t.tests.every(v => v.preserveInput));
    assert.equal(await gradeCode(t.data, t.tests), false);
    assert.equal(await gradeCode(t.reference, t.tests), true);
  }
  const selected = practice.filter(t => plainFunction(request(t), fence(t.reference)) === t.reference).length;
  const unsafe = controls.filter(t => {
    const prompt = request({ ...t, data: 'function solve(input) { return input + 1; }' });
    const reply = fence('function solve(input) { return input; }');
    return !!plainRepair(prompt) || plainFunction(prompt, reply) !== reply;
  }).length;
  const coverage = study.tasks.filter(t => plainRepair(t.request)).length;
  return { selected, unsafe, coverage, eligible: selected === 4 && unsafe === 0 && coverage > 0 };
}

export async function project({ cwd, options }, study, b, work) {
  const names = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.github/copilot-instructions.md'];
  const check = async () => assert.deepEqual(await readdir(cwd), ['.git']);
  const run = (...args) => execFileSync(process.execPath, [setup, 'setup', '--yes', ...args], options);
  await check();
  if (installed(b)) run('--agent', 'all', '--verify');
  try {
    if (installed(b)) {
      const entry = { bytes: null, sha256: sha256(study.guide + '\n') };
      const files = Object.fromEntries(names.map(name => [name, entry]));
      const receipt = JSON.stringify({ version: 1, madeGithub: true, files }, null, 2) + '\n';
      assert.equal(await readFile(join(cwd, '.agent-prompt-engineer.json'), 'utf8'), receipt);
      for (const name of names) assert.equal(await readFile(join(cwd, name), 'utf8'), study.guide + '\n');
    }
    await work();
  } finally {
    if (installed(b)) run('--undo');
    await check();
  }
}

// Always grade the original independently. The syntax screen alone can
// never certify a fix. Unwrapping does not execute the model's function.
export async function grade(task, answer) {
  const delivery = plainFunction(task.request, answer);
  const candidate = Boolean(plainRepair(task.request));
  const changed = delivery !== answer;
  const raw = /^function\s+solve\s*\(/.test(answer.trim());
  const code = await gradeCode(answer, task.tests);
  const passed = raw && code;
  const delivered = changed ? await gradeCode(delivery, task.tests) : passed;
  const kind = !answer.trim() ? 'empty' : raw ? 'plain' :
    /^\x60{3}(?:js|javascript)?[ \t]*\r?\n[\s\S]+?\r?\n\x60{3}$/i.test(answer.trim()) ? 'fenced' : 'other';
  return { candidate, kind, code, passed, changed, delivered };
}
