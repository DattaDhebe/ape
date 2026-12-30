// Native AGENTS.md clients. Use the three local packages in the extra-clients
// instructions and set APE_OPENCODE_BIN to the pinned executable when needed.
// The caller owns the isolated 24,576-token server and unloads it between calls.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withProject } from '../../../scripts/check-setup.mjs';
import { readText, sha256 } from '../../run.mjs';
import { opencode } from '../extra-clients/opencode.mjs';
import { pi } from '../extra-clients/pi.mjs';
import { qwen } from '../extra-clients/qwen.mjs';
import { meter } from '../extra-clients/run.mjs';
import { localModel } from '../route/native.mjs';

const clients = { opencode, pi, qwen };
const rule = 'Keep the catalog identifiers exactly as supplied.';
const guide = (await readText(new URL('../../../profiles/coding.md', import.meta.url))).trim();
const entry = fileURLToPath(new URL('../../../entry.mjs', import.meta.url));
const expected = 'qwen3:4b-instruct';

function inspect(packet, { agent, request, original, project, root, installed }) {
  assert.equal(packet.model, expected);
  const { messages } = packet;
  assert.ok(Array.isArray(messages) && messages.length > 1 && !messages.some(m => m.role === 'assistant'));
  const count = text => JSON.stringify(messages).split(JSON.stringify(text).slice(1, -1)).length - 1;
  assert.equal(count(rule), 1, 'Missing or repeated project rule');
  assert.equal(count(guide), Number(installed), 'Unexpected project activation');
  assert.equal(count(request), 1, 'Missing or repeated request');
  assert.ok(JSON.stringify(messages.findLast(m => m.role === 'user')?.content ?? null)
    .includes(JSON.stringify(request).slice(1, -1)), 'Request outside user turn');
  const body = { model: expected, messages, temperature: 0, max_tokens: 192, stream: false };
  if (packet.tools?.length) body.tools = packet.tools;
  // Only the comparison hash sees the unmodified request in every setup.
  const shape = JSON.stringify(body, (_, value) => {
    if (typeof value !== 'string') return value;
    const text = value.replaceAll(root, '<temp>').replaceAll(root.replaceAll('\\', '/'), '<temp>')
      .replaceAll(project.trim(), '<project>').replaceAll(request, () => original)
      .replaceAll(/\b20\d\d-\d\d-\d\d\b/g, '<date>');
    return agent === 'qwen' && installed ? text.replace('├───.agent-prompt-engineer.json\n', '') : text;
  });
  return { body, settings: sha256(shape) };
}

function deliver(res, stream, content, bill) {
  const base = { id: 'chatcmpl-local', created: Math.floor(Date.now() / 1000), model: expected };
  const usage = { prompt_tokens: bill.input, completion_tokens: bill.output, total_tokens: bill.input + bill.output };
  const message = { role: 'assistant', content };
  if (!stream) {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ...base, object: 'chat.completion', usage,
      choices: [{ index: 0, message, finish_reason: 'stop' }] }));
  }
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  for (const stop of [false, true]) {
    res.write('data: ' + JSON.stringify({ ...base, object: 'chat.completion.chunk',
      choices: [{ index: 0, delta: stop ? {} : message, finish_reason: stop ? 'stop' : null }],
      ...(stop ? { usage } : {}) }) + '\n\n');
  }
  res.end('data: [DONE]\n\n');
}

async function resident(endpoint) {
  const r = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(5000) });
  const models = (await r.json()).models;
  assert.ok(r.ok && Array.isArray(models), 'Unknown server state');
  return models;
}

