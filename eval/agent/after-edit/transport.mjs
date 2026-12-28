import { prepare } from './context.mjs';
import { receipts } from '../listing/receipt.mjs';
import { postLocal } from '../grounded/transport.mjs';
import { codexEvents } from '../workspace/transport.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { classifyFailure } from '../checked/diagnose.mjs';
import { inputDigest } from '../steady/stability.mjs';

import { parse } from '../finish/transport.mjs';
import { whileBuffered } from '../metering/wait.mjs';

export async function execute({ open, endpoint, agent, arm, item, plan, onCharge, firstInput }) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint)) throw new Error('Only local inference is supported.');
  const calls = [], observed = [];
  const reports = receipts(agent);
  let refused = false, problem;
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
    const { body, hash, shown } = prepare(agent, arm, item, packet, index);
    if (hash !== plan.toolHashes[agent]) throw new Error('Client tools or reasoning settings changed.');
    if (!index) {
      firstInput(inputDigest(agent, body));
    }
    const counter = meter(agent, { ollama: true });
    const parts = [];
    const signal = AbortSignal.timeout(600000);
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
    reports.observe(body, calls.length);
    observed.push(shown);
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
    markTurn(++completed);
    if (!res.headersSent) res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(output);
  }));
  if (problem) return { id: item.id, status: 'unmetered', calls, problem };
  const tools = reports.mark(actions);
  // The count in each provider input includes all previous copies. Count a
  // note only at its first observation, never again for replayed context.
  const writes = tools.filter(t => t.tool === 'write_file' && t.ok);
  for (const action of writes) action.noteAt = null;
  let seen = 0;
  for (const [i, n] of observed.entries()) {
    const preceding = writes.filter(w => w.at === i);
    const added = n - seen;
    if (added < 0 || added > preceding.length || (arm === 'baseline' && n)) throw Error('Invalid reminder count.');
    // A group of simultaneous saves with incomplete receipts is ambiguous.
    if (added && added !== preceding.length) throw Error('Ambiguous reminder receipt.');
    if (added) for (const action of preceding) action.noteAt = i + 1;
    seen = n;
  }
  if (!calls.length) throw new Error('Missing inference charge.');
  const outcome = parse(agent, result, calls);
  const answer = item.file ? (tools.some(t => t.tool === 'write_file' && t.ok) ? final : '') : outcome.answer;
  return { id: item.id, answer, status: refused ? 'exit' : outcome.status, tools, calls };
}
