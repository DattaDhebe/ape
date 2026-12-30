import assert from 'node:assert/strict';
import test from 'node:test';
import { handoff, observe, start, train } from '../docs/state/semantic.mjs';
import { testState } from '../docs/state/projection.mjs';
import { validation } from '../eval/agent/state/intent.mjs';
import { materialize, primary, profile, protocol, source } from '../eval/agent/state/panel.mjs';
import { projectState } from '../profiles/test-state.mjs';
import { candidate } from '../profiles/semantic-state.mjs';
import { sha256 } from '../eval/run.mjs';

const study = await protocol(primary);
const { tasks, plan, guide } = study;
const [example] = JSON.parse(await source('cases.json'));
const classify = train(JSON.parse(await source('training.json')));
const allow = tasks.map(t => t.instruction);
const current = { classify, data: { profiles: { claude: { instructions: allow } } } };

test('replay has the same exact request as the measured projection in all eight histories', async () => {
  assert.equal(study.unsafe, 1);
  assert.equal(study.boundUnsafe, 0);
  const { results, replay, rejectedControls } = await validation();
  assert.ok(replay.every(t => t.same));
  assert.equal(rejectedControls, 16);
  assert.deepEqual(results.map(r => [r.current, r.history, r.gatedCurrent, r.gatedHistory]),
    [[4, 3, 0, 0], [4, 2, 0, 0], [4, 2, 0, 0], [4, 2, 0, 0]]);
  for (const t of tasks) {
    for (const eol of ['\n', '\r\n']) {
      const input = t.request.replaceAll('\n', eol);
      const value = candidate(input, current);
      assert.equal(value.request, t.reduced.replaceAll('\n', eol));
      assert.equal(value.latest.filter(s => s.startsWith('FAIL ')).map(s => s.slice(5)).join('\n'), t.reference);
    }
  }
});

test('only the task and latest verified observation survive the state transition across invocations', () => {
  let state = start(example.instruction, classify);
  const lines = (n, changed = false) => example.suites.map((path, i) =>
    (i === n ? 'FAIL ' : 'PASS ') + (changed && i === 1 ? 'other/sub/new.test.js' : path));
  for (let i = 0; i < 16; i++) {
    const run = lines(i);
    const previous = state;
    state = observe(JSON.parse(JSON.stringify(previous)), run);
    assert.equal(previous.runs, i);
    assert.equal(state.runs, i + 1);
    assert.equal(state.question, example.instruction);
    assert.deepEqual(state.latest, run);
    run.fill('edited');
    assert.deepEqual(state.latest, lines(i));
    assert.equal(state.failures, 1);
    assert.equal(observe(state, lines(i, true)), null);
    assert.equal(observe(state, lines(i).reverse()), null);
    assert.equal(observe(state, lines(i).slice(1)), null);
  }
  assert.equal(observe(state, lines(0)), null);
});

test('history, unknown wording, partial runs, malformed paths and exceptions stay intact', async () => {
  const original = tasks[0].request, log = original.slice(example.instruction.length);
  for (const t of JSON.parse(await source('controls.json'))) assert.equal(candidate(t + log, current), null);
  for (const input of [
    'Which paths still fail? Give me one per line.' + log, example.instruction + ' Except billing.' + log,
    original.slice(0, original.lastIndexOf('\n')), original + '\nwarning', original.replace('PASS ', 'SKIP '),
    original.replace('shop/', '../'), original.replace('shop/', 'app/'), original.replace('shop/', '\u200bshop/'),
    original.replace('\n\n', '\r\n\n'), original + '\0', original.repeat(4),
    materialize({ ...example, rounds: [...example.rounds.slice(0,-1), []] }).request,
    materialize({ ...example, rounds: [...example.rounds.slice(0,-1), [1, 2, 3]] }).request,
  ]) assert.equal(candidate(input, current), null);
  assert.equal(candidate(original, { ...current, classify: () => 'history' }), null);
  assert.equal(handoff('', classify), null);
  assert.equal(testState(null), null);
});

function packet(agent) {
  const request = tasks[0].request;
  const codex = agent === 'codex';
  const content = text => ({ text, type: codex ? 'input_text' : 'text' });
  const item = (role, ...text) => ({ role, type: 'message', content: text.map(content) });
  const original = codex ?
    { model: plan.runtime.model, input: [item('developer', 'role', 'other', 'end'), item('user', guide), item('user', request)] } :
    { model: plan.runtime.model, system: [content('header'), content('agent'), content('role')],
      messages: [item('user', guide, request),item('system', 'Keep this reminder.')] };
  const policy = { ...profile(plan, agent, allow), sampling: '[null,null,null,null,null,null]',
    role: sha256('role'), toolsHash: sha256('[]') };
  return { event: { agent, request, runtime: { ...plan.runtime }, source: guide, original }, policy };
}

for (const agent of primary) test(agent + ' checks actual model and tools on each request and respects model changes', () => {
  const { event, policy } = packet(agent);
  const before = structuredClone(event.original);
  const apply = () => projectState(event, plan.agents[agent], policy);
  const selected = apply();
  assert.notEqual(selected, event.original);
  const messages = selected.input || selected.messages;
  const part = messages.findLast(m => m.role === 'user').content.at(-1);
  assert.equal(part.text, tasks[0].reduced);
  part.text = tasks[0].request;
  assert.deepEqual(selected, before);
  assert.deepEqual(event.original, before);
  for (const [obj, key, bad] of [
    [event, 'agent', 'unsupported'], [event.runtime, 'digest', 'other'], [event.runtime, 'ollama', 'unknown'],
    [event.runtime, 'model', 'other'], [event.original, 'model', 'claude-opus-4-5'], [event.original,'tools',[{}]],
    [event.original,'temperature',0.5], [event,'source',guide + '\nNew rule'], [policy,'context',4096],
    [policy,'role','unknown'], [policy,'instructions',[]], [policy,'version','unverified'],
  ]) {
    const original = obj[key];
    obj[key] = bad;
    assert.equal(apply(), event.original, key);
    if (original === undefined) delete obj[key];
    else obj[key] = original;
  }
  assert.notEqual(apply(), event.original);
});
