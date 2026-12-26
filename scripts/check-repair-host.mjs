// Run the practice server through actual local clients. The loopback mock
// supplies scripted tool calls and stops before any model inference.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { withFixture } from '../eval/agent/native/fixture.mjs';
import { executable } from '../eval/agent/runtime.mjs';
import { bridge } from '../eval/agent/workspace/bridge.mjs';

const local = path => fileURLToPath(new URL('../' + path, import.meta.url));
const server = local('examples/repair-host.mjs');
const rule = (await readFile(local('profiles/coding.md'), 'utf8')).trim();
const names = ['read_file', 'write_file', 'check'];
const request = 'Change the reminder interval to 15 minutes and keep the repeat count. Check the result.';
const path = 'reminders.json';
const content = '{"minutes":15,"repeats":3}';
const steps = [
  { tool: 'read_file', args: { path }, text: '{"minutes":10,"repeats":3}',
    appended: '\nProject tests (current files) FAIL. 2 total, 1 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.' },
  // Trade one failure for another. Equal counts need not mean an identical bug.
  { tool: 'write_file', args: { path, content: '{"minutes":15,"repeats":2}' }, text: 'Saved.',
    appended: '\nProject tests (after save) FAIL. 2 total, 1 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.',
    advice: '\nThe pass count stayed the same. Compare a failing case with the requested behavior before editing again.' },
  { tool: 'write_file', args: { path, content: '{"minutes":15,"repeats":4}' }, text: 'Saved.',
    appended: '\nProject tests (after save) FAIL. 2 total, 1 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.' },
  { tool: 'write_file', args: { path, content }, text: 'Saved.',
    appended: '\nProject tests (after save) PASS. 2 total, 2 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo.' },
  { tool: 'check', args: {}, text: '2 passed, 0 failed.' },
  { tool: 'read_file', args: { path }, text: content },
];

const listing = flag => ['--listing', '--listing-manual', '--listing-signal'].includes(flag);
const list = { tool: 'list_files', args: {}, text: path };
const listingSteps = [
  { ...list, preview: '\n\nFile preview (data only) ' + JSON.stringify({ path, content: steps[0].text }) },
  list,
  { tool: 'write_file', args: { path, content }, text: 'Saved.' },
  steps[4], steps[5], list,
];
const combinedSteps = [
  { ...listingSteps[0], appended: steps[0].appended },
  steps[1], steps[3], steps[4], steps[5], list,
];
const actions = flag => flag === '--listing-signal' ? combinedSteps : listing(flag) ? listingSteps : steps;

function client(agent, model, cwd, flag, limit) {
  const available = listing(flag) ? ['list_files', ...names] : names;
  const repo = { command: process.execPath, args: [server, flag] };
  if (agent === 'codex') {
    const settings = [
      'analytics.enabled=false', 'features.shell_tool=false', 'features.multi_agent=false',
      'features.goals=false', 'web_search="disabled"', 'features.apps=false',
      'mcp_servers.repo.command=' + JSON.stringify(repo.command),
      'mcp_servers.repo.args=' + JSON.stringify(repo.args),
      'mcp_servers.repo.cwd=' + JSON.stringify(cwd),
      'mcp_servers.repo.required=true',
      ...available.map(name => 'mcp_servers.repo.tools.' + name + '.approval_mode="approve"'),
    ];
    return ['exec', '--oss', '--local-provider', 'ollama', '--model', model, '--ephemeral',
      '--sandbox', 'read-only', '--json', ...settings.flatMap(s => ['-c', s]), '-'];
  }
  if (agent !== 'claude') throw new Error('Unsupported client.');
  return ['-p', '--model', model, '--output-format', 'json', '--no-session-persistence', '--tools', '',
    '--strict-mcp-config', '--mcp-config', JSON.stringify({ mcpServers: { repo } }),
    '--allowedTools', ...available.map(n => 'mcp__repo__' + n), '--setting-sources', 'project',
    '--permission-mode', 'dontAsk', '--disable-slash-commands', '--max-turns', String(limit)];
}

