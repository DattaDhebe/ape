import { prepare as standard } from '../recovery/transport.mjs';
import { marker as prefix } from '../../../profiles/row-hook.mjs';
import { fact } from './client.mjs';
import { gradeCode } from '../code-grade.mjs';
import { guidance } from '../workspace/client.mjs';
import { postLocal } from '../grounded/transport.mjs';
import { codexEvents } from '../workspace/transport.mjs';
import { bridge } from '../first-save/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { inputDigest } from '../steady/stability.mjs';

import { parse } from '../finish/transport.mjs';
import { whileBuffered } from '../metering/wait.mjs';

// Verify the client emitted the expected record before adapting it for
// local Qwen. Hash every opening against the control including project
// instructions and Git state. Never promote any variable text to a role.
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
    // Qwen ignores later Codex developer messages. Keep the role stable,
    // putting the verified record in a separate data message before the user.
    const pos = body.input.findIndex(t => t.role === 'user' && t.content?.at(-1)?.text === item.request);
    if (pos < 0) throw Error('Missing user request.');
    body.input.splice(pos, 0, { type: 'message', role: 'user', content: [{ type: 'input_text', text: reminder }] });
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
  return { body, hash, active, paired: !index && inputDigest(agent, control) };
}

export async function execute({ open, endpoint, agent, arm, item, plan, log, probe = false }) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint)) throw new Error('Expected a local provider.');
  const calls = [], requests = new Set();
  let problem, opening, active = false;
  const { tools, result, final } = await open({ item, arm, agent }, run => bridge({
    agent, model: plan.runtime.model, limit: plan.limit, run,
  }, async ({ packet, index, path, res, reject }) => {
    const identity = inputDigest(agent, packet);
    if (problem || index !== calls.length || requests.has(identity)) {
      problem ??= 'invalid';
      return reject();
    }
    requests.add(identity);
    const turn = prepare(agent, arm, item, packet, index, plan);
    if (turn.hash !== plan.toolHashes[agent]) throw Error('Changed tools or reasoning settings.');
    if (!index) {
      opening = turn.paired;
      active = turn.active;
      if (probe) return reject();
    }
    if (turn.active !== active) throw Error('Changed evidence.');
    const counter = meter(agent, { ollama: true });
    const parts = [];
    await log({ dispatch: index + 1, ...(index === 0 && { opening }) });
    let usage, pending;
    try {
      pending = await whileBuffered(res, () => postLocal(endpoint, path, turn.body,
        AbortSignal.timeout(600000), part => {
          counter.push(part);
          parts.push(part);
        }));
      usage = counter.finish();
    } catch {
      problem = 'unmetered';
      return reject(true);
    }
    calls.push(usage);
    await log({ charge: usage });
    if (usage.output >= plan.output || usage.input + usage.cacheRead + usage.cacheWrite + usage.output >= plan.context) {
      problem = 'limit';
      return reject(true);
    }
    if (!pending.connected || problem) {
      problem ??= 'exit';
      return reject(true);
    }
    try {
      const bytes = Buffer.concat(parts);
      const output = agent === 'codex' ? codexEvents(bytes.toString('utf8')) : bytes;
      if (!res.headersSent) res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.end(output);
    } catch {
      problem = 'invalid';
      return reject(true);
    }
  }));
  if (probe) {
    if (!opening || calls.length || result.ok) throw Error('Unexpected probe response.');
    return { opening, active };
  }
  const outcome = problem ? { status: problem, answer: '' } : parse(agent, result, calls);
  const status = outcome.status === 'complete' && !outcome.answer.trim() ? 'exit' : outcome.status;
  const lastSave = tools.findLastIndex(t => t.tool === 'write_file' && t.ok);
  const edited = lastSave !== -1;
  const working = edited && final !== item.files[item.file] &&
    await gradeCode(final, [...item.publicTests, ...item.tests]);
  const verified = edited && tools.slice(lastSave + 1).some(t => t.tool === 'check' && t.ok);
  return { status, active, edited, working, verified, calls,
    tools: tools.map(({ tool, ok }) => ({ tool, ok })), answer: outcome.answer.trim() };
}
