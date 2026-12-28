// Two fresh, isolated clients. The loopback provider asks for a test,
// inspects the exact result in the next request and ends the turn. No model.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withFixture } from '../eval/agent/native/fixture.mjs';
import { executable } from '../eval/agent/runtime.mjs';
import { rule } from '../eval/agent/workspace/client.mjs';
import { bridge } from '../eval/agent/workspace/bridge.mjs';
import { cli, files, installed, manifest } from './regression-fixture.mjs';

const model = 'qwen3:4b-instruct';
const request = 'Check the studio calendar change with the project tests and tell me if anything broke.';
const answer = 'The extra calendar check failed.';
const repo = { command: process.execPath, args: [fileURLToPath(new URL('./regression-fixture.mjs', import.meta.url))] };

function client(agent, cwd) {
  if (agent === 'codex') {
    const settings = ['analytics.enabled=false', 'features.shell_tool=false', 'features.multi_agent=false',
      'features.goals=false', 'web_search="disabled"', 'features.apps=false',
      'mcp_servers.repo.command=' + JSON.stringify(repo.command),
      'mcp_servers.repo.args=' + JSON.stringify(repo.args),
      'mcp_servers.repo.cwd=' + JSON.stringify(cwd), 'mcp_servers.repo.required=true',
      'mcp_servers.repo.tools.check.approval_mode="approve"'];
    return ['exec', '--oss', '--local-provider', 'ollama', '--model', model, '--ephemeral',
      '--sandbox', 'read-only', '--json', ...settings.flatMap(s => ['-c', s]), '-'];
  }
  assert.equal(agent, 'claude');
  return ['-p', '--model', model, '--output-format', 'json', '--no-session-persistence', '--tools', '',
    '--strict-mcp-config', '--mcp-config', JSON.stringify({ mcpServers: { repo } }),
    '--allowedTools', 'mcp__repo__check', '--setting-sources', 'project', '--permission-mode', 'dontAsk',
    '--disable-slash-commands', '--max-turns', '2'];
}

function respond(res, codex, index) {
  const tool = index === 0;
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const send = (type, fields) => res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...fields }) + '\n\n');
  if (codex) {
    const item = tool ? { type: 'function_call', namespace: 'mcp__repo', name: 'check',
      id: 'fc_0', call_id: 'call_0', arguments: '{}' } :
      { type: 'message', role: 'assistant', id: 'msg_final',
        content: [{ type: 'output_text', text: answer, annotations: [] }] };
    const response = { id: 'resp_' + index, object: 'response', model, status: 'in_progress', output: [] };
    send('response.created', { response });
    send('response.output_item.added', { item: { ...item, ...(tool ? { arguments: '' } : { content: [] }) }, output_index: 0 });
    send(tool ? 'response.function_call_arguments.delta' : 'response.output_text.delta',
      { delta: tool ? '{}' : answer, item_id: item.id, output_index: 0, content_index: 0 });
    send('response.output_item.done', { item, output_index: 0 });
    send('response.completed', { response: { ...response, output: [item], status: 'completed',
      usage: { input_tokens: 16, output_tokens: 8, total_tokens: 24, input_tokens_details: { cached_tokens: 0 } } } });
  } else {
    send('message_start', { message: { type: 'message', id: 'msg_' + index, model, role: 'assistant',
      content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 16, output_tokens: 0 } } });
    send('content_block_start', { index: 0, content_block: tool ?
      { type: 'tool_use', id: 'toolu_0', name: 'mcp__repo__check', input: {} } : { type: 'text', text: '' } });
    send('content_block_delta', { index: 0, delta: tool ?
      { type: 'input_json_delta', partial_json: '{}' } : { type: 'text_delta', text: answer } });
    send('content_block_stop', { index: 0 });
    send('message_delta', { delta: { stop_reason: tool ? 'tool_use' : 'end_turn', stop_sequence: null },
      usage: { output_tokens: 8 } });
    send('message_stop', {});
  }
  res.end();
}