export async function others({ agent, arm, endpoint, model, request, original, mock = false }) {
  assert.ok(Object.hasOwn(clients, agent) && ['original', 'installed', 'compact'].includes(arm));
  assert.ok(typeof mock === 'boolean' && model === expected);
  for (const text of [request, original]) {
    assert.ok(typeof text === 'string' && text.trim() && text.length <= 24000 && !/^[-@/]/.test(text));
  }
  assert.ok(request === original || arm === 'compact');
  const runtime = mock ? null : await localModel(model, endpoint);
  if (!mock) assert.equal((await resident(endpoint)).length, 0, 'Unload the model first');
  const installed = arm !== 'original';
  let settings, issue, bill, text, answer, calls = 0;
  await withProject(async ({ cwd, root, options }) => {
    const path = join(cwd, 'AGENTS.md'), home = join(root, 'home');
    await mkdir(home);
    await writeFile(path, rule + '\n', { flag: 'wx' });
    const setup = (...args) => execFileSync(process.execPath, [entry, 'setup', ...args], options);
    if (installed) {
      setup('--agent', 'agents', '--yes', '--verify');
      setup('--agent', 'agents', '--check');
    }
    const project = await readText(path);
    const env = { ...options.env, HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home,
      TMP: home, TEMP: home, TMPDIR: home };
    const prefix = '/' + randomUUID() + '/v1';
    const server = createServer(async (req, res) => {
      const reject = () => res.writeHead(400, { 'content-type': 'application/json' })
        .end('{"error":{"message":"No further calls"}}');
      if (req.method !== 'POST' || req.headers.origin || req.url !== prefix + '/chat/completions' || calls++) {
        return reject();
      }
      try {
        let raw = '';
        for await (const chunk of req.setEncoding('utf8')) {
          raw += chunk;
          if (raw.length > 2 ** 20) throw Error('Unexpected request size');
        }
        const packet = JSON.parse(raw);
        const checked = inspect(packet, { agent, request, original, project, root, installed });
        settings = checked.settings;
        if (mock) return reject();
        const r = await fetch(endpoint + '/v1/chat/completions', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          redirect: 'error', signal: AbortSignal.timeout(240000), body: JSON.stringify(checked.body),
        });
        if (!r.ok) throw Error('Unknown provider usage');
        const reply = await r.json();
        bill = meter(reply);
        const choice = reply.choices?.[0];
        if (reply.model !== model || reply.choices?.length !== 1 || choice?.finish_reason !== 'stop' ||
            choice.message?.tool_calls?.length || choice.message?.function_call ||
            typeof choice.message?.content !== 'string' || !choice.message.content.trim()) return reject();
        text = choice.message.content;
        deliver(res, packet.stream, text, bill);
      } catch (error) {
        issue = error;
        reject();
      }
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const baseURL = 'http://127.0.0.1:' + server.address().port + prefix;
      answer = await clients[agent]({ home, cwd, env, baseURL, model, request });
    } catch (error) {
      if (!bill && !(mock && settings)) throw error;
    } finally {
      server.close();
      server.closeAllConnections();
      if (installed) setup('--undo', '--yes');
      assert.ok(await readText(path) === rule + '\n');
    }
  });
  if (issue && !bill) throw issue;
  if (!settings) throw Error('Missing native request for ' + agent);
  if (mock) return { settings };
  if (!bill) throw Error('Missing provider usage');
  // OLLAMA_KEEP_ALIVE=0 can unload the model before a client has exited.
  // Check the provider's tag again and validate any still-resident slot.
  assert.deepEqual(await localModel(model, endpoint), runtime);
  const models = await resident(endpoint);
  assert.ok(!models.length || (models.length === 1 && models[0].context_length === 24576 &&
    models[0].digest === runtime.digest), 'Unexpected model or context');
  const ok = calls === 1 && !issue && text && answer?.ok && answer.text.trim() === text.trim();
  return { settings, ...bill, cacheRead: 0, cacheWrite: 0, extraCost: 0,
    status: ok ? 'client' : 'metered-exit', answer: ok ? answer.text : '' };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv[2] !== '--mock') throw Error('Only --mock supported');
  for (const agent of process.argv[3] ? [process.argv[3]] : Object.keys(clients)) {
    const prompt = 'Return just the overall outcome of the practice run.';
    const original = prompt + '\n\n' + Array(425).fill('PASS tests/foo/alpha.test.js').join('\n');
    let initial;
    for (const arm of ['original', 'installed', 'compact']) {
      const request = arm === 'compact' ? prompt + '\n\nPASS tests/foo/alpha.test.js' : original;
      const { settings } = await others({ agent, arm, model: expected, request, original, mock: true });
      if (initial) assert.equal(settings, initial, 'Settings changed for ' + agent);
      initial = settings;
      console.log(agent, arm, 'matched');
    }
  }
}
