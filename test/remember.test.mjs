import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { runAsk } from '../ask.mjs';
import { requestKey } from '../profiles/remember.mjs';

const model = 'qwen3:4b-instruct';
const request = 'Give the total of 3 and 4. Return one number.';
const guide = 'Keep units unchanged.';
const versions = { codex: 'codex-cli 0.177.4', claude: '2.1.351 (Claude Code)' };
const key = turn => requestKey(turn, '/work/shop', versions[turn.agent]);

function fixture(agent, launch = 1, question = request) {
  const id = n => '11111111-2222-4333-8444-' + String(launch * 100 + n).padStart(12, '0');
  const runtime = { model, digest: 'e'.repeat(64), ollama: '0.40.22' };
  const original = { model, stream: true, tools: [] };
  if (agent === 'codex') {
    const part = (role, n, text) => ({
      type: 'message', role, id: 'msg_' + id(n), content: [{ type: 'input_text', text }],
    });
    const ids = { root_turn_id: id(1), session_id: id(2), thread_id: id(3), turn_id: id(4) };
    const meta = { ...ids, 'x-codex-installation-id': id(5), 'x-codex-window-id': id(6) + ':0',
      'x-codex-turn-metadata': JSON.stringify({ ...ids, installation_id: id(5), window_id: id(6) + ':0',
        context_window_id: id(7), turn_started_at_unix_ms: 1700000000000 + launch,
        turn_trigger: 'user', sandbox_mode: 'read-only', model }) };
    Object.assign(original, {
      input: [part('developer', 8, 'Check the answer.'), part('user', 9, guide), part('user', 10, question)],
      tools: [{ type: 'function', name: 'view_image' }], tool_choice: 'auto',
      reasoning: { effort: 'medium' }, store: false, prompt_cache_key: id(11),
      client_metadata: launch === 1 ? meta : Object.fromEntries(Object.entries(meta).reverse()),
    });
  } else {
    const part = text => ({ type: 'text', text });
    Object.assign(original, {
      system: [part('Check the answer.')], max_tokens: 1024, thinking: { type: 'adaptive' },
      messages: [{ role: 'user', content: [part(guide), part(question)] },
        { role: 'system', content: [part('Use only the supplied details.')] }],
      metadata: { user_id: JSON.stringify({ device_id: String(launch).repeat(64), account_uuid: '',
        session_id: id(1), cc_entrypoint: 'cli' }) },
    });
  }
  return { agent, original, runtime, request: question, source: guide };
}

for (const agent of Object.keys(versions)) {
  test(agent + ' fresh session identifiers leave the exact reply key stable and the outbound request intact', () => {
    const first = fixture(agent), next = fixture(agent, 2);
    const before = structuredClone([first, next]);
    const expected = key(first);
    assert.match(expected, /^[a-f0-9]{64}$/);
    assert.equal(key(next), expected);
    assert.deepEqual([first, next], before);
    assert.notEqual(requestKey(first, '/work/other', versions[agent]), expected);
    assert.notEqual(requestKey(first, '/work/shop', 'different CLI'), expected);
    for (const question of [request + ' ', request.toLowerCase(), request.replace('3', '9')]) {
      assert.notEqual(key(fixture(agent, 2, question)), expected);
    }
    for (const change of [
      t => t.runtime.digest = 'd'.repeat(64), t => t.runtime.ollama = '0.40.23', t => t.source += '\n',
      t => t.original.tools.push({ type: 'function', name: 'different' }),
      t => t.original.new_field = 'unrecognized',
    ]) {
      const other = fixture(agent, 2);
      change(other);
      assert.notEqual(key(other), expected);
    }
  });

  test(agent + ' skips reuse for invalid layouts and requests outside the exact UTF-8 byte limit', () => {
    assert.match(key(fixture(agent, 1, 'é'.repeat(8192))), /^[a-f0-9]{64}$/);
    for (const value of ['', '  ', 'x\0y', 'x\x1by', '\ud800', 'é'.repeat(8192) + 'x']) {
      assert.equal(key(fixture(agent, 1, value)), undefined);
    }
    for (const change of [
      t => t.original.stream = false, t => t.original.previous_response_id = 'earlier',
      t => t.request += ' extra', t => t.runtime.digest = 'short', t => t.runtime.model = 'other',
      t => t.original.model = 'other', t => t.source = null,
      t => (t.original.input ?? t.original.messages).push({ role: 'assistant', content: [] }),
      t => (t.original.input ?? t.original.messages)[0].content[0].type = 'image',
    ]) {
      const other = fixture(agent);
      change(other);
      assert.equal(key(other), undefined);
    }
  });
}

