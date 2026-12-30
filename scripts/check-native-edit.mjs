// Offline integration test. Real built-in editing tools, clean temporary
// client homes and a scripted loopback provider. No model is loaded.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withEditFixture } from '../eval/agent/after-edit/client.mjs';
import { localMessage } from '../eval/agent/finish/delivery.mjs';
import { executable } from '../eval/agent/runtime.mjs';
import { bridge } from '../eval/agent/workspace/bridge.mjs';
import { reminder } from '../profiles/after-edit.mjs';

const broken = 'export const distance = d => d - 8;';
const alreadyCorrect = 'export const distance = d => 8 + d;';
const after = 'export const distance = d => d + 8;';

function program(agent, proof) {
  if (!proof) return [executable(agent)];
  const flags = proof.strict ? ['--require-failure', '--guard', 'helper.mjs'] : ['--before'];
  return [process.execPath, fileURLToPath(new URL('../proof.mjs', import.meta.url)), 'run',
    '--target', 'distance.js', '--test', 'distance.test.mjs', ...flags, '--yes', '--', executable(agent)];
}

function respond(res, agent, index, { tool, args, changes }) {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  function send(type, contents) {
    res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...contents }) + '\n\n');
  }
  if (agent === 'codex') {
    const item = { type: 'custom_tool_call', name: 'apply_patch', id: 'ctc_1', call_id: 'call_1', input: changes };
    const completed = { id: 'resp_' + index, object: 'response', status: 'completed', output: [item],
      usage: { input_tokens: 75, output_tokens: 8, total_tokens: 83, input_tokens_details: { cached_tokens: 0 } } };
    send('response.created', { response: { ...completed, output: [], status: 'in_progress', usage: null } });
    send('response.output_item.added', { item: { ...item, input: '' }, output_index: 0 });
    send('response.custom_tool_call_input.delta', { delta: changes, item_id: item.id, output_index: 0 });
    send('response.output_item.done', { item, output_index: 0 });
    send('response.completed', { response: completed });
  } else {
    send('message_start', { message: { id: 'msg_' + index, type: 'message', role: 'assistant', content: [],
      stop_reason: null, stop_sequence: null, usage: { input_tokens: 75, output_tokens: 0 } } });
    send('content_block_start', { index: 0, content_block: { type: 'tool_use', id: 'toolu_' + index,
      name: tool, input: {} } });
    send('content_block_delta', { index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(args) } });
    send('content_block_stop', { index: 0 });
    send('message_delta', { delta: { stop_reason: 'tool_use', stop_sequence: null }, usage: { output_tokens: 8 } });
    send('message_stop', {});
  }
  res.end();
}

// Only the built-in tool catalog is used. The local Qwen profile does not
// advertise apply_patch. A bundled profile supplies its wire schema here.
// On Windows the server may ask permission even for a workspace write.
// Approve only the exact, single synthetic change from this test.
async function patchClient(url, { cwd, env }, { file, model, prompt, add, before, proof }) {
  const [cli, ...args] = [...program('codex', proof), 'app-server', '--stdio', ...[
    'model_provider="ollama"', 'analytics.enabled=false', 'features.shell_tool=false',
    'features.multi_agent=false', 'features.goals=false', 'web_search="disabled"', 'features.apps=false',
  ].flatMap(setting => ['-c', setting])];
  const child = spawn(cli, args, {
    cwd, env: { ...env, CODEX_OSS_BASE_URL: url + '/v1' }, windowsHide: true, stdio: 'pipe',
  });
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', part => { stderr = (stderr + part).slice(-4096); });
  const timer = setTimeout(() => child.kill('SIGKILL'), 60000);
  const closed = once(child, 'close');
  const send = data => child.stdin.write(JSON.stringify(data) + '\n');
  const lines = createInterface({ input: child.stdout });
  let finished = false, threadId, pending;
  try {
    child.stdin.on('error', () => {});
    send({ method: 'initialize', id: 1, params: { clientInfo: { name: 'ape_editor_check', version: '1' } } });
    for await (const line of lines) {
      const { method, params, result, error, id } = JSON.parse(line);
      if (error) throw Error('Codex app server request failed.');
      if (!method && id === 1) {
        send({ method: 'initialized' });
        send({ method: 'thread/start', id: 2, params: { cwd, model, modelProvider: 'ollama',
          sandbox: 'workspace-write', approvalPolicy: 'on-request', ephemeral: true } });
      } else if (!method && id === 2) {
        threadId = result.thread.id;
        send({ method: 'turn/start', id: 3, params: { threadId, input: [{ type: 'text', text: prompt, text_elements: [] }] } });
      } else if (method === 'item/started' && params.item.type === 'fileChange') {
        assert.ok(params.threadId === threadId && params.item.id === 'call_1' && !pending);
        const diff = add ? after + '\n' : '@@ -1 +1 @@\n-' + before + '\n+' + after + '\n';
        const kind = add ? { type: 'add' } : { type: 'update', move_path: null };
        assert.deepEqual(params.item.changes, [{ path: file, kind, diff }]);
        pending = params;
      } else if (method && id != null) {
        assert.equal(method, 'item/fileChange/requestApproval');
        assert.ok(pending && !params.grantRoot && params.threadId === threadId &&
          pending.turnId === params.turnId && pending.item.id === params.itemId);
        pending = null;
        send({ id, result: { decision: 'accept' } });
      } else if (method === 'turn/completed') {
        finished = params.threadId === threadId && params.turn.status === 'completed';
        child.stdin.end();
      }
    }
    const [code] = await closed;
    return { ok: finished && code === 0, code, stderr, started: !!threadId };
  } finally {
    clearTimeout(timer);
    if (child.exitCode === null && !child.signalCode) child.kill('SIGKILL');
  }
}

