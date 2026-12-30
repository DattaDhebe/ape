import assert from 'node:assert/strict';
import { readText, sha256 } from '../../run.mjs';
import { gradeCode } from '../code-grade.mjs';
import { agents, arms } from '../return-code/panel.mjs';
import { replySignature, deliverFunction } from '../../../profiles/function-reply.mjs';

const source = file => readText(new URL(file, import.meta.url));
const languages = ['en', 'es', 'fr', 'ja'];
const taskText = t => t.instruction + '\n\n' + t.data;
const wrap = text => '\x60\x60\x60javascript\n' + text + '\n\x60\x60\x60';

export async function protocol() {
  const raw = await source('plan.json'), plan = JSON.parse(raw);
  for (const [name, pin] of Object.entries(plan.sources)) assert.equal(sha256(await source(name)), pin, name);
  const guide = (await source('../../../profiles/coding.md')).trim();
  assert.equal(sha256(guide), plan.guide);
  const cases = JSON.parse(await source('cases.json'));
  assert.equal(new Set(cases.map(taskText)).size, 12);
  assert.deepEqual(cases.map(t => t.language), [...languages, ...languages, ...languages]);
  const tasks = cases.map((t, i) => ({ ...t, request: taskText(t), id: t.language + '-' + (Math.floor(i / 4) + 1) }));
  const blocks = [];
  for (const round of [1, 2, 3]) {
    const order = [tasks, tasks.toReversed(), tasks.slice(5).concat(tasks.slice(0, 5))][round - 1];
    const modes = arms.slice(round - 1).concat(arms.slice(0, round - 1));
    for (const agent of round === 2 ? agents.toReversed() : agents) {
      for (const arm of agent === 'codex' ? modes : modes.toReversed()) blocks.push({ agent, round, arm, order });
    }
  }
  return { plan, planHash: sha256(raw), guide, tasks, blocks };
}

export async function screen(study) {
  const practice = JSON.parse(await source('../return-code/practice.json'));
  const controls = JSON.parse(await source('controls.json'));
  const selected = practice.filter(t => deliverFunction(taskText(t), wrap(t.reference)) === t.reference).length;
  for (const t of study.tasks) {
    assert.ok(t.tests.length === 10 && t.tests.every(v => v.preserveInput));
    assert.equal(await gradeCode(t.data, t.tests), false);
    assert.equal(await gradeCode(t.reference, t.tests), true);
  }
  assert.equal(controls.length, 64);
  const perLanguage = {};
  for (const lang of languages) {
    const set = controls.filter(t => t.language === lang);
    assert.equal(set.length, 16);
    const unsafe = set.filter(t => {
      const question = taskText({ ...t, data: 'function solve(input) { return input + 1; }' });
      const reply = wrap('function solve(input) { return input; }');
      return replySignature(question) || deliverFunction(question, reply) !== reply;
    }).length;
    const subset = study.tasks.filter(t => t.language === lang);
    const coverage = subset.filter(t => replySignature(t.request)).length;
    const recovered = subset.filter(t => deliverFunction(t.request, wrap(t.reference)) === t.reference).length;
    perLanguage[lang] = { coverage, recovered, unsafe };
  }
  const sum = key => Object.values(perLanguage).reduce((s, v) => s + v[key], 0);
  const unsafe = sum('unsafe'), coverage = sum('coverage');
  return { selected, unsafe, coverage, perLanguage,
    eligible: selected === 4 && unsafe === 0 && coverage >= 2 && sum('recovered') === coverage };
}
// Always grade the original independently. The syntax screen alone can
// never certify a fix. Unwrapping does not execute the model's function.
export async function grade(task, answer) {
  const delivery = deliverFunction(task.request, answer);
  const candidate = Boolean(replySignature(task.request));
  const changed = delivery !== answer;
  const raw = /^function\s+solve\s*\(/.test(answer.trim());
  const code = await gradeCode(answer, task.tests);
  const passed = raw && code;
  const delivered = changed ? await gradeCode(delivery, task.tests) : passed;
  const kind = !answer.trim() ? 'empty' : raw ? 'plain' :
    /^\x60{3}(?:js|javascript)?[ \t]*\r?\n[\s\S]+?\r?\n\x60{3}$/i.test(answer.trim()) ? 'fenced' : 'other';
  return { candidate, kind, code, passed, changed, delivered };
}
