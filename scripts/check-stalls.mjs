// Run four isolated native sessions against the practice tool. The loopback
// provider chooses every action, so this proves delivery, not model behavior.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { withFixture } from '../eval/agent/native/fixture.mjs';
import { executable } from '../eval/agent/runtime.mjs';
import { inputDigest } from '../eval/agent/steady/stability.mjs';
import { bridge } from '../eval/agent/workspace/bridge.mjs';
import { advice } from '../profiles/repeated-failure.mjs';

const server = fileURLToPath(new URL('../examples/retry-host.mjs', import.meta.url));
const setup = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const model = 'qwen3:4b-instruct';
const prompt = 'Check the old option in the practice project and tell me which Node version is available.';
const rule = 'Keep the practice project unchanged.';
const steps = ['old', 'old', 'old', 'old', 'version'];
const name = 'check_option';
const full = 'mcp__practice__' + name;
const callID = (agent, index) => (agent === 'codex' ? 'call_' : 'toolu_') + index;

function args(agent, cwd, enabled) {
  const practice = { command: process.execPath, args: [server, enabled ? '--stdio' : '--manual'] };
  if (agent === 'codex') {
    const settings = [
      'analytics.enabled=false', 'features.shell_tool=false', 'features.multi_agent=false',
      'features.goals=false', 'web_search="disabled"', 'features.apps=false',
      'mcp_servers.practice.command=' + JSON.stringify(practice.command),
      'mcp_servers.practice.args=' + JSON.stringify(practice.args),
      'mcp_servers.practice.cwd=' + JSON.stringify(cwd),
      'mcp_servers.practice.required=true', 'mcp_servers.practice.tools.check_option.approval_mode="approve"',
    ];
    return ['exec', '--oss', '--local-provider', 'ollama', '--model', model, '--ephemeral',
      '--sandbox', 'read-only', '--json', ...settings.flatMap(s => ['-c', s]), '-'];
  }
  return ['-p', '--model', model, '--output-format', 'json', '--no-session-persistence', '--tools', '',
    '--strict-mcp-config', '--mcp-config', JSON.stringify({ mcpServers: { practice } }),
    '--allowedTools', full, '--setting-sources', 'project', '--permission-mode', 'dontAsk',
    '--disable-slash-commands', '--max-turns', String(steps.length + 1)];
}

function respond(res, agent, index) {
  const action = steps[index];
  const id = callID(agent, index);
  const json = JSON.stringify({ option: action });
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  function send(type, fields) {
    res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...fields }) + '\n\n');
  }
  if (agent === 'codex') {
    const item = action ? { type: 'function_call', namespace: 'mcp__practice', name,
      id: 'fc_' + index, call_id: id, arguments: json } :
      { type: 'message', role: 'assistant', id: 'msg_final',
        content: [{ type: 'output_text', text: process.version, annotations: [] }] };
    const response = { id: 'resp_' + index, object: 'response', model, status: 'in_progress', output: [] };
    send('response.created', { response });
    send('response.output_item.added', { item: { ...item, ...(action ? { arguments: '' } : { content: [] }) }, output_index: 0 });
    send(action ? 'response.function_call_arguments.delta' : 'response.output_text.delta',
      { delta: action ? json : process.version, item_id: item.id, output_index: 0, content_index: 0 });
    send('response.output_item.done', { item, output_index: 0 });
    send('response.completed', { response: { ...response, output: [item], status: 'completed',
      usage: { input_tokens: 16, output_tokens: 8, total_tokens: 24, input_tokens_details: { cached_tokens: 0 } } } });
  } else {
    send('message_start', { message: { type: 'message', id: 'msg_' + index, model, role: 'assistant',
      content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 16, output_tokens: 0 } } });
    send('content_block_start', { index: 0, content_block: action ?
      { type: 'tool_use', id, name: full, input: {} } : { type: 'text', text: '' } });
    send('content_block_delta', { index: 0, delta: action ?
      { type: 'input_json_delta', partial_json: json } : { type: 'text_delta', text: process.version } });
    send('content_block_stop', { index: 0 });
    send('message_delta', { delta: { stop_reason: action ? 'tool_use' : 'end_turn', stop_sequence: null },
      usage: { output_tokens: 8 } });
    send('message_stop', {});
  }
  res.end();
}

