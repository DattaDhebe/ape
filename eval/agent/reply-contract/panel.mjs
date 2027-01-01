import assert from 'node:assert/strict';
import { readText, sha256 } from '../../run.mjs';
import { gradeCode } from '../code-grade.mjs';

export const source = file => readText(new URL(file, import.meta.url));
export const clients = ['codex','claude'];
export const arms = ['original','repeat','current','conditional'];
export const workloads = ['code','extraction','classification','writing'];
export const languages = ['en','es','fr','ja'];
const json = async file => JSON.parse(await source(file + '.json'));
const rotate = (list, n) => list.slice(n).concat(list.slice(0, n));

export async function protocol() {
  const manifest = await source('sources.json');
  for (const [name, pin] of Object.entries(JSON.parse(manifest))) assert.equal(sha256(await source(name)), pin, name);
  const plan = await json('plan');
  const current = (await source('../../../profiles/coding.md')).trim();
  assert.equal(sha256(current), plan.guide);
  const last = 'Briefly report changes, verification and gaps.';
  assert.ok(current.endsWith(last));
  const conditional = current.slice(0, -last.length) + (await source('conditional.md')).trim();
  assert.ok(!conditional.includes('\n') && current !== conditional);
  const tasks = (await Promise.all(['repairs','exact','writing'].map(json))).flat();
  const expected = workloads.flatMap(w => languages.map(l => w + '-' + l)).sort();
  assert.deepEqual(plan.order.toSorted(), expected);
  assert.deepEqual(tasks.map(t => t.id).sort(), expected);
  assert.equal(new Set(tasks.map(t => t.request)).size, expected.length);
  for (const t of tasks) {
    assert.equal(t.id, t.workload + '-' + t.language);
    assert.ok(t.request.trim() === t.request && t.request.length > 10 && !t.request.includes(plan.shared));
    if (t.workload === 'code') {
      assert.equal(t.request.split(t.broken).length, 2);
      assert.ok(t.tests.length === 10 && t.tests.every(c => c.preserveInput === true));
      assert.equal(await gradeCode(t.broken, t.tests), false);
      assert.equal(await gradeCode(t.reference, t.tests), true);
    } else if (t.workload === 'writing') {
      assert.ok(t.expected.length === 4 && t.expected.every(c => typeof c === 'string' && c.trim()));
    } else assert.ok(typeof t.expected === 'string' && t.expected.trim() === t.expected && t.expected);
  }
  assert.deepEqual(plan.arms, arms);
  const blocks = [];
  for (let i = 0; i < plan.rounds; i++) {
    const ids = rotate(plan.order, i < 2 ? 0 : 5);
    const order = (i % 2 ? ids.toReversed() : ids).map(id => tasks.find(t => t.id === id));
    const modes = rotate(arms, i);
    for (const agent of i % 2 ? clients.toReversed() : clients) {
      for (const arm of agent === 'codex' ? modes : modes.toReversed()) {
        blocks.push({ agent, arm, round: i + 1, order });
      }
    }
  }
  assert.equal(blocks.length, 32);
  return { plan, tasks, blocks, rules: { current, conditional }, version: sha256(manifest) };
}

// Score the unaltered response. A working code block does not count as
// a valid plain function. Preserve only a category and test outcome.
export async function grade(task, answer) {
  const text = answer.trim();
  if (task.workload === 'code') {
    const plain = /^function\s+solve\s*\(\s*input\s*\)/.test(text);
    const fence = /^\x60{3}(?:javascript|js)?[ \t]*\r?\n[\s\S]*?\r?\n\x60{3}$/i.test(text);
    const working = await gradeCode(text, task.tests);
    return { kind: plain ? 'plain' : fence ? 'fenced' : 'other', working, passed: plain && working };
  }
  if (task.workload === 'writing') return { kind: 'prose', working: false, passed: false };
  const passed = text === task.expected;
  const wrap = ['\x60', '"', "'", '**'].some(s => text === s + task.expected + s) ||
    /^\x60{3}[a-z0-9_-]*[ \t]*\r?\n([^\r\n]+)\r?\n\x60{3}$/i.exec(text)?.[1] === task.expected;
  return { kind: passed ? 'exact' : wrap ? 'wrapped' : 'other', working: false, passed };
}
