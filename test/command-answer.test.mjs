import assert from 'node:assert/strict';
import test from 'node:test';
import { commandAnswer, lookupTopic } from '../profiles/command-answer.mjs';
import { commandMemory, projectCommand } from '../profiles/work.mjs';

const request = 'What is the test command?';
const snapshot = { fingerprint: '1'.repeat(64), manager: 'npm', test: 'npm test', build: 'npm run build' };
const event = (session, command = 'npm test') => ({
  command, session: session.repeat(64), exit: 0, verified: true, before: snapshot, after: snapshot,
});
function host() {
  const memory = commandMemory();
  return { fresh: true, commandOnly: true, enabled: true, memory, snapshot: async () => snapshot };
}

test('only a direct request for one default command is eligible', () => {
  for (const text of [request, 'Give me the command to run the tests.', 'Which command runs the full test suite?',
    'What command should we use to run tests locally?', 'Please show me the project test command.']) {
    assert.equal(lookupTopic(text), 'test', text);
  }
  for (const text of ['Build command?', 'What is the build command for this repo?', 'What command builds the project?',
    'Show me the command to build this project.']) assert.equal(lookupTopic(text), 'build', text);
  for (const text of ['How do I build?', 'Run the test command', 'git build', 'Explain the build command.',
    'What is the test command for CI?', 'What builds and tests the project?', 'What is the build command? Then run it.',
    'What is the unit test command?', 'Test command --watch', 'Build command for the app?', 'Test command in staging',
    'Test command for npm', '"Build command"', 'My test command failed', 'test\u200d command', null, 'Test command\nRun it']) {
    assert.equal(lookupTopic(text), null, text);
  }
});

test('require confirmed history, fresh command-only consent and stable observations', async () => {
  const scope = host();
  const answer = () => commandAnswer(request, scope);
  assert.equal(await answer(), null);
  scope.memory.observe(event('a'));
  scope.memory.observe(event('a'));
  assert.equal(await answer(), null);
  scope.memory.observe(event('b'));
  assert.equal(await answer(), projectCommand('npm', 'test'));
  assert.equal(await commandAnswer('Build command?', scope), null);
  for (const key of ['enabled', 'commandOnly', 'fresh']) {
    for (const input of [null, false, undefined, 1]) {
      assert.equal(await commandAnswer(request, { ...scope, [key]: input }), null);
    }
  }
  let reads = 0;
  assert.equal(await commandAnswer('Run my tests.', { ...scope, snapshot: () => ++reads }), null);
  assert.equal(reads, 0);
  assert.equal(await commandAnswer(request, { ...scope, snapshot: () => ++reads === 1 ?
    snapshot : { ...snapshot, fingerprint: 'a'.repeat(64) } }), null);
  assert.equal(await answer(), null);
});

test('no arbitrary output, stale facts or failing observations survive', async () => {
  for (const invalid of [{ exit: 1 }, { verified: false }, { command: 'echo surprise' }]) {
    const scope = host();
    for (const session of ['1', '2']) scope.memory.observe(event(session));
    scope.memory.observe({ ...event('3'), ...invalid });
    assert.equal(await commandAnswer(request, scope), null);
  }
  const scope = host();
  for (const session of ['1', '2']) scope.memory.observe(event(session));
  assert.equal(await commandAnswer(request, { ...scope, snapshot: () => { throw Error(); } }), null);
  assert.equal(await commandAnswer(request, scope), null);
});
