import assert from 'node:assert/strict';
import { forward } from '../repair-usage/measure.mjs';
import { prepare as standard } from '../recovery/transport.mjs';
import { marker as prefix } from '../../../profiles/parcel-hook.mjs';
import { fact } from './client.mjs';
import { gradeCode } from '../code-grade.mjs';
import { guidance } from '../workspace/client.mjs';
import { postLocal } from '../grounded/transport.mjs';
import { codexEvents } from '../workspace/transport.mjs';
import { bridge } from '../first-save/bridge.mjs';
import { inputDigest } from '../steady/stability.mjs';

import { parse } from '../finish/transport.mjs';

// Check the actual hook context. Exclude only that context from the
// paired opening digest. Forward it exactly where each client put it.
export function prepare(agent, arm, item, packet, index, plan) {
  if (!['baseline', 'optimized'].includes(arm)) throw Error('Unknown setup.');
  const reminder = arm === 'optimized' ? fact(item) : null;
  const active = !!reminder;
  const codex = agent === 'codex';
  const count = (object, value) => JSON.stringify(object).split(JSON.stringify(value).slice(1, -1)).length - 1;
  if (!index && count(packet, prefix) !== Number(active)) throw Error('Unexpected record hook activation.');
  const copy = structuredClone(packet);
  if (active && codex) {
    const pos = copy.input.findIndex(t => t.role === 'user' && t.content?.at(-1)?.text === item.request);
    const msg = copy.input[pos + 1];
    const part = msg?.content?.[0];
    if (pos < 1 || msg?.role !== 'developer' || msg.type !== 'message' || msg.content?.length !== 1 ||
        part?.type !== 'input_text' || part.text !== reminder ||
        Object.keys(part).some(k => !['type', 'text'].includes(k)) ||
        Object.keys(msg).some(k => !['role', 'type', 'content', 'id'].includes(k))) throw Error('Unexpected Codex cue.');
    copy.input.splice(pos + 1, 1);
  }
  const { body, hash } = standard(agent, 'baseline', item, copy, index);
  body[codex ? 'max_output_tokens' : 'max_tokens'] = plan.output;
  const control = structuredClone(body);
  if (active && codex) {
    const request = t => t.role === 'user' && t.content?.at(-1)?.text === item.request;
    const pos = body.input.findIndex(request);
    const original = packet.input.findIndex(request);
    assert.ok(pos > 0 && original > 0);
    assert.deepEqual(body.input[pos], packet.input[original]);
    body.input.splice(pos + 1, 0, structuredClone(packet.input[original + 1]));
  } else if (active) {
    const message = control.messages[1];
    const content = message?.content;
    const part = Array.isArray(content) && content.length === 1 && content[0].type === 'text' ?
      content[0] : null;
    const text = index && typeof content === 'string' ? content : part?.text;
    const marker = 'UserPromptSubmit hook additional context: ' + reminder + '\n\n';
    if (message?.role !== 'system' || !text?.startsWith('# Environment\n') ||
        !text.includes('\n\n' + marker + "Today's date is ") || text.split(marker).length !== 2) {
      throw Error('Unexpected Claude cue.');
    }
    if (!index) part.text = text.replace(marker, '');
  }
  if (!index && (count(body, prefix) !== Number(active) || active && count(body, reminder) !== 1 ||
      count(body, guidance) !== 1 || count(control, prefix))) throw Error('Unmatched role or record.');
  if (hash !== plan.toolHashes[agent]) throw Error('Tool inventory or reasoning changed.');
  return { body, hash, active, paired: !index && inputDigest(agent, control) };
}

export async function execute({ open, agent, arm, item, plan, endpoint, log, probe = false }) {
  const calls = [], seen = new Set();
  let blocked, failure = null, opening, active = false;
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
