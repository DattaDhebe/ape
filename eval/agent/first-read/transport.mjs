import { select, requestRead } from './dispatch.mjs';
import { setup } from './probe.mjs';
import { prepare } from '../grounded/prepare.mjs';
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
  const calls = [];
  const reports = receipts(agent);
  let refused = false, problem;
  const requests = new Set();
  let completed = 0;
  const selected = arm === 'optimized' && select(item.request, item.files);
  const offset = Number(!!selected);
  // The host request consumes one native tool turn and no model turn.
  // Reserve the same eight paid turns for each policy.
  const { tools: actions, final, result } = await open({ item, arm: setup(arm), agent }, (run, markTurn) => bridge({
    agent, model: plan.runtime.model, limit: plan.limit + offset, run,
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
    const { body, hash, paired } = prepare(agent, setup(arm), item, packet, index);
    if (hash !== plan.toolHashes[agent]) throw new Error('Client tools or reasoning settings changed.');
    if (!index) {
      firstInput(paired, arm === 'baseline' ? null : inputDigest(agent, body));
      if (selected) {
        markTurn(++completed);
        return requestRead(res, agent, selected);
      }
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
  // at=0 means a tool before the first inference. receivedAt counts real
  // metered calls, so a file must actually reach the provider for credit.
  if (offset && !(actions[0]?.at === 1 && actions[0].ok && actions[0].tool === 'read_file' &&
      actions[0].bytes === Buffer.byteLength(item.files[selected.path]) &&
      actions.slice(1).every(a => a.at > 1))) throw Error('Missing approved read.');
  const tools = reports.mark(actions.map(a => ({ ...a, at: a.at - offset })));
  if (!calls.length) throw new Error('Missing inference charge.');
  const outcome = parse(agent, result, calls);
  const answer = item.file ? (tools.some(t => t.tool === 'write_file' && t.ok) ? final : '') : outcome.answer;
  return { id: item.id, answer, status: refused ? 'exit' : outcome.status, tools, calls };
}
