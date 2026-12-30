import { prepare } from '../grounded/prepare.mjs';
import { receipts } from '../observed-failure/receipt.mjs';
import { context } from './context.mjs';
import { postLocal } from '../grounded/transport.mjs';
import { codexEvents } from '../workspace/transport.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { classifyFailure } from '../checked/diagnose.mjs';
import { inputDigest } from '../steady/stability.mjs';

import { parse } from '../finish/transport.mjs';
import { whileBuffered } from '../metering/wait.mjs';

export async function execute({ open, endpoint, agent, item, plan, onCharge, firstInput, pair }) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint)) throw new Error('Only local inference is supported.');
  const calls = [];
  const reports = receipts(agent);
  const enrich = context(agent,pair);
  const shown = [];
  let refused = false, problem;
  const requests = new Set();
  let completed = 0;
  const { tools: actions, final, result } = await open({ item, agent }, (run, markTurn) => bridge({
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
    const { body, hash, paired } = prepare(agent, 'baseline', item, packet, index);
    if (hash !== plan.toolHashes[agent]) throw new Error('Client tools or reasoning settings changed.');
    if (!index) {
      firstInput(paired);
    }
    const presented = enrich(body);
    const counter = meter(agent, { ollama: true });
    const parts = [];
    const signal = AbortSignal.timeout(600000);
    try {
      const pending = await whileBuffered(res, () => postLocal(endpoint, path, presented.body, signal, part => {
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
    const proofs = reports.observe(body, calls.length);
    if (presented.attached) shown.push(calls.length);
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
    reports.release(calls.length, output);
    markTurn(++completed, proofs);
    if (!res.headersSent) res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(output);
  }));
  if (problem) return { id: item.id, status: 'unmetered', calls, problem };
  const tools = reports.mark(actions);
  if (shown.length) {
    const at = shown[0]-1;
    const issued = tools.filter(t => t.at === at);
    if (issued.length !== 1 || issued[0].tool !== 'read_file' || !issued[0].ok ||
        tools.some(t => ['write_file','check'].includes(t.tool) && t.at <= at)) {
      throw new Error('Examples did not correspond to a unique early read.');
    }
    Object.assign(issued[0],{pairAt:shown[0],until:shown.at(-1),added:pair.bytes});
  }
  if (!calls.length) throw new Error('Missing inference charge.');
  const outcome = parse(agent, result, calls);
  const answer = item.file ? (tools.some(t => t.tool === 'write_file' && t.ok) ? final : '') : outcome.answer;
  return { id: item.id, answer, status: refused ? 'exit' : outcome.status, tools, calls };
}