// Match every tool call and result by native ID on the very next input
// and every later input. Replayed history must never create extra advice.
function checkInput(agent, packet, index, enabled, coding) {
  const codex = agent === 'codex';
  const messages = codex ? packet.input : packet.messages;
  const contains = text => JSON.stringify(packet).split(JSON.stringify(text).slice(1, -1)).length - 1;
  assert.equal(contains(advice), Number(enabled && index >= 3), 'Unexpected advisory count.');
  assert.equal(contains(rule), 1, 'Existing rule changed.');
  assert.equal(contains(coding), 1, 'Missing or repeated APE rule.');
  assert.equal(contains(prompt), 1, 'Missing or repeated request.');
  assert.ok(!packet.previous_response_id);
  if (!index) {
    assert.ok(!messages.some(m => m.role === 'assistant'));
    assert.ok(messages.findLast(m => m.role === 'user')?.content.at(-1)?.text === prompt);
  }
  const tools = codex ? packet.tools.find(t => t.name === 'mcp__practice')?.tools : packet.tools;
  assert.deepEqual(tools?.map(t => t.name), [codex ? name : full]);
  const parts = role => messages.flatMap(m => m.role === role && Array.isArray(m.content) ? m.content : []);
  const calls = codex ? messages.filter(m => m.type === 'function_call') :
    parts('assistant').filter(p => p.type === 'tool_use');
  const results = codex ? messages.filter(m => m.type === 'function_call_output') :
    parts('user').filter(p => p.type === 'tool_result');
  assert.equal(calls.length, index);
  assert.equal(results.length, index);
  for (const [i, result] of results.entries()) {
    const call = calls[i];
    const id = callID(agent, i);
    const failed = steps[i] === 'old';
    assert.equal(codex ? call.call_id : call.id, id);
    assert.equal(codex ? result.call_id : result.tool_use_id, id);
    assert.equal(call.name, codex ? name : full);
    if (codex) assert.equal(call.namespace, 'mcp__practice');
    else assert.equal(result.is_error ?? false, failed);
    assert.deepEqual(codex ? JSON.parse(call.arguments) : call.input, { option: steps[i] });
    const payload = codex ? result.output : result.content;
    const text = Array.isArray(payload) ? payload.map(p => {
      assert.equal(p.type, codex ? 'input_text' : 'text');
      assert.equal(typeof p.text, 'string');
      return p.text;
    }).join('\n') : payload;
    const expected = failed ? 'node: bad option: --ape-obsolete' + (enabled && i === 2 ? '\n' + advice : '') : process.version;
    assert.equal(typeof text, 'string');
    const actual = codex ? text.replace(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/, '') : text;
    assert.ok(actual === expected, 'Unexpected ' + agent + ' result for ' + id + '.');
  }
}

export async function checkStalls(agent) {
  if (!['codex', 'claude'].includes(agent)) throw new Error('Expected codex or claude.');
  const coding = (await readFile(new URL('../profiles/coding.md', import.meta.url), 'utf8')).trim();
  const digests = [];
  await withFixture(async open => {
    // Both arms use the baseline fixture so no prompt hook is installed.
    for (const enabled of [false, true]) await open(agent, 'baseline', async ({ cwd, env }) => {
      const guide = join(cwd, agent === 'codex' ? 'AGENTS.md' : 'CLAUDE.md');
      await writeFile(guide, rule + '\n', { flag: 'wx' });
      for (const flag of ['--yes', '--check']) {
        execFileSync(process.execPath, [setup, 'setup', '--agent', agent, flag],
          { cwd, env, windowsHide: true, stdio: 'ignore' });
      }
      const installed = await readFile(guide, 'utf8');
      const run = url => new Promise(resolve => {
        const settings = { ...env, CODEX_OSS_BASE_URL: url + '/v1', ANTHROPIC_BASE_URL: url,
          ANTHROPIC_MODEL: model, ANTHROPIC_DEFAULT_HAIKU_MODEL: model, CLAUDE_CODE_SUBAGENT_MODEL: model };
        const child = execFile(executable(agent), args(agent, cwd, enabled), { cwd, env: settings, windowsHide: true,
          timeout: 60000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => resolve({ ok: !err, stdout }));
        child.stdin.on('error', () => {});
        child.stdin.end(prompt);
      });
      const limit = steps.length + 1;
      const result = await bridge({ agent, model, run, limit }, ({ packet, index, res }) => {
        checkInput(agent, packet, index, enabled, coding);
        if (!index) digests.push(inputDigest(agent, packet));
        respond(res, agent, index);
      });
      assert.ok(result.ok && !result.capped && result.count === limit, 'Client failed to finish the probe.');
      const last = agent === 'codex' ? result.stdout.trim().split('\n').map(line => JSON.parse(line))
        .findLast(e => e.type === 'item.completed' && e.item.type === 'agent_message')?.item.text :
        JSON.parse(result.stdout).result;
      assert.ok(last === process.version, 'Missing final reply.');
      assert.ok(await readFile(guide, 'utf8') === installed, 'Project instructions changed.');
    });
  });
  assert.ok(digests.length === 2 && digests[0] === digests[1], 'Unmatched initial inputs or settings.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values: { agent } } = parseArgs({ options: { agent: { type: 'string', default: 'both' } } });
  for (const client of agent === 'both' ? ['codex', 'claude'] : [agent]) {
    await checkStalls(client);
    console.log(client, 'matched inputs, four failures, one advisory on the third only when enabled, and a successful version check.');
  }
}
