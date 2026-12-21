import { prepare as standard } from '../map/transport.mjs';
import { codexEvents, reconcile } from '../workspace/transport.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { classifyFailure } from '../checked/diagnose.mjs';
import { sawSource } from '../map/lookup.mjs';
import { inputDigest } from '../steady/stability.mjs';

// Match only successful saves with a public test result in the client packet.
// A manual check, user-supplied text or a model's claim cannot qualify.
export function receipts(agent, body, item) {
  if (!item.file) return [];
  const codex = agent === 'codex';
  const writes = new Set();
  const found = [];
  for (const part of codex ? body.input : body.messages) {
    const events = codex ? [part] : Array.isArray(part.content) ? part.content : [];
    for (const event of events) {
      const call = codex ? event.type === 'function_call' : part.role === 'assistant' && event.type === 'tool_use';
      if (call && event.name === 'mcp__repo__write_file') {
        let args = event.input;
        if (codex) {
          try { args = JSON.parse(event.arguments); } catch { continue; }
        }
        if (args?.path === item.file && typeof args.content === 'string') writes.add(codex ? event.call_id : event.id);
      }
      if (codex ? event.type !== 'function_call_output' : part.role !== 'user' || event.type !== 'tool_result') continue;
      const id = codex ? event.call_id : event.tool_use_id;
      if (!id || !writes.delete(id) || event.is_error || event.status && event.status !== 'completed') continue;
      const output = codex ? event.output : event.content;
      const text = Array.isArray(output) && output.length === 1 && output[0]?.type === 'text' ? output[0].text :
        typeof output === 'string' && codex ? output.replace(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/, '') : output;
      if (text === 'Saved.\nPASS ' + item.publicTests.length + ' public tests.') found.push('pass');
      else if (item.publicTests.some((v, i) =>
        text === 'Saved.\nFAIL public test ' + (i + 1) + ' ' + JSON.stringify(v))) found.push('fail');
    }
  }
  return found;
}

export function prepare(agent, arm, item, packet, index) {
  if (!['baseline', 'optimized'].includes(arm)) throw new Error('Unexpected setup.');
  const result = standard(agent, 'baseline', item, packet, index);
  const feedback = receipts(agent, result.body, item);
  if (feedback.length && (!index || arm !== 'optimized')) throw new Error('Unexpected check receipt.');
  return { ...result, feedback };
}

export function matchReceipts(tools, feedback, complete) {
  const sent = tools.filter(a => a.checked === 'pass' || a.checked === 'fail');
  if (feedback.some((v, i) => sent[i]?.checked !== v) || complete && sent.length !== feedback.length) {
    throw new Error('Metered check receipts differ from the host log.');
  }
  sent.forEach((a, i) => { a.received = i < feedback.length; });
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
  let shownAt = null, received = [];
  let refused = false, consulted = false, problem;
  const { tools, final, result } = await open({ item, arm, agent }, run => bridge({
    agent, model: plan.runtime.model, limit: plan.limit, run,
  }, async ({ packet, index, path, res, reject }) => {
    if (refused) return reject();
    const { body, hash, feedback } = prepare(agent, arm, item, packet, index);
    if (hash !== plan.toolHashes[agent]) throw new Error('Client tools or reasoning settings changed.');
    if (!index) firstInput(inputDigest(agent, body));
    if (received.some((v, i) => v !== feedback[i])) throw new Error('Dropped a check receipt.');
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
    received = feedback;
    if (received.length && shownAt === null) shownAt = index + 1;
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
  matchReceipts(tools, received, outcome.status === 'complete' && !refused);
  const answer = item.file ? (tools.some(t => t.tool === 'write_file' && t.ok) ? final : '') : outcome.answer;
  return { id: item.id, answer, status: refused ? 'exit' : outcome.status, tools, calls, consulted, shownAt };
}