async function session(agent, { root, cwd, env }) {
  const codex = agent === 'codex';
  const apply = (...args) => execFileSync(process.execPath, [cli, ...args],
    { cwd, env, windowsHide: true, timeout: 30000, stdio: 'ignore' });
  for (const [file, text] of Object.entries({ ...files, 'package.json': manifest })) {
    await writeFile(join(cwd, file), text, { flag: 'wx', mode: 0o600 });
  }
  for (const mode of ['--yes', '--check']) {
    apply('setup', '--agent', agent, mode);
    apply('reporter', '--regression', 'extra.mjs', mode);
  }
  assert.equal(await readFile(join(cwd, 'package.json'), 'utf8'), installed);
  const run = url => new Promise(resolve => {
    const settings = { ...env, CODEX_OSS_BASE_URL: url + '/v1', ANTHROPIC_BASE_URL: url,
      ANTHROPIC_MODEL: model, ANTHROPIC_DEFAULT_HAIKU_MODEL: model, CLAUDE_CODE_SUBAGENT_MODEL: model };
    const child = execFile(executable(agent), client(agent, cwd), { cwd, env: settings,
      windowsHide: true, timeout: 120000, maxBuffer: 4 * 1024 * 1024 },
    (err, stdout) => resolve({ ok: !err && stdout.includes(answer) }));
    child.stdin.on('error', () => {});
    child.stdin.end(request);
  });
  const result = await bridge({ agent, run, model, limit: 2 }, async ({ packet, res, index }) => {
    const messages = codex ? packet.input : packet.messages;
    const serialized = JSON.stringify(packet);
    assert.equal(serialized.split(rule).length, 2, 'Expected exactly one installed coding rule.');
    assert.equal(serialized.split(request).length, 2, 'Expected the original request once.');
    const outputs = codex ? messages.filter(m => m.type === 'function_call_output') :
      messages.flatMap(m => m.role === 'user' && Array.isArray(m.content)
        ? m.content.filter(p => p.type === 'tool_result') : []);
    assert.equal(outputs.length, index);
    if (!index) {
      assert.ok(!packet.previous_response_id && !messages.some(m => m.role === 'assistant'));
      assert.equal(messages.findLast(m => m.role === 'user').content.at(-1).text, request);
      assert.ok(!serialized.includes('APE regression failed'));
    } else {
      const [output] = outputs;
      assert.equal(codex ? output.call_id : output.tool_use_id, codex ? 'call_0' : 'toolu_0');
      const raw = codex ? output.output : output.content;
      const actual = Array.isArray(raw) ? raw.map(p => p.text).join('\n') : raw;
      const expected = await readFile(join(root, 'observed.txt'), 'utf8');
      assert.match(expected, /^Exit code 1\n[\s\S]*2\/2 passed[\s\S]*APE regression · extra\.mjs/);
      assert.match(expected, /handles bookings crossing opening and closing time/);
      assert.match(expected, /APE regression failed or incomplete/);
      assert.ok(actual.replace(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/, '').trim() === expected,
        'The client did not pass through the complete Node test result.');
    }
    respond(res, codex, index);
  });
  assert.ok(result.ok && result.count === 2 && !result.capped, 'Unexpected native session result.');
  apply('setup', '--agent', agent, '--check');
  apply('reporter', '--regression', 'extra.mjs', '--check');
  apply('reporter', '--undo', '--yes');
  for (const [file, text] of Object.entries({ ...files, 'package.json': manifest })) {
    assert.equal(await readFile(join(cwd, file), 'utf8'), text);
  }
  console.log(agent, 'one rule, unchanged request, 2/2 focused passes and the exact regression failure before exit.');
}

await withFixture(async open => {
  for (const agent of ['codex', 'claude']) await open(agent, 'baseline', fixture => session(agent, fixture));
});
