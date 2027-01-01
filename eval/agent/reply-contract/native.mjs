import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { sha256 } from '../../run.mjs';
import { projectTurn } from '../../../profiles/context.mjs';
import { adaptCodex } from '../../../profiles/ollama.mjs';
import { rolePart } from '../common/role.mjs';
import { inputDigest } from '../steady/stability.mjs';
import { pinDay } from '../recovery/transport.mjs';
import { forward } from '../repair-usage/measure.mjs';
import { postLocal } from '../grounded/transport.mjs';
import { send } from '../route/native.mjs';
import { guideFor } from './project.mjs';

// Compare the actual packets and a separate copy with just the installed
// text removed. No task, reply, client role or tool is rewritten.
export function inspectTurn(study, block, request, event) {
  const { plan } = study, { agent, arm } = block;
  const codex = agent === 'codex';
  const guide = guideFor(study, arm);
  const packet = structuredClone(event.original);
  const role = codex ? rolePart(agent, packet) : packet.system?.[2];
  const tools = plan.tools[agent];
  if (event.source !== guide || event.agent !== agent || event.request !== request ||
      packet.model !== plan.runtime.model || packet.previous_response_id || packet.stream !== true ||
      sha256(role?.text ?? '') !== plan.roles[agent] ||
      sha256(JSON.stringify(packet.tools ?? [])) !== tools.toolsHash ||
      projectTurn(agent, packet, request, guide, [])?.guide !== guide) {
    throw Error('Changed client, project, tools, role or request.');
  }
  assert.deepEqual(event.runtime, plan.runtime);
  packet.temperature = plan.temperature;
  packet[codex ? 'max_output_tokens' : 'max_tokens'] = plan.output;
  const { packet: body, parts } = codex ? adaptCodex(packet) : { packet, parts: 0 };
  // Adaptation shares the user chunks with the packet forwarded by send().
  // Pin native environment dates only, after the developer prefix.
  pinDay(agent, body, request);
  assert.equal(parts, tools.developerParts);
  const stream = JSON.stringify(body);
  for (const value of [guide, request]) assert.equal(stream.split(JSON.stringify(value).slice(1, -1)).length, 2);
  const copy = structuredClone(body);
  const chunk = (codex ? copy.input : copy.messages).find(m => m.role === 'user').content[0];
  assert.ok(chunk.text.includes(guide));
  chunk.text = chunk.text.replace(guide, () => plan.shared);
  return { packet, opening: inputDigest(agent, body), paired: inputDigest(agent, copy) };
}

// Accept at most one dispatch, and drain the upstream meter even if a CLI
// exits early. The CLI's own counters are never added to provider usage.
export async function attempt(env, study, block, request, endpoint, log) {
  const { agent } = block, { runtime, output, context } = study.plan;
  const path = agent === 'codex' ? '/v1/responses' : '/v1/messages';
  let checked, pending, charge, reply, fault, observed = false;
  const inspect = event => {
    if (checked) throw Error('Unexpected second turn.');
    checked = inspectTurn(study, block, request, event);
    return checked.packet;
  };
  const server = createServer((req, res) => {
    if (req.headers.origin !== undefined || req.headers.host !== '127.0.0.1:' + server.address().port) {
      return res.writeHead(404).end();
    }
    if (req.method !== 'POST' || req.url !== path || pending || !checked) {
      req.resume();
      if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: runtime.model, digest: runtime.digest }] }));
      if (req.url === '/api/version') return res.end(JSON.stringify({ version: runtime.ollama }));
      if (req.url === '/api/show') return res.end('{}');
      if (req.url === '/v1/models') return res.end(JSON.stringify({ data: [{ id: runtime.model }] }));
      return res.writeHead(400).end();
    }
    pending = (async () => {
      let size = 0;
      const chunks = [];
      for await (const part of req) {
        if ((size += part.length) > 4 * 1024 * 1024) throw Error('Oversized packet.');
        chunks.push(part);
      }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const { opening, paired } = checked;
      assert.equal(inputDigest(agent, body), opening);
      observed = true;
      if (!endpoint) return res.writeHead(400, { 'content-type': 'application/json' }).end('{"error":{"message":"Probe"}}');
      await log({ dispatch: 1, opening, paired });
      const result = await forward({ agent, res, send: consume =>
        postLocal(endpoint, path, body, AbortSignal.timeout(300000), consume) });
      if (result.failure) {
        await log({ failure: result.failure });
        return res.end();
      }
      charge = result.charge;
      await log({ charge });
      res.end(result.bytes);
    })().catch(err => { fault = err; res.destroy(); });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const url = 'http://127.0.0.1:' + server.address().port;
    try {
      reply = await send({ agent, cwd: env.cwd, request, endpoint: url, model: runtime.model, inspect, slot: env.slot });
    } catch (error) {
      if (!observed || (!endpoint && !error.message.startsWith(agent + ' failed ('))) throw error;
    }
    await pending;
    if (fault) throw fault;
    assert.ok(observed);
    const { opening, paired } = checked;
    if (!endpoint) {
      assert.ok(!reply);
      return { opening, paired };
    }
    if (!charge) return { calls: [], status: 'unmetered', answer: '' };
    const ps = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(5000) });
    const { models } = await ps.json();
    assert.ok(ps.ok && models.length === 1 && models[0].context_length === context && models[0].digest === runtime.digest);
    const limit = charge.output >= output || charge.input + charge.cacheRead + charge.cacheWrite + charge.output >= context;
    const status = limit ? 'limit' : reply?.answer.trim() ? 'complete' : 'exit';
    return { calls: [charge], status, answer: status === 'complete' ? reply.answer : '' };
  } finally {
    server.close();
    server.closeAllConnections();
    await pending;
  }
}
