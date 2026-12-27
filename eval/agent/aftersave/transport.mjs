// See ../boundary/transport.mjs for the ordinary, fully metered path.
import { localMessage } from '../finish/delivery.mjs';
import { postLocal } from '../grounded/transport.mjs';
import { codexEvents } from '../workspace/transport.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { classifyFailure } from '../checked/diagnose.mjs';
import { inputDigest } from '../steady/stability.mjs';
import { prepare } from '../recovery/transport.mjs';

import { sawSource } from '../map/lookup.mjs';
import { receipts } from '../readback/receipt.mjs';

import { parse } from '../finish/transport.mjs';
import { whileBuffered } from '../metering/wait.mjs';

export async function execute({ open, endpoint, agent, arm, item, plan, onCharge, firstInput }) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint)) throw new Error('Only local inference is supported.');
  const calls = [];
  const reports = receipts(agent);
  let refused = false, consulted = false, problem;
  const requests = new Set();
  let completed = 0, local = null;
  const { tools: actions, final, result, host, proof } = await open({ item, arm, agent }, (run, markTurn, ready) => bridge({
    agent, model: plan.runtime.model, limit: plan.limit, run,
  }, async ({ packet, index, path, res, reject }) => {
    if (local) throw Error("Unexpected continuation after local receipt.");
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
    if (!index) firstInput(paired);
    const receipt = await ready(body, index);
    if (refused || res.destroyed || res.writableEnded) {
      refused = true;
      return reject();
    }
    if (receipt) {
      local = receipt;
      return localMessage(res, agent, receipt, plan.runtime.model);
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
    if (item.source) consulted ||= sawSource(agent, body, item);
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
    if (!res.headersSent) res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(output);
  }));
  if (problem) return { id: item.id, status: 'unmetered', calls, problem, host, finish: false };
  const tools = reports.mark(actions);
  if (!calls.length) throw new Error('Missing inference charge.');
  const outcome = parse(agent, result, calls);
  const answer = item.file ? (tools.some(t => t.tool === 'write_file' && t.ok) ? final : '') : outcome.answer;
  const finish = local !== null && !refused && outcome.status === 'complete';
  if (finish && (outcome.answer !== local || proof?.text !== local || result.count !== calls.length + 1)) {
    throw Error('Local delivery did not match the verified counts.');
  }
  return { id: item.id, answer, status: refused ? 'exit' : outcome.status, tools, calls, consulted,
    host, proof, reply: outcome.answer, delivered: outcome.answer, finish };
}
