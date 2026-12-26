// Local native-client check. The loopback provider makes a single
// scripted write through the restricted fixture tool and ends normally.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withFixture } from '../eval/agent/native/fixture.mjs';
import { executable } from '../eval/agent/runtime.mjs';
import { names, rule } from '../eval/agent/workspace/client.mjs';
import { bridge } from '../eval/agent/workspace/bridge.mjs';

const file = path => fileURLToPath(new URL('../' + path, import.meta.url));
const model = 'qwen3:4b-instruct';
const server = file('eval/agent/boundary/tools.mjs');
const name = 'write_file', full = 'mcp__repo__' + name;
const callID = (agent, index) => (agent === 'codex' ? 'call_' : 'toolu_') + index;
const target = 'counter.js', suite = 'counter.test.mjs';
const prompt = 'In counter.js make solve add one to the input even if the input is zero.';
const fields = process.argv.includes('--fields');
const regression = process.argv.includes('--regression');
const fixed = 'function solve(n) { return n + 1; }';

function client(agent, model, cwd, config, limit) {
  const repo = { command: process.execPath, args: [server], env: { APE_WORKSPACE_CONFIG: config } };
  if (agent === 'codex') {
    const settings = [
      'analytics.enabled=false', 'features.shell_tool=false', 'features.multi_agent=false',
      'features.goals=false', 'web_search="disabled"', 'features.apps=false',
      'mcp_servers.repo.command=' + JSON.stringify(repo.command),
      'mcp_servers.repo.args=' + JSON.stringify(repo.args),
      'mcp_servers.repo.cwd=' + JSON.stringify(cwd),
      'mcp_servers.repo.env.APE_WORKSPACE_CONFIG=' + JSON.stringify(config),
      'mcp_servers.repo.required=true',
      ...names.map(name => 'mcp_servers.repo.tools.' + name + '.approval_mode="approve"'),
    ];
    return ['exec', '--oss', '--local-provider', 'ollama', '--model', model, '--ephemeral',
      '--sandbox', 'read-only', '--json', ...settings.flatMap(s => ['-c', s]), '-'];
  }
  if (agent !== 'claude') throw new Error('Unsupported client.');
  return ['-p', '--model', model, '--output-format', 'json', '--no-session-persistence', '--tools', '',
    '--strict-mcp-config', '--mcp-config', JSON.stringify({ mcpServers: { repo } }),
    '--allowedTools', ...names.map(n => 'mcp__repo__' + n), '--setting-sources', 'project',
    '--permission-mode', 'dontAsk', '--disable-slash-commands', '--max-turns', String(limit)];
}

function respond(res, agent, index) {
  const action = !index;
  const id = callID(agent, index);
  const json = JSON.stringify({ path: target, content: fixed });
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  function send(type, fields) {
    res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...fields }) + '\n\n');
  }
  if (agent === 'codex') {
    const item = action ? { type: 'function_call', namespace: 'mcp__repo', name,
      id: 'fc_' + index, call_id: id, arguments: json } :
      { type: 'message', role: 'assistant', id: 'msg_final',
        content: [{ type: 'output_text', text: 'Change saved.', annotations: [] }] };
    const response = { id: 'resp_' + index, object: 'response', model, status: 'in_progress', output: [] };
    send('response.created', { response });
    send('response.output_item.added', { item: { ...item, ...(action ? { arguments: '' } : { content: [] }) }, output_index: 0 });
    send(action ? 'response.function_call_arguments.delta' : 'response.output_text.delta',
      { delta: action ? json : 'Change saved.', item_id: item.id, output_index: 0, content_index: 0 });
    send('response.output_item.done', { item, output_index: 0 });
    send('response.completed', { response: { ...response, output: [item], status: 'completed',
      usage: { input_tokens: 16, output_tokens: 8, total_tokens: 24, input_tokens_details: { cached_tokens: 0 } } } });
  } else {
    send('message_start', { message: { type: 'message', id: 'msg_' + index, model, role: 'assistant',
      content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 16, output_tokens: 0 } } });
    send('content_block_start', { index: 0, content_block: action ?
      { type: 'tool_use', id, name: full, input: {} } : { type: 'text', text: '' } });
    send('content_block_delta', { index: 0, delta: action ?
      { type: 'input_json_delta', partial_json: json } : { type: 'text_delta', text: 'Change saved.' } });
    send('content_block_stop', { index: 0 });
    send('message_delta', { delta: { stop_reason: action ? 'tool_use' : 'end_turn', stop_sequence: null },
      usage: { output_tokens: 8 } });
    send('message_stop', {});
  }
  res.end();
}

