import { codexEvents, reconcile } from '../workspace/transport.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { classifyFailure } from '../checked/diagnose.mjs';
import { inputDigest } from '../steady/stability.mjs';

import { initial, prepare as native } from '../volume/transport.mjs';
import { receipts } from '../readback/receipt.mjs';

// Use one synthetic calendar day even across a midnight boundary. Modify
// only native environment metadata preceding the first assistant reply, never a request,
// project rule, tool result or assistant output. Meter the exact body sent.
export const day = '2026-12-22';
export function pinDay(agent, body, request) {
  const codex = agent === 'codex';
  const messages = codex ? body.input : body.messages;
  let pinned = 0;
  for (const m of messages) {
    if (!['user', 'system'].includes(m.role)) break;
    const chunks = typeof m.content === 'string' ? [m] : m.content ?? [];
    for (const chunk of chunks) {
      const key = chunk === m ? 'content' : 'text';
      const text = chunk[key];
      if (typeof text !== 'string') continue;
      if (codex && m.role === 'user' && text === request) return pinned;
      const environment = codex ? m.role === 'user' && text.startsWith('<environment_context>') :
        m.role === 'system' && text.startsWith('# Environment\n');
      if (!environment) continue;
      const date = codex ? /(<current_date>)\d{4}-\d{2}-\d{2}(?=<\/current_date>)/g :
        /(^Today's date is )\d{4}-\d{2}-\d{2}\b/gm;
      chunk[key] = text.replace(date, (_, prefix) => {
        if (++pinned > 1) throw new Error('Ambiguous environment date.');
        return prefix + day;
      });
    }
  }
  return pinned;
}

export function prepare(agent, arm, item, packet, index) {
  if (!['baseline', 'counts', 'optimized'].includes(arm)) throw new Error('Unknown setup.');
  const mode = arm === 'baseline' ? 'baseline' : 'optimized';
  const { body, hash } = native(agent, mode, item, packet, index);
  const pinned = pinDay(agent, body, item.request);
  return { body, hash, pinned, paired: !index && initial(agent, mode, body) };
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
  const reports = receipts(agent);
  let refused = false, problem;
  const { tools: actions, final, result } = await open({ item, arm, agent }, (run, markTurn) => bridge({
    agent, model: plan.runtime.model, limit: plan.limit, run,
  }, async ({ packet, index, path, res, reject }) => {
    if (refused) return reject();
    const { body, hash, paired } = prepare(agent, arm, item, packet, index);
    if (hash !== plan.toolHashes[agent]) throw new Error('Client tools or reasoning settings changed.');
    if (!index) firstInput(paired, arm === 'baseline' ? null : inputDigest(agent, body));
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
    reports.observe(body, calls.length + 1);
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
    markTurn(calls.length);
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(output);
  }));
  if (problem) return { id: item.id, status: 'unmetered', calls, problem };
  const tools = reports.mark(actions);
  if (!calls.length) throw new Error('Missing inference charge.');
  const outcome = parse(agent, result, calls);
  const answer = item.file ? (tools.some(t => t.tool === 'write_file' && t.ok) ? final : '') : outcome.answer;
  return { id: item.id, answer, status: refused ? 'exit' : outcome.status, tools, calls };
}
