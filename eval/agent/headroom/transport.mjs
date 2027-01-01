import assert from 'node:assert/strict';
import { gradeCode } from '../code-grade.mjs';
import { parse } from '../finish/transport.mjs';
import { forward } from '../repair-usage/measure.mjs';
import { postLocal } from '../grounded/transport.mjs';
import { codexEvents } from '../workspace/transport.mjs';
import { bridge } from '../first-save/bridge.mjs';
import { inputDigest } from '../steady/stability.mjs';

import { pinDay } from '../recovery/transport.mjs';
import { guidance, names, rule } from '../workspace/client.mjs';
import { sha256 } from '../../run.mjs';
import { adaptCodex } from '../../../profiles/ollama.mjs';
import { supplied, original } from '../clubs/layout.mjs';

// Preserve the frozen clubs client adapter verbatim. The public verifier
// compares this section against the pinned source before each collection.
const prefix = 'mcp__repo__';
const namespace = 'mcp__repo';
const allowed = name => names.some(n => name === prefix + n);
function flat(item) {
  if (item.type === 'function_call') {
    if (item.namespace !== namespace || !names.includes(item.name)) throw new Error('Unexpected tool selection.');
    const { namespace: server, ...rest } = item;
    return { ...rest, name: prefix + item.name };
  }
  if (item.type === 'function_call_output' && Array.isArray(item.output)) {
    if (item.output.some(v => v.type !== 'input_text' || typeof v.text !== 'string')) throw new Error('Non-text tool result.');
    return { ...item, output: item.output.map(v => v.text).join('\n') };
  }
  if (item.role === 'developer' || item.role === 'system') throw new Error('Unexpected late developer content.');
  return item;
}

// Ollama's Responses adapter expects flat function names and string tool
// results. Only trusted initial developer messages enter the system field.
// Do not pass unrelated tools from the native client to the model.
function adapt(agent, request, packet, index) {
  const codex = agent === 'codex';
  const messages = codex ? packet.input : packet.messages;
  const stop = messages.findIndex(m => !['developer', 'user'].includes(m.role));
  // Later responses can legitimately quote a guide that was read with a tool.
  const source = JSON.stringify([packet.instructions, packet.system, stop < 0 ? messages : messages.slice(0, stop)]);
  const count = value => source.split(JSON.stringify(value).slice(1, -1)).length - 1;
  if (!messages?.length || count(guidance) !== 1 || count(rule) !== 0 ||
      !count(request) || (!index && count(request) !== 1) || packet.previous_response_id) {
    throw new Error('Unexpected project guidance or user request.');
  }
  if (!index && (messages.some(m => m.role === 'assistant') ||
      messages.findLast(m => m.role === 'user')?.content.at(-1)?.text !== request)) {
    throw new Error('Expected a fresh session with unchanged user text.');
  }
  let tools, body;
  if (codex) {
    const repo = packet.tools.filter(t => t.type === 'namespace' && t.name === namespace);
    if (repo.length !== 1) throw new Error('Missing workspace tool namespace.');
    tools = repo[0].tools.map(t => ({ ...t, name: prefix + t.name }));
    const boundary = messages.findIndex(m => !['developer', 'user'].includes(m.role));
    const start = boundary < 0 ? messages.length : boundary;
    if ((start === messages.length) !== (index === 0)) throw new Error('Unexpected Codex continuation.');
    const adapted = adaptCodex({ ...packet, input: messages.slice(0, start) }).packet;
    body = { ...adapted, tools, input: [...adapted.input, ...messages.slice(start).map(flat)], max_output_tokens: 768 };
  } else {
    tools = packet.tools;
    body = { ...packet, max_tokens: 768 };
  }
  if (tools.length !== names.length || new Set(tools.map(t => t.name)).size !== names.length ||
      !tools.every(t => allowed(t.name))) throw new Error('Unexpected tool inventory.');
  const hash = sha256(JSON.stringify([tools, body.reasoning, body.thinking, body.output_config, body.parallel_tool_calls]));
  return { body, hash };
}


