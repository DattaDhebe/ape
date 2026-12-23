import { request } from 'node:http';
import { once } from 'node:events';
import { codexEvents, reconcile } from '../workspace/transport.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { classifyFailure } from '../checked/diagnose.mjs';
import { inputDigest } from '../steady/stability.mjs';

import { prepare } from './prepare.mjs';
import { receipts } from '../listing/receipt.mjs';

// Use one deadline across headers and body. A shorter implicit idle
// timeout during a long generation would leave the block incomplete.
export async function postLocal(endpoint, path, body, signal, consume) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint) ||
      !['/v1/responses', '/v1/messages'].includes(path)) throw new Error('Expected a local provider.');
  const req = request(endpoint + path, {
    method: 'POST', agent: false, signal, headers: { 'content-type': 'application/json' },
  });
  // After headers, cancellation can emit an error on both the request
  // and the response. The response iterator propagates body failures.
  req.on('error', () => {});
  const ready = once(req, 'response');
  req.end(JSON.stringify(body));
  const [response] = await ready;
  if (response.statusCode !== 200) {
    response.destroy();
    throw new Error('Local model returned HTTP ' + response.statusCode + '. Charge unknown.');
  }
  for await (const part of response) consume(part);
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
    if (!index) firstInput(paired, arm === 'baseline' ? null : inputDigest(agent, body));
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
    // Only count evidence in a packet after a metered model response.
    reports.observe(body, calls.length + 1);
    calls.push(usage);
    await onCharge(usage);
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
  return { id: item.id, answer, status: refused ? 'exit' : outcome.status, tools, calls };
}
