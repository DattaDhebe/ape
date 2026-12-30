import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readText, sha256 } from '../../run.mjs';
import { gradeCode } from '../code-grade.mjs';
import { correct } from '../local-files/panel.mjs';
import { withProject } from '../prefix/probe.mjs';
import { guardedQuery } from '../../../profiles/guarded-query.mjs';
import { recordRequest } from '../../../profiles/recurring.mjs';

const source = file => readText(new URL(file, import.meta.url));
const languages = ['en', 'es', 'fr', 'ja'];
const other = ['code', 'classification', 'writing'];
const reverse = (values, flag) => flag ? values.slice().reverse() : values;
export const setup = async (cwd, plan) => {
  for (const name of ['AGENTS.md', 'CLAUDE.md']) await writeFile(join(cwd, name), plan.rule);
};

export function schedule({ project, controls }, { scenario, round }) {
  const { file, language, fields, key } = project;
  const rows = structuredClone(project.rows);
  const order = round === 1 ? [0, 'code', 2, 'classification', 1, 'writing', 3] :
    [3, 'writing', 0, 'classification', 2, 'code', 1];
  return order.map(index => {
    const id = language + '-' + index;
    if (typeof index === 'string') {
      const task = controls.find(c => c.workload === index);
      return { id, ...task, direct: false, request: recordRequest(task.instruction, task.data) };
    }
    const { request: instruction, expected } = structuredClone(project.questions[index]);
    const edit = index === 1 && scenario === 'changed';
    const target = rows.filter(r => instruction.includes(r[key]));
    assert.equal(target.length, 1);
    if (edit) {
      const field = fields[0];
      assert.ok(Number.isSafeInteger(expected[field]));
      expected[field] += 7;
      target[0][field] += 7;
    }
    for (const [field, value] of Object.entries(expected)) assert.equal(target[0][field], value);
    const data = JSON.stringify(rows);
    return { id, workload: 'extraction', language, file, instruction, expected, edit, data,
      direct: index < 2 && !edit, request: recordRequest(instruction, data) };
  });
}

export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [file, hash] of Object.entries(plan.sources)) assert.equal(sha256(await source(file)), hash, file);
  assert.equal(sha256(plan.rule.trimEnd()), plan.guide);
  const projects = JSON.parse(await source('projects.json'));
  const controls = JSON.parse(await source('controls.json'));
  assert.deepEqual(projects.map(p => p.language), languages);
  assert.equal(new Set(projects.map(p => p.file)).size, 4);
  assert.equal(controls.length, 12);
  const entries = projects.map(project => {
    const subset = controls.filter(c => c.language === project.language);
    assert.deepEqual(subset.map(c => c.workload), other);
    assert.match(project.file, /^[a-z]+\.json$/);
    assert.equal(project.rows.length, 5);
    assert.equal(project.questions.length, 4);
    assert.equal(subset[0].tests.length, 10);
    assert.ok(subset[0].tests.every(t => t.preserveInput));
    assert.equal(typeof subset[1].expected, 'string');
    assert.equal(subset[2].rubric.length, 4);
    return { project, controls: subset };
  });
  const blocks = [];
  for (const round of [1, 2]) {
    const back = round === 2;
    for (const scenario of reverse(['stable', 'changed'], back)) {
      for (const agent of reverse(['codex', 'claude'], back)) {
        const swap = (agent === 'claude') !== (scenario === 'changed');
        for (const arm of reverse(['baseline', 'local'], swap !== back)) {
          const b = { agent, scenario, round, arm };
          blocks.push({ ...b, projects: reverse(entries, back).map(entry =>
            ({ project: entry.project, tasks: schedule(entry, b) })) });
        }
      }
    }
  }
  return { plan, planHash: sha256(raw), entries, blocks };
}

export async function reset(cwd, entries) {
  for (const { project: p } of entries) await writeFile(join(cwd, p.file), JSON.stringify(p.rows));
}

// Emulate one owner approval of a public example. No evaluation question,
// expected result or subsequent data version enters the selector.
export async function approve(cwd, p) {
  const query = await guardedQuery(cwd, p.file, p.example, draft =>
    draft.file === p.file && draft.selector === p.key &&
    JSON.stringify(draft.fields) === JSON.stringify(p.fields));
  if (!query || !(await query.answer(p.example))) throw Error('Unconfirmed example.');
  return query;
}

export async function dispatch(cwd, query, task) {
  if (task.file) {
    const path = join(cwd, task.file);
    if (task.edit) await writeFile(path, task.data);
    if (await readFile(path, 'utf8') !== task.data) throw Error('Mismatched attachment.');
  }
  const hit = await query?.answer(task.instruction);
  if (Boolean(hit) !== Boolean(query && task.direct) || (hit && hit.path !== task.file)) {
    throw Error('Routing gate failed.');
  }
  return hit?.text;
}

export async function verify(study) {
  for (const { controls: [t] } of study.entries) {
    assert.equal(await gradeCode(t.data, t.tests), false);
    assert.equal(await gradeCode(t.reference, t.tests), true);
  }
  let hits = 0, misses = 0;
  await withProject(async cwd => {
    await setup(cwd, study.plan);
    for (const b of study.blocks.filter(b => b.arm === 'local' && b.agent === 'codex')) {
      await reset(cwd, study.entries);
      for (const { project, tasks } of b.projects) {
        const query = await approve(cwd, project);
        try {
          for (const task of tasks) {
            const answer = await dispatch(cwd, query, task);
            if (task.direct) {
              assert.ok(correct(answer, task.expected));
              hits++;
            } else misses++;
          }
        } finally { query.close(); }
      }
    }
  });
  assert.deepEqual([hits, misses], [24, 88]);
  return { hits, misses };
}
