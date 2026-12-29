import { prepare as standard } from '../recovery/transport.mjs';
import { singleLabel, reminder } from '../../../profiles/label-hook.mjs';
import { guidance } from '../workspace/client.mjs';
import { postLocal } from '../grounded/transport.mjs';
import { codexEvents } from '../workspace/transport.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { classifyFailure } from '../checked/diagnose.mjs';
import { inputDigest } from '../steady/stability.mjs';

import { parse } from '../finish/transport.mjs';
import { whileBuffered } from '../metering/wait.mjs';

// Verify the client emitted the expected reminder before adapting it for
// local Qwen. Hash every opening against the control including project
// instructions and Git state. Never promote any variable text to a role.
export function prepare(agent, arm, item, packet, index, plan) {
  if (!['baseline', 'optimized'].includes(arm)) throw Error('Unknown setup.');
  const active = arm === 'optimized' && singleLabel(item.request);
  const codex = agent === 'codex';
  const count = (object, value) => JSON.stringify(object).split(value).length - 1;
  if (count(packet, reminder) !== Number(active)) throw Error('Unexpected label hook activation.');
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
    // The local template ignores a late developer message. Keep it at
    // the end of the trusted prefix, after all existing instructions.
    body.instructions += '\n\n' + reminder;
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
  if (count(body, reminder) !== Number(active) || count(body, guidance) !== 1 ||
      !index && count(control, reminder)) throw Error('Unmatched role or reminder.');
  return { body, hash, active, paired: !index && inputDigest(agent, control) };
}

export async function execute({ open, endpoint, agent, arm, item, plan, onCharge, firstInput, probe = false }) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint)) throw new Error('Only local inference is supported.');
  const calls = [];
  let refused = false, problem;
  const requests = new Set();
  let completed = 0;
  const { tools, result } = await open({ request: item.request, arm, agent }, run => bridge({
    agent, model: plan.runtime.model, limit: plan.limit, run,
  }, async ({ packet, index, path, res, reject }) => {
    if (refused) return reject();
    // A native retry must never race a pending charge or buy a second
    // response for a replayed turn. Keep the first charge and fail delivery.
    const identity = inputDigest(agent, packet);
    if (index !== completed || requests.has(identity)) {
      refused = true;
      return reject();
    }
    requests.add(identity);
    const { body, hash, paired, active } = prepare(agent, arm, item, packet, index, plan);
    if (hash !== plan.toolHashes[agent]) throw new Error('Client tools or reasoning settings changed.');
    if (!index) {
      firstInput(paired, active);
      if (probe) return reject();
    }
    const counter = meter(agent, { ollama: true });
    const parts = [];
    const signal = AbortSignal.timeout(135000);
    try {
      const pending = await whileBuffered(res, () => postLocal(endpoint, path, body, signal, part => {
        counter.push(part);
        parts.push(part);
      }));
      if (!pending.connected) refused = true;
    } catch (error) {
      if (!signal.aborted || signal.reason?.name !== 'TimeoutError') throw error;
      problem = 'no-final';
      refused = true;
      return reject();
    }
    let usage;
    try {
      usage = counter.finish();
    } catch {
      // Never send malformed provider output to the client or allow a retry
      // on a call whose price is unknown. Keep prior measured charges.
      problem = classifyFailure(Buffer.concat(parts));
      refused = true;
      return reject();
    }
    // Persist the charge even if a subsequent receipt check stops collection.
    calls.push(usage);
    await onCharge(usage);
    if (usage.output > plan.output) throw new Error('Output limit exceeded.');
    if (usage.input + usage.cacheRead + usage.cacheWrite + usage.output >= plan.context) {
      throw new Error('Reached context ceiling.');
    }
    const bytes = Buffer.concat(parts);
    let output;
    try { output = agent === 'codex' ? codexEvents(bytes.toString('utf8')) : bytes; }
    catch {
      refused = true;
      return reject();
    }
    if (refused) return reject();
    completed++;
    if (!res.headersSent) res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(output);
  }));
  if (probe) {
    if (calls.length || result.ok) throw Error('Unexpected probe response.');
    return;
  }
  if (problem) return { id: item.id, status: 'unmetered', calls, problem };
  if (!calls.length) throw new Error('Missing inference charge.');
  const outcome = parse(agent, result, calls);
  const answer = outcome.answer;
  return { id: item.id, answer, status: refused ? 'exit' : outcome.status, tools, calls };
}