async function verify(agent, { cwd, root, env }) {
  const options = { cwd, env, windowsHide: true, stdio: 'ignore' };
  for (const mode of ['--yes', '--check']) {
    execFileSync(process.execPath, [file('ape-cli.mjs'), 'setup', '--agent', agent, mode], options);
  }
  const config = join(root, 'project.json'), log = join(root, 'log.jsonl');
  const publicTests = [{ input: 0, expected: 1 }, { input: 4, expected: 5 }];
  const create = { flag: 'wx', mode: 0o600 };
  await writeFile(config, JSON.stringify({ files: [target], file: target, publicTests, log, arm: 'baseline', report: 'focus' }), create);
  await writeFile(join(cwd, target), 'function solve(n) { return n ? n + 1 : 0; }', create);
  await writeFile(join(cwd, suite), `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source = readFileSync('counter.js', 'utf8');
for (const n of [0, 4]) test('increment ' + n, () =>
  assert.equal(runInNewContext(source + '; solve(' + n + ')', {}, { timeout: 1000 }), n + 1));
`, create);
  if (regression) await writeFile(join(cwd, 'negative.test.mjs'), `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
test('increment a negative number', () => {
  const source = readFileSync('counter.js', 'utf8');
  assert.equal(runInNewContext(source + '; solve(-2)', {}, { timeout: 1000 }), -1);
});
`, create);
  if (fields) await writeFile(join(cwd, 'package.json'), '{"name":"demo","version":"1.0.0","private":true}', create);
  const run = async (url, model, limit) => {
    const settings = { ...env, CODEX_OSS_BASE_URL: url + '/v1', ANTHROPIC_BASE_URL: url, ANTHROPIC_MODEL: model,
      ANTHROPIC_DEFAULT_HAIKU_MODEL: model, CLAUDE_CODE_SUBAGENT_MODEL: model };
    const checks = [file('proof.mjs'), 'run', '--target', target, '--test', suite,
      ...(regression ? ['--regression', 'negative.test.mjs'] : []),
      '--before', '--yes', '--', executable(agent), ...client(agent, model, cwd, config, limit)];
    const args = fields ? [file('ape-cli.mjs'), 'fields', '--file', 'package.json', '--yes', '--', process.execPath, ...checks] : checks;
    const send = input => new Promise(resolve => {
      const child = execFile(process.execPath, args,
        { cwd, env: settings, windowsHide: true, timeout: 120000, maxBuffer: 4 * 1024 * 1024 },
        (error, stdout, stderr) => resolve({ ok: !error, stdout, stderr }));
      child.stdin.on('error', () => {});
      child.stdin.end(input);
    });
    if (fields) {
      const answer = await send('What are the name and version in package.json? Just give me those fields as JSON.');
      assert.ok(answer.ok && answer.stderr.includes('Answered locally'));
      assert.equal(answer.stdout.trim(), '{"name":"demo","version":"1.0.0"}');
      assert.ok(!(await readFile(join(cwd, target), 'utf8')).includes('n + 1;'));
      console.log(agent, 'verified a direct local answer before starting the agent.');
    }
    return send(prompt);
  };
  const result = await bridge({ agent, run, model, limit: 2 }, ({ packet, res, index }) => {
    const text = JSON.stringify(packet);
    assert.equal(text.split(rule).length, 2, 'Coding rule was changed or duplicated.');
    assert.equal(text.split(prompt).length, 2, 'Original prompt was changed or duplicated.');
    assert.ok(!text.includes('Host · Project tests'), 'Receipt reached the provider.');
    // A client may list project filenames in its own context.
    assert.ok(!text.includes('Host · Regression') && !text.includes('increment a negative number'));
    if (index) assert.ok(text.includes('Saved.'));
    respond(res, agent, index);
  });
  assert.ok(result.ok && !result.capped && result.count === 2, 'Unexpected native run result.');
  assert.ok(result.stdout.includes('Change saved.') && !result.stdout.includes('Host · Project tests'));
  assert.ok(result.stderr.includes('Host · Project tests (before save) FAIL. 2 total, 1 passed, 1 failed') &&
    result.stderr.includes('Host · Project tests (after save) PASS. 2 total, 2 passed, 0 failed'));
  assert.ok(!result.stdout.includes('Host · Regression'));
  assert.equal(result.stderr.includes('Host · Regression · Project tests (current files) PASS. 1 total, 1 passed'), regression);
  assert.equal(await readFile(join(cwd, target), 'utf8'), fixed);
  console.log(agent, 'verified the installed rule, unchanged request, actual edit and separate Node test receipt.');
}

await withFixture(async open => {
  for (const agent of ['codex', 'claude']) await open(agent, 'baseline', project => verify(agent, project));
});
