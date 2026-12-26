// Exercise the opt-in read-only reply store with native clients. Count
// generation requests at the provider boundary, independently of the store.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executable } from '../eval/agent/runtime.mjs';
import { withHomeSlot } from '../profiles/home.mjs';
import { replyStore } from '../profiles/remember.mjs';
import { withProject } from './check-setup.mjs';

const entry = fileURLToPath(new URL('../entry.mjs', import.meta.url));
const read = name => readFile(new URL(name, import.meta.url), 'utf8');
const { secondary: runtime } = JSON.parse(await read('../eval/agent/route/plan.json'));
const rule = (await read('../profiles/coding.md')).trim();
const request = 'Give a sample ferry identifier using Ferry followed by a number. Return only the identifier.';
const change = 'Use the same naming convention for both routes.';

function reply(res, agent, index) {
  const text = 'Ferry' + index;
  const model = runtime.model;
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  function send(type, fields) {
    res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...fields }) + '\n\n');
  }
  if (agent === 'codex') {
    const item = { type: 'message', role: 'assistant', id: 'msg_' + index,
      content: [{ type: 'output_text', text, annotations: [] }] };
    const response = { id: 'resp_' + index, object: 'response', model, status: 'in_progress', output: [] };
    send('response.created', { response });
    send('response.output_item.added', { item: { ...item, content: [] }, output_index: 0 });
    send('response.output_text.delta', { delta: text, item_id: item.id, output_index: 0, content_index: 0 });
    send('response.output_item.done', { item, output_index: 0 });
    send('response.completed', { response: { ...response, output: [item], status: 'completed',
      usage: { input_tokens: 16, output_tokens: 8, total_tokens: 24, input_tokens_details: { cached_tokens: 0 } } } });
  } else {
    const usage = { input_tokens: 16, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
    send('message_start', { message: { type: 'message', id: 'msg_' + index, model, role: 'assistant',
      content: [], stop_reason: null, stop_sequence: null, usage } });
    send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
    send('content_block_delta', { index: 0, delta: { type: 'text_delta', text } });
    send('content_block_stop', { index: 0 });
    send('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null },
      usage: { ...usage, output_tokens: 8 } });
    send('message_stop', {});
  }
  res.end();
}

async function check(agent, cwd, slot) {
  const version = execFileSync(executable(agent), ['--version'], { windowsHide: true, encoding: 'utf8' }).trim();
  const guide = join(cwd, agent === 'codex' ? 'AGENTS.md' : 'CLAUDE.md');
  const original = await readFile(guide, 'utf8');
  let calls = 0, attempts = 0, openings = 0, expected, failure, changed = false, digest = runtime.digest;
  const server = createServer(async (req, res) => {
    try {
      if (req.headers.origin) return res.writeHead(403).end();
      if (req.url === '/api/version') return res.end(JSON.stringify({ version: runtime.ollama }));
      if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: runtime.model, digest }] }));
      if (req.url === '/api/show') return res.end('{}');
      if (req.url === '/v1/models') return res.end(JSON.stringify({ data: [{ id: runtime.model }] }));
      assert.equal(req.method, 'POST');
      assert.equal(req.url, agent === 'codex' ? '/v1/responses' : '/v1/messages');
      calls++;
      let body = '';
      for await (const chunk of req.setEncoding('utf8')) {
        body += chunk;
        assert.ok(body.length < 2 ** 20);
      }
      const packet = JSON.parse(body);
      assert.equal(packet.model, runtime.model);
      const messages = agent === 'codex' ? packet.input : packet.messages;
      assert.ok(!packet.previous_response_id && messages.every(m => m.role === 'user' || m.role === 'system'));
      assert.ok(messages.findLast(m => m.role === 'user').content.at(-1).text === expected, 'The request changed.');
      const parts = [packet.instructions, packet.system, ...messages.map(m => m.content)].flat();
      const context = parts.map(p => typeof p === 'string' ? p : p?.text).join('\n').replaceAll('\r\n', '\n');
      for (const [text, copies] of [[rule, 1], [change, Number(changed)], [expected, 1]]) {
        assert.equal(context.split(text).length - 1, copies, 'Unexpected project rule or request count.');
      }
      reply(res, agent, calls);
    } catch (error) {
      failure ??= error;
      res.writeHead(400).end();
    }
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const endpoint = 'http://127.0.0.1:' + server.address().port;
  const store = replyStore({ agent, version, cwd, endpoint, slot, observe({ original, runtime: actual }) {
    openings++;
    const messages = agent === 'codex' ? original.input : original.messages;
    assert.ok(messages.findLast(m => m.role === 'user').content.at(-1).text === expected, 'Unexpected native user text.');
    assert.equal(actual.digest, digest);
  } });
  async function ask({ prompt = request, retry = false, hit = false } = {}) {
    expected = prompt;
    const before = calls;
    attempts++;
    const result = await store.ask(prompt, { retry }).catch(error => { throw failure ?? error; });
    if (failure) throw failure;
    assert.equal(openings, attempts, 'Expected one fresh opening per attempt.');
    assert.equal(calls - before, hit ? 0 : 1, agent + ' provider calls for attempt ' + attempts);
    assert.equal(result.reused, hit);
    assert.equal(result.text, 'Ferry' + calls);
    if (hit) assert.equal(result.usage, null);
    else {
      assert.equal(result.usage.input, 16);
      assert.equal(result.usage.output, 8);
    }
    return result;
  }
  try {
    await ask(); // No approval. The same request still needs a model call.
    assert.equal((await ask()).keep(), true);
    await ask({ hit: true });
    assert.equal((await ask({ retry: true })).keep(), true);
    (await ask({ hit: true })).forget();
    assert.equal((await ask()).keep(), true);
    store.clear();
    assert.equal((await ask()).keep(), true);
    await ask({ prompt: request.replace('ferry', 'train') });
    store.clear();
    assert.equal((await ask()).keep(), true);
    changed = true;
    await writeFile(guide, original + '\n' + change + '\n');
    await ask();
    await writeFile(guide, original);
    changed = false;
    // Restoring the guide cannot resurrect the superseded approval.
    assert.equal((await ask()).keep(), true);
    digest = 'b'.repeat(64);
    await ask();
    assert.equal(calls, 10);
    console.log(agent, attempts, 'native attempts,', calls, 'mock generations,', attempts - calls, 'approved replays.');
  } finally {
    store.clear();
    server.close();
    server.closeAllConnections();
    if (changed) await writeFile(guide, original);
  }
}

await withProject(async ({ cwd, options }) => {
  const setup = (...args) => execFileSync(process.execPath, [entry, 'setup', '--agent', 'both', ...args], options);
  setup('--yes', '--verify');
  for (const agent of ['codex', 'claude']) await withHomeSlot(slot => check(agent, cwd, slot));
  setup('--check');
  setup('--undo', '--yes');
});
