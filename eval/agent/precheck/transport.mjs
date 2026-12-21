import { prepare as standard } from '../map/transport.mjs';
import { codexEvents, reconcile } from '../workspace/transport.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { classifyFailure } from '../checked/diagnose.mjs';
import { sawSource } from '../map/lookup.mjs';
import { approval } from './fixture.mjs';
import { reminder } from '../../../profiles/precheck.mjs';
import { inputDigest } from '../steady/stability.mjs';

const wrapper = 'PostToolUse:mcp__repo__read_file hook additional context: ';

// The native clients deliver the same approved example in different places.
// Accept only the exact approved hook context next to the confirmed read.
// Keep the original tool result intact. Ollama receives the example as a
// separate, lower-privilege text message immediately after the tool result.
export function prepare(agent, arm, item, packet, index) {
  if (!['baseline', 'optimized'].includes(arm)) throw new Error('Unexpected arm.');
  const codex = agent === 'codex';
  const key = codex ? 'input' : 'messages';
  const original = packet[key];
  const expected = arm === 'optimized' ? reminder(approval(item)) : null;
  const message = expected && (codex ? expected : wrapper + expected);
  const positions = [];
  for (const [i, part] of original.entries()) {
    if (part.role !== (codex ? 'developer' : 'system')) continue;
    if (!original.slice(0, i).some(m => m.type === 'function_call' || m.role === 'assistant')) {
      if (JSON.stringify(part.content).includes('Public check failed on the original file.')) {
        throw new Error('Hook context before any read.');
      }
      continue;
    }
    // Claude Code may represent earlier text blocks as plain strings after a turn.
    const text = !codex && typeof part.content === 'string' ? part.content :
      Array.isArray(part.content) && part.content.length === 1 &&
      part.content[0]?.type === (codex ? 'input_text' : 'text') && part.content[0]?.text;
    if (!index || !message || text !== message) throw new Error('Unexpected hook content.');
    positions.push(i);
  }
  if (positions.length > 1) throw new Error('Repeated hook context.');
  const [position] = positions;
  const plain = positions.length ? { ...packet, [key]: original.filter((_, i) => i !== position) } : packet;
  const result = standard(agent, 'baseline', item, plain, index);
  if (!positions.length) return { ...result, shown: false };
  const list = result.body[key].slice();
  // Codex inserts the note before the result. Claude Code adds it after.
  const slot = codex ? list.length - (original.length - position - 1) : position - 1;
  const pair = list.slice(slot - 1, slot + 1);
  const calls = codex ? [pair[0]] : (Array.isArray(pair[0]?.content) ? pair[0].content : [])
    .filter(c => c.type === 'tool_use' && c.name === 'mcp__repo__read_file' && c.input?.path === item.file);
  const [read] = calls;
  const exact = codex ? pair : [{ role: 'assistant', content: calls }, {
    role: 'user', content: (Array.isArray(pair[1]?.content) ? pair[1].content : [])
      .filter(c => c.type === 'tool_result' && c.tool_use_id === read?.id),
  }];
  if (calls.length !== 1 || read?.name !== 'mcp__repo__read_file' || !sawSource(agent, { [key]: exact }, item) ||
      !sawSource(agent, { [key]: pair }, item)) {
    throw new Error('Missing the original source beside a hook message.');
  }
  const args = codex ? JSON.parse(read.arguments) : read.input;
  if (args.path !== item.file || Object.keys(args).length !== 1) throw new Error('Unexpected partial read.');
  const note = { role: 'user', content: [{ type: codex ? 'input_text' : 'text', text: expected }] };
  list.splice(slot + 1, 0, codex ? { type: 'message', ...note } : note);
  result.body = { ...result.body, [key]: list };
  return { ...result, shown: true };
}

function parse(agent, cli, calls) {
  const failed = status => ({ status, answer: '' });
  if (cli.capped) return failed('limit');
  let r, events;
  try {
    if (agent === 'claude') r = JSON.parse(cli.stdout);
    else events = cli.stdout.trim().split(/\r?\n/).map(line => JSON.parse(line));
  } catch { return failed('exit'); }
  if (agent === 'claude') {
    if (r.usage) reconcile(agent, r.usage, calls);
    if (r.subtype === 'error_max_turns') return failed('limit');
    if (cli.ok && r.usage && r.type === 'result' && r.subtype === 'success' &&
        !r.is_error && typeof r.result === 'string') return { status: 'complete', answer: r.result };
  } else if (cli.ok) {
    const last = events.filter(e => e.type === 'item.completed' && e.item?.type === 'agent_message').at(-1);
    if (events.at(-1)?.type === 'turn.completed' && typeof last?.item.text === 'string') {
      reconcile(agent, events.at(-1).usage, calls);
      return { status: 'complete', answer: last.item.text };
    }
  }
  return failed('exit');
}

export async function execute({ open, endpoint, agent, arm, item, plan, onCharge, firstInput }) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint)) throw new Error('Only local inference is supported.');
  const calls = [];
  let shownAt = null;
  let refused = false, consulted = false, problem;
  const { tools, final, result } = await open({ item, arm, agent }, run => bridge({
    agent, model: plan.runtime.model, limit: plan.limit, run,
  }, async ({ packet, index, path, res, reject }) => {
    if (refused) return reject();
    const { body, hash, shown } = prepare(agent, arm, item, packet, index);
    if (hash !== plan.toolHashes[agent]) throw new Error('Client tools or reasoning settings changed.');
    if (!index) firstInput(inputDigest(agent, body));
    if (!shown && shownAt !== null) throw new Error('Dropped a hook message.');
    const counter = meter(agent, { ollama: true });
    const parts = [];
    const signal = AbortSignal.timeout(240000);
    try {
      const response = await fetch(endpoint + path, { method: 'POST', body: JSON.stringify(body),
        headers: { 'content-type': 'application/json' }, redirect: 'error', signal });
      if (!response.ok) throw new Error('Local model returned HTTP ' + response.status + '. Charge unknown.');
      for await (const part of response.body) {
        counter.push(part);
        parts.push(part);
      }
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
    // Only count evidence in a packet after a metered model response.
    if (!item.inline && index && sawSource(agent, body, item)) consulted = true;
    if (shown && shownAt === null) shownAt = index + 1;
    calls.push(usage);
    await onCharge(usage);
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
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(output);
  }));
  if (problem) return { id: item.id, status: 'unmetered', calls, problem, shownAt };
  if (!calls.length) throw new Error('Missing inference charge.');
  const outcome = parse(agent, result, calls);
  const answer = item.file ? (tools.some(t => t.tool === 'write_file' && t.ok) ? final : '') : outcome.answer;
  return { id: item.id, answer, status: refused ? 'exit' : outcome.status, tools, calls, consulted, shownAt };
}