// Paired openings must agree before the lookup filter. Compare full messages,
// guide, settings, tools and request. Even the starting Git commit is identical.
function prepare(agent, item, packet, index, filter, current) {
  const raw = inputDigest(agent, packet);
  assert.equal(current, original, 'The project guide changed.');
  const input = filter?.inspect(packet, item.request, current) ?? packet;
  const expected = supplied(filter ? 'optimized' : 'baseline', item.request);
  const active = input !== packet;
  assert.equal(active, expected !== original);
  // pinDay normalizes date metadata in place. Keep its input separate from
  // the native packet, including when no filter runs.
  const { body, hash } = adapt(agent, item.request, structuredClone(input), index);
  if (body.temperature !== undefined && body.temperature !== 0) throw new Error('Unexpected temperature.');
  body.temperature = 0;
  pinDay(agent, body, item.request);
  const copy = structuredClone(body);
  const messages = agent === 'codex' ? copy.input : copy.messages;
  const guide = messages.find(m => m.role === 'user').content[0];
  assert.equal(guide.text.split(expected).length, 2, 'Unexpected provider guide.');
  guide.text = guide.text.replace(expected, () => original);
  // The comparison copy contains exactly the guide before selection. The real
  // request to Ollama uses body, including every surviving byte.
  assert.equal(inputDigest(agent, packet), raw, 'Original packet changed.');
  return { body, hash, active, paired: !index && inputDigest(agent, copy) };
}

export async function execute({ open, agent, item, plan, observer, endpoint, log }) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint)) throw Error('Only local inference.');
  const calls = [], seen = new Set();
  let hash, blocked, failure = null, opening, active = false;
  const attempts = [];
  const { tools, result, final } = await open({
    item, agent, arm: 'baseline',
  }, (run, current) => bridge({ agent, run, model: plan.runtime.model, limit: plan.limit },
  async ({ packet, index, path, res, reject }) => {
    if (blocked) return reject();
    const identity = inputDigest(agent, packet);
    if (index !== calls.length || seen.has(identity)) {
      blocked = 'invalid';
      return reject();
    }
    seen.add(identity);
    const turn = prepare(agent, item, packet, index, null, await current());
    hash ??= turn.hash;
    if (hash !== turn.hash || hash !== plan.toolHashes[agent] ||
        turn.body[agent === 'codex' ? 'max_output_tokens' : 'max_tokens'] !== plan.output) {
      throw Error('Tool inventory, reasoning or output limit changed.');
    }
    if (!index) opening = turn.paired;
    assert.equal(turn.active, false);
    const choice = observer.inspect(turn.body);
    const field = agent === 'codex' ? 'max_output_tokens' : 'max_tokens';
    const budget = choice.body[field];
    if (budget !== plan.output) {
      assert.ok(!active && choice.eligible && budget === 2048);
      assert.deepEqual({ ...choice.body, [field]: plan.output }, turn.body);
      active = true;
    }
    const dispatch = { dispatch: index + 1, budget, eligible: choice.eligible, key: choice.key };
    attempts.push(dispatch);
    await log(dispatch);
    const out = await forward({ agent, res, send: consume =>
      postLocal(endpoint, path, choice.body, AbortSignal.timeout(600000), consume) });
    if (out.failure) {
      blocked = 'unmetered';
      failure = out.failure;
      await log({ failure });
    } else {
      const { charge } = out;
      calls.push(charge);
      await log({ charge });
      if (charge.output >= budget ||
          charge.input + charge.cacheRead + charge.cacheWrite + charge.output >= plan.context) blocked = 'limit';
      if (!out.connected) blocked ??= 'exit';
    }
    if (blocked) return reject(true);
    try { res.end(agent === 'codex' ? codexEvents(out.bytes.toString('utf8')) : out.bytes); }
    catch { blocked = 'invalid'; return reject(true); }
  }));
  observer.finish({ failure, tools });
  assert.ok(opening && attempts.length);
  const outcome = blocked ? { status: blocked, answer: '' } : parse(agent, result, calls);
  const status = outcome.status === 'complete' && !outcome.answer.trim() ? 'exit' : outcome.status;
  const last = tools.findLastIndex(t => t.tool === 'write_file' && t.ok), edited = last !== -1;
  const working = edited && final !== item.files[item.file] &&
    await gradeCode(final, [...item.publicTests, ...item.tests]);
  const verified = edited && tools.slice(last + 1).some(t => t.tool === 'check' && t.ok);
  const passed = status === 'complete' && edited && working && verified;
  return { opening, status, failure, active, edited, working, verified, passed, calls,
    tools: tools.map(({ tool, ok }) => ({ tool, ok })) };
}
