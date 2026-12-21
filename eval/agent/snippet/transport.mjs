import { prepare as standard } from '../map/transport.mjs';
import { codexEvents, reconcile } from '../workspace/transport.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { classifyFailure } from '../checked/diagnose.mjs';
import { sawSource } from '../map/lookup.mjs';
import { inputDigest } from '../steady/stability.mjs';
import { tip } from '../../../profiles/snippet.mjs';

// Verify the unchanged source and the separate tip in the actual metered
// request. Only a matched read of the approved path can count. Never use
// arbitrary text in client messages or a model's echo as proof.
export function delivered(agent, body, item) {
  const source = item.files[item.file];
  if (!source || source.length < 500) return false;
  const codex = agent === 'codex';
  const list = codex ? body.input : body.messages;
  let seen = false;
  const reads = new Map();
  for (const part of list) {
    const events = codex ? [part] : Array.isArray(part.content) ? part.content : [];
    for (const event of events) {
      const call = codex ? event.type === 'function_call' : part.role === 'assistant' && event.type === 'tool_use';
      if (call && event.name === 'mcp__repo__read_file') {
        let args = event.input;
        if (codex) {
          try { args = JSON.parse(event.arguments); } catch { continue; }
        }
        if (args?.path === item.file && Object.keys(args).length === 1) reads.set(codex ? event.call_id : event.id, event);
      }
      if (codex ? event.type !== 'function_call_output' : part.role !== 'user' || event.type !== 'tool_result') continue;
      const id = codex ? event.call_id : event.tool_use_id;
      if (!id || !reads.has(id) || event.is_error || event.status && event.status !== 'completed') continue;
      reads.delete(id);
      const output = codex ? event.output : event.content;
      const matches = Array.isArray(output) ?
        output.length === 2 && output.every(v => v.type === 'text') && output[0].text === source && output[1].text === tip :
        typeof output === 'string' &&
        (codex ? output.replace(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/, '') : output) === source + '\n' + tip;
      if (matches) {
        if (seen) throw new Error('Duplicate edit advice.');
        seen = true;
      }
    }
  }
  return seen;
}

export function prepare(agent, arm, item, packet, index) {
  if (!['baseline', 'optimized'].includes(arm)) throw new Error('Unexpected setup.');
  const result = standard(agent, 'baseline', item, packet, index);
  const shown = delivered(agent, result.body, item);
  if (shown && (!index || arm !== 'optimized')) throw new Error('Unexpected edit advice.');
  return { ...result, shown };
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
    if (!shown && shownAt !== null) throw new Error('Dropped the read containing the tip.');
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
    if (!item.inline && index && (shown || sawSource(agent, body, item))) consulted = true;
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