test('Codex keeps developer text, reasoning, triggers and unfamiliar identifiers in the comparison', () => {
  const expected = key(fixture('codex'));
  for (const change of [
    p => p.input[0].content[0].text += ' More detail.',
    p => p.input[1].content[0].text += '\n',
    p => p.input[2].id = 'msg_unrecognized',
    p => p.reasoning.effort = 'high',
    p => p.tool_choice = 'none',
    p => p.client_metadata.session_id = 'custom',
    p => p.client_metadata.unrecognized = 'new context',
    p => p.prompt_cache_key = 'custom',
  ]) {
    const turn = fixture('codex', 2);
    change(turn.original);
    assert.notEqual(key(turn), expected);
  }
  for (const change of [{ turn_trigger: 'timer' }, { sandbox_mode: 'different' }, { unknown: 'value' }]) {
    const turn = fixture('codex', 2);
    const meta = turn.original.client_metadata;
    const data = JSON.parse(meta['x-codex-turn-metadata']);
    meta['x-codex-turn-metadata'] = JSON.stringify({ ...data, ...change });
    assert.notEqual(key(turn), expected);
  }
  const bad = fixture('codex');
  bad.original.client_metadata['x-codex-turn-metadata'] = 'invalid';
  assert.equal(key(bad), undefined);
});

test('Claude Code binds both system channels, project context, thinking settings and extra metadata', () => {
  const expected = key(fixture('claude'));
  for (const change of [
    p => p.system[0].text += ' New policy.',
    p => p.messages[0].content[0].text += ' New project guide.',
    p => p.messages[1].content[0].text += ' New trailing rule.',
    p => p.messages.pop(),
    p => p.thinking.type = 'disabled',
    p => p.max_tokens++,
    p => p.metadata.unknown = 'new context',
  ]) {
    const turn = fixture('claude', 2);
    change(turn.original);
    assert.notEqual(key(turn), expected);
  }
  for (const change of [{ account_uuid: 'new' }, { cc_entrypoint: 'new' }, { session_id: 'custom' },
    { device_id: 'custom' }, { extra: true }]) {
    const turn = fixture('claude', 2);
    const meta = turn.original.metadata;
    meta.user_id = JSON.stringify({ ...JSON.parse(meta.user_id), ...change });
    assert.notEqual(key(turn), expected);
  }
  const bad = fixture('claude');
  bad.original.metadata.user_id = 'invalid';
  assert.equal(key(bad), undefined);
});

test('reply reuse requires a single explicit 4B tracking selection and rejects full mode', async () => {
  for (const flags of [[], ['--4b'], ['--track'], ['--track', '--4b', '--full'],
    ['--track', '--4b', '--reuse'], ['--4b', '--track', '--unknown']]) {
    await assert.rejects(runAsk(['codex', '--reuse', ...flags]), /codex\|claude --4b --track --reuse/);
  }
});

test('piped prompts cannot opt into interactive reply storage through the packaged entry point', () => {
  const entry = fileURLToPath(new URL('../entry.mjs', import.meta.url));
  for (const agent of Object.keys(versions)) {
    const child = spawnSync(process.execPath, [entry, 'ask', agent, '--track', '--reuse', '--4b'], {
      input: 'private value\n/keep\n', encoding: 'utf8', windowsHide: true, timeout: 10000,
    });
    assert.ifError(child.error);
    assert.equal(child.status, 1);
    assert.equal(child.stdout, '');
    assert.match(child.stderr, /interactive terminal/);
    assert.doesNotMatch(child.stderr, /private value/);
  }
});
