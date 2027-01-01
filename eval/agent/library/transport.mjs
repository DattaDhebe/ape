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
import { layout, original } from './layout.mjs';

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
function adapt(agent, arm, request, packet, index) {
  const codex = agent === 'codex';
  const messages = codex ? packet.input : packet.messages;
  const stop = messages.findIndex(m => !['developer', 'user'].includes(m.role));
  // Later responses can legitimately quote a guide that was read with a tool.
  const source = JSON.stringify([packet.instructions, packet.system, stop < 0 ? messages : messages.slice(0, stop)]);
  const count = value => source.split(JSON.stringify(value).slice(1, -1)).length - 1;
  if (!messages?.length || count(guidance) !== 1 || count(rule) !== Number(arm !== 'baseline') ||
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


// Pair the actual request before inference. Mask the verified guide blocks on
// an audit copy only, plus the deterministic one-commit Git status hash.
function pairedInput(agent, arm, item, body) {
  const copy = structuredClone(body);
  const codex = agent === 'codex';
  const messages = codex ? copy.input : copy.messages;
  const active = arm !== 'baseline';
  const { root, sections } = layout(agent, arm);
  const texts = [active ? root : original];
  if (active && item.cwd) texts.push(sections.find(s => s.path === item.cwd).text);
  const source = JSON.stringify(messages);
  const count = t => source.split(JSON.stringify(t.trimEnd()).slice(1, -1)).length - 1;
  if (texts.some(text => count(text) !== 1)) throw new Error('Missing or repeated root or local text.');
  for (const { text, path } of sections) {
    if (count(text) !== Number(path === item.cwd)) throw new Error('Reference mismatch.');
  }
  for (const message of messages) {
    const chunks = typeof message.content === 'string' ? [message] : message.content ?? [];
    for (const chunk of chunks) {
      const k = chunk === message ? 'content' : 'text';
      if (typeof chunk[k] !== 'string') continue;
      for (const text of texts) chunk[k] = chunk[k].replace(text.trimEnd(), '[guide]');
      if (!codex && chunk[k].startsWith('<system-reminder>') && chunk[k].includes('# gitStatus')) {
        chunk[k] = chunk[k].replace(/(Recent commits:\n)[0-9a-f]{7,40}( Initial project\n)/, '$1[commit]$2');
      }
      if (texts.length === 2 && chunk[k].includes('[guide]')) {
        const wrapper = codex ? '[guide]\n\n\n[guide]' :
          /\[guide\]\n\nContents of [^\n]+[\\/]packages[\\/][a-z]+[\\/]CLAUDE\.md \(project instructions, checked into the codebase\):\n\n\[guide\]/;
        chunk[k] = chunk[k].replace(wrapper, '[guide]');
        if (chunk[k].split('[guide]').length !== 2) throw new Error('Unexpected nested guide layout.');
      }
    }
  }
  return inputDigest(agent, copy);
}

export function prepare(agent, arm, item, packet, index) {
  const { body, hash } = adapt(agent, arm, item.request, packet, index);
  if (body.temperature !== undefined && body.temperature !== 0) throw new Error('Unexpected temperature.');
  body.temperature = 0;
  pinDay(agent, body, item.request);
  return { body, hash, active: arm !== 'baseline', paired: !index && pairedInput(agent, arm, item, body) };
}

export async function execute({ open, agent, arm, item, plan, endpoint, log, probe = false }) {
  if (!probe && !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint)) throw Error('Only local inference.');
  const calls = [], seen = new Set();
  let hash, blocked, failure = null, opening, active = false;
  const { tools, result, final } = await open({
    item, agent, arm,
  }, run => bridge({ agent, run, model: plan.runtime.model, limit: plan.limit },
  async ({ packet, index, path, res, reject }) => {
    if (blocked) return reject();
    const identity = inputDigest(agent, packet);
    if (index !== calls.length || seen.has(identity)) {
      blocked = 'invalid';
      return reject();
    }
    seen.add(identity);
    const turn = prepare(agent, arm, item, packet, index);
    hash ??= turn.hash;
    if (hash !== turn.hash || (!probe && hash !== plan.toolHashes[agent]) ||
        turn.body[agent === 'codex' ? 'max_output_tokens' : 'max_tokens'] !== plan.output) {
      throw Error('Tool inventory, reasoning or output limit changed.');
    }
    if (!index) {
      opening = turn.paired;
      active = turn.active;
      if (probe) { blocked = 'probe'; return reject(); }
    }
    if (turn.active !== active) throw Error('Guide activation changed.');
    await log({ dispatch: index + 1, ...(!index && { opening }) });
    const out = await forward({ agent, res, send: consume =>
      postLocal(endpoint, path, turn.body, AbortSignal.timeout(600000), consume) });
    if (out.failure) {
      blocked = 'unmetered';
      failure = out.failure;
      await log({ failure });
    } else {
      const { charge } = out;
      calls.push(charge);
      await log({ charge });
      if (charge.output >= plan.output ||
          charge.input + charge.cacheRead + charge.cacheWrite + charge.output >= plan.context) blocked = 'limit';
      if (!out.connected) blocked ??= 'exit';
    }
    if (blocked) return reject(true);
    try { res.end(agent === 'codex' ? codexEvents(out.bytes.toString('utf8')) : out.bytes); }
    catch { blocked = 'invalid'; return reject(true); }
  }));
  if (probe) {
    assert.ok(opening && !calls.length && !result.ok && blocked === 'probe');
    return { opening, active, hash };
  }
  const outcome = blocked ? { status: blocked, answer: '' } : parse(agent, result, calls);
  const status = outcome.status === 'complete' && !outcome.answer.trim() ? 'exit' : outcome.status;
  const last = tools.findLastIndex(t => t.tool === 'write_file' && t.ok), edited = last !== -1;
  const working = edited && final !== item.files[item.file] &&
    await gradeCode(final, [...item.publicTests, ...item.tests]);
  const verified = edited && tools.slice(last + 1).some(t => t.tool === 'check' && t.ok);
  return { status, failure, active, edited, working, verified, calls,
    references: tools.filter(t => t.tool === 'read_file' && t.kind === 'reference' && t.ok).length,
    tools: tools.map(({ tool, ok }) => ({ tool, ok })), answer: outcome.answer.trim() };
}