function editClient(url, { cwd, env }, { name, tool, model, prompt, proof, nearby }) {
  const allowed = './' + name;
  const [cli, ...args] = [...program('claude', proof), '-p', '--model', model, '--output-format', 'json',
    '--no-session-persistence', '--tools', 'Read', ...(nearby ? ['Edit', 'Write'] : [tool]),
    '--strict-mcp-config', '--allowedTools', 'Read(' + allowed + ')', 'Edit(' + allowed + ')', 'Write(' + allowed + ')',
    '--setting-sources', 'project', '--permission-mode', 'dontAsk', '--disable-slash-commands', '--max-turns', '3'];
  return new Promise(resolve => {
    const child = execFile(cli, args, { cwd, windowsHide: true, timeout: 60000,
      env: { ...env, ANTHROPIC_BASE_URL: url, ANTHROPIC_MODEL: model,
        ANTHROPIC_DEFAULT_HAIKU_MODEL: model, CLAUDE_CODE_SUBAGENT_MODEL: model },
    }, (err, stdout, stderr) => resolve({ ok: !err, code: err ? err.code : 0, stderr, started: !!stdout }));
    child.stdin.on('error', () => {});
    child.stdin.end(prompt);
  });
}

async function check(fixture, tool, add, document, proof, nearby) {
  const codex = tool === 'apply_patch';
  const agent = codex ? 'codex' : 'claude';
  const model = codex ? 'gpt-5.5' : 'qwen3:4b-instruct';
  const name = document ? 'example.md' : 'distance.js';
  const file = join(fixture.cwd, name);
  const before = proof?.passing ? alreadyCorrect : broken;
  const prompt = nearby?.request ?? (proof ? 'Fix distance.js if needed so distance adds eight to a number.' :
    (add ? 'Add the example to ' : 'Change subtraction to addition in ') + name);
  if (!add) await writeFile(file, before + '\n', { flag: 'wx' });
  const steps = [];
  if (codex) {
    const lines = add ? ['*** Add File: ' + name] : ['*** Update File: ' + name, '@@', '-' + before];
    const changes = ['*** Begin Patch', ...lines, '+' + after, '*** End Patch'].join('\n');
    steps.push({ tool, changes });
  } else {
    if (!add) steps.push({ tool: 'Read', args: { file_path: file } });
    const edit = tool === 'Write' ? { content: after + '\n' } : { old_string: before, new_string: after };
    steps.push({ tool, args: { file_path: file, ...edit } });
  }
  const client = codex ? patchClient : editClient;
  let outcome;
  const run = async url => {
    outcome = await client(url, fixture, { name, file, tool, model, prompt, add, before, proof, nearby });
    return outcome;
  };
  const observed = [];
  const result = await bridge({ agent, model, limit: steps.length + 1, run }, async ({ packet, res, index }) => {
    const messages = codex ? packet.input : packet.messages;
    const text = JSON.stringify(messages);
    assert.ok(!text.includes('Host · Project tests'));
    if (proof) assert.ok(text.includes(prompt));
    const note = nearby?.note ?? reminder;
    if (nearby) {
      nearby.inspect(packet, index, prompt);
      assert.equal(text.split('Nearby test candidate').length, text.split(note).length);
    }
    const hits = text.split(note).length - 1;
    observed.push(hits);
    if (hits) assert.ok(messages.some(m => m.role === (codex ? 'developer' : 'system') && JSON.stringify(m).includes(note)));
    if (index === steps.length) return localMessage(res, agent, 'Finished.', model);
    assert.ok(packet.tools.some(t => t.name === steps[index].tool));
    respond(res, agent, index, steps[index]);
  }).catch(error => {
    // The bridge normally treats zero model requests as a broken client.
    if (proof?.strict && proof.passing && !observed.length && outcome?.code === 1 && !outcome.started &&
        error.message === agent + ' never reached the local provider.') return { ...outcome, count: 0 };
    throw error;
  });
  if (proof?.strict && proof.passing) {
    assert.equal(result.count, 0);
    assert.equal(await readFile(file, 'utf8'), before + '\n');
    return result;
  }
  assert.ok(result.ok && !result.capped && result.count === steps.length + 1, 'Unexpected session result.');
  assert.equal((await readFile(file, 'utf8')).replaceAll('\r\n', '\n'), after + '\n', 'Fixture edit failed.');
  assert.deepEqual(observed, [...steps.map(() => 0), nearby ? Number(nearby.expected) : document ? 0 : 1]);
  if (nearby) return observed;
  if (proof) return result;
  console.log(agent, tool, add ? 'add' : 'update', name, 'reminders per request', observed.join(' → '));
}

// No caller-supplied paths, executables or edits. All commands, file contents
// and approval checks are bound to a fresh disposable project.
export function withNativeRepair(agent, passing, strict, verify) {
  assert.ok(['codex', 'claude'].includes(agent) && typeof passing === 'boolean' && typeof strict === 'boolean');
  return withEditFixture(open => open(agent, fixture => {
    const run = () => check(fixture, agent === 'codex' ? 'apply_patch' : 'Edit', false, false, { passing, strict });
    return verify({ cwd: fixture.cwd, env: { ...fixture.env }, run });
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv[2] === '--nearby') {
  const { checkNearby } = await import('./check-nearby.mjs');
  await checkNearby(check);
} else if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await withEditFixture(async open => {
  for (const [tool, add, document] of [
    ['apply_patch', false], ['apply_patch', true], ['apply_patch', false, true],
    ['Edit', false], ['Write', false], ['Write', true], ['Edit', false, true], ['Write', true, true],
  ]) {
    await open(tool === 'apply_patch' ? 'codex' : 'claude', fixture => check(fixture, tool, add, document));
  }
});
