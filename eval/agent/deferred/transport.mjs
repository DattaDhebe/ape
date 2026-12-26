import { postLocal } from '../grounded/transport.mjs';
import { codexEvents, reconcile } from '../workspace/transport.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { classifyFailure } from '../checked/diagnose.mjs';
import { inputDigest } from '../steady/stability.mjs';
import { guidance } from '../workspace/client.mjs';
import { initial } from '../volume/transport.mjs';
import { prepare as native } from '../recovery/transport.mjs';
import { layouts } from './client.mjs';

import { sawSource } from '../map/lookup.mjs';
import { receipts } from '../readback/receipt.mjs';

// Always charge the original provider body. Only the pairing copy loses the
// verified guide, including the opt-in rule. No other context is abbreviated.
export function prepare(agent, arm, item, packet, index) {
  const result = native(agent, arm, item, packet, index);
  if (index) return result;
  const copy = structuredClone(result.body);
  const messages = agent === 'codex' ? copy.input : copy.messages;
  const guide = layouts[arm].text.trimEnd();
  let hits = 0;
  for (const m of messages) {
    for (const part of typeof m.content === 'string' ? [m] : m.content ?? []) {
      const k = part === m ? 'content' : 'text';
      if (typeof part[k] !== 'string' || !part[k].includes(guide)) continue;
      part[k] = part[k].replace(guide, guidance);
      hits++;
    }
  }
  const rest = JSON.stringify(copy);
  if (hits !== 1 || Object.values(layouts.optimized.files).some(text =>
      rest.includes(JSON.stringify(text.trim()).slice(1, -1)))) throw new Error('Guide delivery changed.');
  return { ...result, paired: initial(agent, 'baseline', copy) };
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
  let refused = false, consulted = false, problem;
  const requests = new Set();
  let completed = 0;
  const { tools: actions, final, result } = await open({ item, arm, agent }, (run, markTurn) => bridge({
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
    const { body, hash, paired } = prepare(agent, arm, item, packet, index);
    if (hash !== plan.toolHashes[agent]) throw new Error('Client tools or reasoning settings changed.');
    if (!index) firstInput(paired);
    const counter = meter(agent, { ollama: true });
    const parts = [];
    const signal = AbortSignal.timeout(600000);
    try {
      await postLocal(endpoint, path, body, signal, part => {
        counter.push(part);
        parts.push(part);
      });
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
    reports.observe(body, calls.length);
    if (arm === 'optimized' && item.source) consulted ||= sawSource(agent, body,
      { ...item, files: { ...item.files, ...layouts.optimized.files } });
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
    markTurn(calls.length);
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(output);
  }));
  if (problem) return { id: item.id, status: 'unmetered', calls, problem };
  const tools = reports.mark(actions);
  if (!calls.length) throw new Error('Missing inference charge.');
  const outcome = parse(agent, result, calls);
  const answer = item.file ? (tools.some(t => t.tool === 'write_file' && t.ok) ? final : '') : outcome.answer;
  return { id: item.id, answer, status: refused ? 'exit' : outcome.status, tools, calls, consulted };
}
