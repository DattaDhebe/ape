import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withProject } from '../../../scripts/check-setup.mjs';
import { readText, sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { waitForCold, withColdServer } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { opencode } from './opencode.mjs';
import { pi } from './pi.mjs';
import { qwen } from './qwen.mjs';

const clients = { opencode, pi, qwen };
const original = 'Keep the catalog identifiers exactly as supplied.';
const guide = (await readText(new URL('../../../profiles/coding.md', import.meta.url))).trim();
const entry = fileURLToPath(new URL('../../../entry.mjs', import.meta.url));
const ledger = join(local, 'extra-clients.local.jsonl');
const mock = 'OK-726';
const model = 'qwen3:4b-instruct';

function inspect(packet, { agent, request, project, root, installed }) {
  assert.equal(packet.model, model);
  assert.ok(Array.isArray(packet.messages) && packet.messages.length > 1);
  const conversation = JSON.stringify(packet.messages);
  const count = needle => conversation.split(JSON.stringify(needle).slice(1, -1)).length - 1;
  assert.equal(count(original), 1, 'Project rule missing or duplicated');
  assert.equal(count(request), 1, 'Original request missing or duplicated');
  assert.equal(count(guide), Number(installed), 'Setup did not match');
  const settings = { model, messages: packet.messages, temperature: 0, max_tokens: 192, stream: false };
  if (packet.tools?.length) settings.tools = packet.tools;
  // Compare only. The real request retains temporary paths, date, guide and
  // Qwen's extra directory entry for the installer's undo manifest.
  const normalize = text => {
    const masked = text.replaceAll(root, '<temp>').replaceAll(root.replaceAll('\\', '/'), '<temp>')
      .replaceAll(project.trim(), '<project>').replaceAll(/\b20\d\d-\d\d-\d\d\b/g, '<date>');
    return agent === 'qwen' && installed ? masked.replace('├───.agent-prompt-engineer.json\n', '') : masked;
  };
  const shape = JSON.stringify(settings, (_, value) => typeof value === 'string' ? normalize(value) : value);
  return { settings, match: sha256(shape), tools: settings.tools?.length ?? 0 };
}

// Start a fresh, cold slot for each inference. Every provider token
// is charged at the fresh price, including a length or tool failure.
export function meter(reply) {
  const { prompt_tokens: input, completion_tokens: output, total_tokens: total,
    prompt_tokens_details: details } = reply.usage;
  if (![input, output, total].every(n => Number.isSafeInteger(n) && n > 0) ||
      output > 192 || total > 24576 || input + output !== total ||
      (details?.cached_tokens ?? 0) !== 0) throw Error('Unknown provider usage.');
  return { input, output };
}

// Deliver only plain assistant text to the native client. Tool proposals
// are metered failures. No generated action can execute in the fixture.
function deliver(res, stream, text, bill) {
  const base = { id: 'chatcmpl-study', created: Math.floor(Date.now() / 1000), model };
  const usage = { prompt_tokens: bill.input, completion_tokens: bill.output, total_tokens: bill.input + bill.output };
  const message = { role: 'assistant', content: text };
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

async function attempt(spec, endpoint, expected) {
  const { agent, arm, item: { request } } = spec;
  const installed = arm === 'optimized';
  let receipt, answer, issue, calls = 0;
  await withProject(async ({ root, cwd, options }) => {
    const path = join(cwd, 'AGENTS.md');
    const home = join(root, 'home');
    await mkdir(home);
    await writeFile(path, original + '\n', { flag: 'wx' });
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
      if (req.method !== 'POST' || req.headers.origin || req.url !== prefix + '/chat/completions') return reject();
      if (calls++) return reject();
      try {
        let body = '';
        for await (const chunk of req.setEncoding('utf8')) {
          body += chunk;
          if (body.length > 2 ** 20) throw Error('Unexpected request size.');
        }
        const packet = JSON.parse(body);
        const { settings, match, tools } = inspect(packet, { agent, request, project, root, installed });
        if (expected && match !== expected) throw Error('Mismatched tools or starting input.');
        let text = mock, bill = { input: 35, output: 4 }, status = 'complete';
        if (endpoint) {
          const r = await fetch(endpoint + '/v1/chat/completions', { method: 'POST', redirect: 'error',
            signal: AbortSignal.timeout(240_000), headers: { 'content-type': 'application/json' },
            body: JSON.stringify(settings) });
          if (!r.ok) throw Error('No valid local provider response.');
          const reply = await r.json();
          bill = meter(reply);
          const choice = reply.choices?.[0];
          if (choice?.message?.tool_calls?.length) status = 'tool';
          else if (choice?.finish_reason === 'length') status = 'length';
          else if (choice?.finish_reason !== 'stop' || !choice.message?.content?.trim()) status = 'invalid';
          text = status === 'complete' ? choice.message.content : '';
        }
        receipt = { match, tools, ...bill, status, text };
        if (!text) return reject();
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
    } finally {
      server.close();
      server.closeAllConnections();
    }
    if (issue) throw issue;
    if (!receipt) throw Error('Missing local request for ' + agent);
    if (receipt.status === 'complete' && (calls !== 1 || !answer.ok || receipt.text.trim() !== answer.text.trim())) {
      receipt.status = 'delivery';
    }
    if (installed) setup('--undo', '--yes');
    assert.ok(await readText(path) === original + '\n');
  });
  return receipt;
}

export function schedule(plan, tasks) {
  const rows = [];
  for (const repeat of [1, 2]) {
    const order = items => repeat === 1 ? items : [...items].reverse();
    for (const agent of order(Object.keys(plan.agents))) {
      for (const item of order(tasks)) {
        for (const arm of order(['baseline', 'optimized'])) rows.push({ agent, repeat, item, arm });
      }
    }
  }
  return rows;
}

export async function protocol() {
  const source = file => readText(new URL(file, import.meta.url));
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [file, hash] of Object.entries(plan.sources)) {
    if (sha256(await source(file)) !== hash) throw Error('Changed measurement file ' + file);
  }
  const tasks = JSON.parse(await source('tasks.json'));
  return { plan, hash: sha256(raw), tasks, rows: schedule(plan, tasks) };
}

async function main(action, single) {
  if (action === 'mock') {
    for (const agent of single ? [single] : Object.keys(clients)) {
      let match;
      for (const arm of ['baseline', 'optimized']) {
        const item = { request: 'Return the marker OK-726 alone.' };
        const r = await attempt({ agent, arm, item }, null, match);
        console.log(agent, arm, r.status, r.tools, 'tools', r.match);
        assert.equal(r.status, 'complete');
        match = r.match;
      }
    }
    return;
  }
  const { plan, rows, hash } = await protocol();
  if (action !== 'collect' || process.version !== plan.node) throw Error('Expected mock or collect on pinned Node.');
  await mkdir(local, { recursive: true });
  const append = record => appendFile(ledger, JSON.stringify(record) + '\n');
  const pairs = new Map();
  await withColdServer(async endpoint => {
    assert.deepEqual(await localModel(model, endpoint), plan.runtime);
    await writeFile(ledger, JSON.stringify({ hash }) + '\n', { flag: 'wx', mode: 0o600 });
    for (const [i, spec] of rows.entries()) {
      await waitForCold(endpoint);
      const { agent, arm, repeat, item } = spec;
      const key = agent + '/' + item.id;
      await append({ start: i });
      const trial = await attempt(spec, endpoint, pairs.get(key));
      await append({ i, ...trial });
      pairs.set(key, trial.match);
      console.log(i + 1, agent, arm, repeat, item.id, trial.status, trial.input, trial.output);
    }
    assert.equal(pairs.size * 4, rows.length);
    await append({ complete: hash });
  }, 24576);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv[2], process.argv[3]);
}