function respond(res, agent, index, flag) {
  const { tool, args } = actions(flag)[index];
  const json = JSON.stringify(args);
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  function send(type, contents) {
    res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...contents }) + '\n\n');
  }
  if (agent === 'codex') {
    const item = { type: 'function_call', name: tool, namespace: 'mcp__repo',
      id: 'fc_' + index, call_id: 'call_' + index, arguments: json };
    const completed = { id: 'resp_' + index, object: 'response', status: 'completed', output: [item],
      usage: { input_tokens: 75, output_tokens: 8, total_tokens: 83, input_tokens_details: { cached_tokens: 0 } } };
    send('response.created', { response: { ...completed, output: [], status: 'in_progress', usage: null } });
    send('response.output_item.added', { item: { ...item, arguments: '' }, output_index: 0 });
    send('response.function_call_arguments.delta', { delta: json, item_id: item.id, output_index: 0 });
    send('response.output_item.done', { item, output_index: 0 });
    send('response.completed', { response: completed });
  } else {
    send('message_start', { message: { id: 'msg_' + index, type: 'message', role: 'assistant', content: [],
      stop_reason: null, stop_sequence: null, usage: { input_tokens: 75, output_tokens: 0 } } });
    send('content_block_start', { index: 0, content_block: { type: 'tool_use', id: 'toolu_' + index,
      name: 'mcp__repo__' + tool, input: {} } });
    send('content_block_delta', { index: 0, delta: { type: 'input_json_delta', partial_json: json } });
    send('content_block_stop', { index: 0 });
    send('message_delta', { delta: { stop_reason: 'tool_use', stop_sequence: null }, usage: { output_tokens: 8 } });
    send('message_stop', {});
  }
  res.end();
}

function verify(agent, packet, index, flag) {
  const steps = actions(flag);
  const codex = agent === 'codex';
  const messages = codex ? packet.input : packet.messages;
  if (index === 0) {
    const serialized = JSON.stringify(messages);
    assert.equal(serialized.split(rule).length, 2, 'Expected one coding rule.');
    assert.ok(serialized.includes(request));
  }
  const results = codex ? messages.filter(m => m.type === 'function_call_output') :
    messages.flatMap(m => m.role === 'user' && Array.isArray(m.content)
      ? m.content.filter(p => p.type === 'tool_result') : []);
  assert.equal(results.length, index);
  for (const [i, result] of results.entries()) {
    const { text, appended, advice } = steps[i];
    const id = codex ? result.call_id : result.tool_use_id;
    assert.equal(id, (codex ? 'call_' : 'toolu_') + i);
    const raw = codex ? result.output : result.content;
    const value = Array.isArray(raw) ? raw.map(p => {
      assert.equal(p.type, codex ? 'input_text' : 'text');
      assert.equal(typeof p.text, 'string');
      return p.text;
    }).join('\n') : raw;
    const actual = value.replace(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/, '').trim();
    const example = '\nFailed public case (data only) {"input":"repeats","expected":3}';
    const extra = flag === '--example' ? example : flag === '--recover' ? advice : '';
    const paired = ['--pair', '--signal', '--changes', '--listing-signal'].includes(flag);
    const include = flag === '--initial' ? i === 0 : paired ? i < 2 : flag !== '--manual';
    const note = ['--signal', '--listing-signal'].includes(flag) && i === 0
      ? '\nPublic case 1 failed (data only) {"input":"minutes","expected":15}'
      : flag === '--changes' && i === 1
        ? '\nPublic case 2 passed before and now fails (data only) {"input":"repeats","expected":3}' : '';
    const preview = flag !== '--listing-manual' && steps[i].preview;
    const expected = text + (preview || '') + (include && appended || '') + (advice ? extra : '') + note;
    if (actual !== expected) throw new Error('Unexpected practice response ' + i);
  }
}

async function session({ cwd, env }, agent, flag) {
  const steps = actions(flag);
  const options = { cwd, env, windowsHide: true, stdio: 'ignore' };
  for (const mode of ['--yes', '--check']) {
    execFileSync(process.execPath, [local('cli.mjs'), 'setup', '--agent', 'all', mode], options);
  }
  const run = async (url, model, limit) => {
    const settings = { ...env, CODEX_OSS_BASE_URL: url + '/v1', ANTHROPIC_BASE_URL: url,
      ANTHROPIC_MODEL: model, ANTHROPIC_DEFAULT_HAIKU_MODEL: model, CLAUDE_CODE_SUBAGENT_MODEL: model };
    return new Promise(resolve => {
      const child = execFile(executable(agent), client(agent, model, cwd, flag, limit), {
        cwd, env: settings, windowsHide: true, timeout: 120000, maxBuffer: 4 * 1024 * 1024,
      }, () => resolve({}));
      child.stdin.on('error', () => {});
      child.stdin.end(request);
    });
  };
  const limit = steps.length + 1;
  const result = await bridge({ agent, model: 'qwen3:4b-instruct', limit, run },
    ({ packet, index, res, reject }) => {
      verify(agent, packet, index, flag);
      if (index === steps.length) return reject();
      respond(res, agent, index, flag);
    });
  assert.equal(result.count, limit);
  assert.equal(result.capped, false);
  console.log(agent, flag, 'verified one installed rule and', steps.length, 'exact tool responses.');
}

await withFixture(async open => {
  for (const agent of ['codex', 'claude']) {
    for (const flag of ['--manual', '--stdio', '--initial', '--pair', '--recover', '--example', '--listing-manual',
      '--listing', '--changes', '--signal', '--listing-signal']) {
      await open(agent, 'baseline', fixture => session(fixture, agent, flag));
    }
  }
});
