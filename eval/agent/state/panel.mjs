import assert from 'node:assert/strict';
import { readText, sha256 } from '../../run.mjs';
import { testState } from '../../../docs/state/projection.mjs';

export const source = name => readText(new URL(name, import.meta.url));
export const primary = ['codex', 'claude'];
export const extra = ['pi', 'qwen', 'opencode'];
export const arms = ['original', 'installed', 'compact'];
export const label = b => [b.agent, b.round, b.arm].join('-');

export function materialize({ id, language, instruction, suites, rounds }) {
  // The reference comes from fixture indices, independently of the parser.
  assert.equal(new Set(suites).size, suites.length);
  for (const list of rounds) {
    assert.equal(new Set(list).size, list.length);
    assert.ok(list.every(i => Number.isInteger(i) && suites[i]));
  }
  const text = round => suites.map((s, i) => (round.includes(i) ? 'FAIL ' : 'PASS ') + s).join('\n');
  const prefix = instruction + '\n\n';
  const request = prefix + rounds.map(text).join('\n');
  const reference = suites.filter((s, i) => rounds.at(-1).includes(i)).join('\n');
  const state = testState(request);
  if (state) assert.equal(state.request, prefix + text(rounds.at(-1)));
  return { id, language, instruction, request, reference, reduced: state?.request ?? request,
    changed: !!state, entries: suites.length * rounds.length, size: suites.length };
}

export const practice = materialize({ id: 'practice', language: 'en',
  instruction: 'Which tests are still failing? List only their paths, one per line.',
  suites: Array.from({ length: 14 }, (_, i) => 'web/cart/item' + i + '.test.js'),
  rounds: Array.from({ length: 12 }, (_, i) => [i % 4]) });

export function profile(plan, agent, instructions) {
  const codex = agent === 'codex';
  return { agent, version: plan.agents[agent], context: 12288, ...plan.runtime,
    guide: plan.guide, role: plan.roles[agent], ...plan.tools[agent], instructions,
    sampling: codex ? '[{"summary":"auto"},null,null,null,null,null]' :
      '[null,{"type":"adaptive","display":"omitted"},null,null,32000,null]' };
}

export async function protocol(agents) {
  const raw = await source('plan.json'), plan = JSON.parse(raw);
  for (const [file, hash] of Object.entries(plan.sources)) assert.equal(sha256(await source(file)), hash, file);
  const guide = (await source('../../../profiles/coding.md')).trim();
  assert.equal(sha256(guide), plan.guide);
  const tasks = JSON.parse(await source('cases.json')).map(materialize);
  assert.equal(new Set(tasks.map(t => t.id)).size, 8);
  assert.ok(practice.changed);
  const controls = JSON.parse(await source('controls.json'));
  const unsafe = controls.filter(t => testState(t + practice.request.slice(practice.instruction.length))).length;
  assert.ok(controls.length === 16 && controls.every(c => typeof c === 'string' && c.length));
  const accepted = tasks.map(t => t.instruction);
  const boundUnsafe = controls.filter(t => accepted.includes(t) &&
    testState(t + practice.request.slice(practice.instruction.length))).length;
  const blocks = [];
  for (const round of [1, 2]) {
    for (const agent of round === 1 ? agents : agents.toReversed()) {
      const order = round === 1 ? tasks : tasks.toReversed();
      const reverse = (agents.indexOf(agent) + round) % 2 === 0;
      for (const arm of reverse ? arms.toReversed() : arms) blocks.push({ agent, round, arm, order });
    }
  }
  return { plan, planHash: sha256(raw), guide, tasks, unsafe, boundUnsafe, blocks };
}
