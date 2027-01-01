import assert from 'node:assert/strict';
import { prepare as adapted } from '../row-hook/transport.mjs';
import { fact } from '../row-hook/client.mjs';
import { gradeCode } from '../code-grade.mjs';
import { postLocal } from '../grounded/transport.mjs';
import { codexEvents } from '../workspace/transport.mjs';
import { bridge } from '../first-save/bridge.mjs';
import { inputDigest } from '../steady/stability.mjs';
import { parse } from '../finish/transport.mjs';
import { forward } from '../repair-usage/measure.mjs';

// The earlier bridge validated the exact source and moved it. For the
// installed comparison restore the original, validated developer message.
// All client and local provider adaptations unrelated to the field stay fixed.
export function restore(body, packet, item) {
  const isRequest = m => m.role === 'user' && m.content?.at(-1)?.text === item.request;
  const original = packet.input.findIndex(isRequest);
  const request = body.input.findIndex(isRequest);
  assert.ok(original > 0 && request > 0);
  const source = packet.input[original + 1];
  const literal = fact(item);
  assert.ok(literal && source?.role === 'developer' && source.type === 'message');
  const content = [{ type: 'input_text', text: literal }];
  assert.deepEqual(source.content, content);
  assert.deepEqual(body.input[request - 1], { type: 'message', role: 'user', content });
  assert.deepEqual(body.input[request], packet.input[original]);
  const input = [...body.input];
  input.splice(request - 1, 2, input[request], structuredClone(source));
  return { ...body, input };
}

export function prepare(agent, arm, item, packet, index, plan) {
  assert.ok(arm !== 'adapter' || agent === 'codex');
  const mode = arm === 'adapter' ? 'optimized' : arm;
  const turn = adapted(agent, mode, item, packet, index, plan);
  if (turn.active && agent === 'codex' && arm === 'optimized') {
    turn.body = restore(turn.body, packet, item);
  }
  if (turn.hash !== plan.toolHashes[agent]) throw Error('Tool inventory or reasoning changed.');
  return turn;
}

export async function execute({ open, agent, arm, item, plan, endpoint, log, probe = false }) {
  const calls = [], seen = new Set();
  let blocked, failure = null, opening, active = false;
  const { tools, result, final } = await open({
    item, agent, arm: arm === 'adapter' ? 'optimized' : arm,
  }, run => bridge({ agent, run, model: plan.runtime.model, limit: plan.limit },
  async ({ packet, index, path, res, reject }) => {
    if (blocked) return reject();
    const identity = inputDigest(agent, packet);
    if (index !== calls.length || seen.has(identity)) {
      blocked = 'invalid';
      return reject();
    }
    seen.add(identity);
    const turn = prepare(agent, arm, item, packet, index, plan);
    if (!index) {
      opening = turn.paired;
      active = turn.active;
      if (probe) { blocked = 'probe'; return reject(); }
    }
    if (turn.active !== active) throw Error('Hook activation changed.');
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
    return { opening, active };
  }
  const outcome = blocked ? { status: blocked, answer: '' } : parse(agent, result, calls);
  const status = outcome.status === 'complete' && !outcome.answer.trim() ? 'exit' : outcome.status;
  const last = tools.findLastIndex(t => t.tool === 'write_file' && t.ok), edited = last !== -1;
  const working = edited && final !== item.files[item.file] &&
    await gradeCode(final, [...item.publicTests, ...item.tests]);
  const verified = edited && tools.slice(last + 1).some(t => t.tool === 'check' && t.ok);
  return { status, failure, active, edited, working, verified, calls,
    tools: tools.map(({ tool, ok }) => ({ tool, ok })), answer: outcome.answer.trim() };
}
