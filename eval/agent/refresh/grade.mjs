import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gradeCode } from '../code-grade.mjs';
import { correct } from '../local-files/panel.mjs';
import { oneObject } from '../../../profiles/installed-json.mjs';
import { folder, read } from './run.mjs';
import { usage } from './native.mjs';
import { protocol } from './panel.mjs';
import { summarize } from './score.mjs';

const readJSON = async name => JSON.parse(await readFile(join(folder, name + '.json'), 'utf8'));
const save = (name, data) => writeFile(join(folder, name + '.json'), JSON.stringify(data, null, 2) + '\n',
  { flag: 'wx', mode: 0o600 });
const key = ({ task, row }) => JSON.stringify([task.id, row.answer]);
const reviewers = [1, 2, 3];
const written = items => new Map(items.filter(({ task, row }) =>
  task.workload === 'writing' && row.answer.trim()).map(item => [key(item), item]));

async function blind(items) {
  const entries = Array.from(written(items).values());
  const ids = entries.map(() => reviewers.map(() => randomUUID().slice(0, 8)));
  await save('index', ids);
  for (const i of reviewers) {
    const sheet = entries.map(({ task, row }, j) => ({
      id: ids[j][i - 1], instruction: task.instruction, data: task.data, rubric: task.rubric, answer: row.answer,
    }));
    await save('blind-' + i, sheet.sort((a, b) => a.id.localeCompare(b.id)));
  }
  console.log(entries.length, 'distinct nonempty writing answers');
}

async function votesFor(items) {
  const entries = Array.from(written(items).values());
  const ids = await readJSON('index');
  assert.equal(ids.length, entries.length);
  assert.equal(new Set(ids.flat()).size, ids.length * reviewers.length);
  const result = new Map(entries.map(item => [key(item), []]));
  for (const i of reviewers) {
    const sheet = await readJSON('blind-' + i);
    const votes = await readJSON('votes-' + i);
    assert.deepEqual(Object.keys(votes).sort(), ids.map(line => line[i - 1]).sort());
    assert.equal(sheet.length, entries.length);
    for (const [j, item] of entries.entries()) {
      const id = ids[j][i - 1];
      const { task, row } = item;
      assert.deepEqual(sheet.find(r => r.id === id),
        { id, instruction: task.instruction, data: task.data, rubric: task.rubric, answer: row.answer });
      assert.match(votes[id], /^[01]{4}$/);
      result.get(key(item)).push(votes[id]);
    }
  }
  return result;
}

export function majority(votes) {
  return [0, 1, 2, 3].every(i => votes.filter(v => v[i] === '1').length >= 2);
}

export async function grade(task, answer, votes = []) {
  if (!answer.trim()) return 'empty';
  switch (task.workload) {
    case 'writing':
      assert.equal(votes.length, 3);
      return majority(votes) ? 'pass' : 'rubric';
    case 'classification':
      return answer.trim() === task.expected ? 'pass' : 'label';
    case 'code':
      if (!/^function\s+solve\s*\(/.test(answer.trim())) return 'format';
      return await gradeCode(answer, task.tests) ? 'pass' : 'tests';
    case 'extraction': {
      if (correct(answer, task.expected)) return 'pass';
      if (oneObject(answer)) return 'value';
      const fence = /^\x60{3}(?:json)?[ \t]*\r?\n([\s\S]+?)\r?\n\x60{3}$/i.exec(answer.trim());
      return fence && correct(fence[1], task.expected) ? 'fenced' : 'format';
    }
    default: throw Error('Unknown workload.');
  }
}

async function report(items) {
  const votesByAnswer = await votesFor(items);
  const rows = [];
  const pairKey = ({ block: b, task: t }) => [b.agent, b.scenario, b.round, t.id].join('/');
  const pairs = Map.groupBy(items, pairKey);
  for (const item of items) {
    const { block, task, row } = item;
    const { agent, scenario, round, arm } = block;
    const { id, language, workload } = task;
    const { status, answer } = row;
    const pair = pairs.get(pairKey(item));
    assert.equal(pair.length, 2);
    const matched = pair.every(p => p.task.request === task.request && p.row.status !== 'unknown') &&
      (pair.some(p => p.row.status === 'local') || pair[0].row.opening === pair[1].row.opening);
    const votes = votesByAnswer.get(key(item)) ?? [];
    const reason = await grade(task, answer, votes);
    // Strict allowlist. No answers, prompts, packet identifiers or reviewer keys.
    rows.push({ agent, scenario, round, arm, id, language, workload, status, matched,
      pass: reason === 'pass', reason, votes, ...usage(row) });
  }
  const result = summarize(rows);
  await save('results', rows);
  console.log(rows.length, 'attempts', result.length, 'groups');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const study = await protocol();
  const items = [];
  for (const b of study.blocks) items.push(...await read(study, b));
  if (process.argv[2] === '--blind') await blind(items);
  else if (process.argv[2] === '--grade') await report(items);
  else throw Error('Use --blind or --grade.');
}
