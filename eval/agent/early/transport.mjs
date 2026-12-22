import { codexEvents, reconcile } from '../workspace/transport.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { classifyFailure } from '../checked/diagnose.mjs';
import { inputDigest } from '../steady/stability.mjs';

import { prepare as original } from '../compact/transport.mjs';
import { receipts } from '../suite/receipt.mjs';

// Only evidence received from the native hook may enter the provider request.
// Normalize a separate copy for matching and keep the trusted prefix stable.
export function prepare(agent, item, packet, index, proof) {
  const codex = agent === 'codex';
  const copy = structuredClone(packet);
  if (proof && codex) {
    const pos = copy.input.findIndex(t => t.role === 'user' && t.content?.at(-1)?.text === item.request);
    const message = copy.input[pos + 1];
    const part = message?.content?.[0];
    if (pos < 1 || message?.role !== 'developer' || message.type !== 'message' ||
        message.content?.length !== 1 || part?.type !== 'input_text' || part.text !== proof.text ||
        Object.keys(part).some(k => !['type', 'text'].includes(k)) ||
        Object.keys(message).some(k => !['role', 'type', 'content', 'id'].includes(k))) {
      throw new Error('Unexpected Codex test evidence.');
    }
    copy.input.splice(pos + 1, 1);
  } else if (proof) {
    const message = copy.messages[1];
    const content = message?.content;
    // This client moves its cache marker on later calls, switching the
    // environment from a singleton text block to the equivalent string.
    const part = index && typeof content === 'string' ? { type: 'text', text: content } :
      Array.isArray(content) && content.length === 1 ? content[0] : null;
    const marker = 'UserPromptSubmit hook additional context: ' + proof.text + '\n\n';
    if (message?.role !== 'system' || part?.type !== 'text' || !part.text.startsWith('# Environment\n') ||
        !part.text.includes('\n\n' + marker + "Today's date is ") || part.text.split(marker).length !== 2) {
      throw new Error('Unexpected Claude test evidence on turn ' + index + '.');
    }
    if (!index) part.text = part.text.replace(marker, '');
  }
  const result = original(agent, 'baseline', item, copy, index);
  const { body } = result;
  const paired = !index && inputDigest(agent, body);
  if (proof && codex) {
    // This Ollama template ignores developer messages. Send the verified
    // counts as separate data immediately before the unchanged user text.
    const pos = body.input.findIndex(t => t.role === 'user' && t.content?.at(-1)?.text === item.request);
    if (pos < 0) throw new Error('No request for project tests.');
    body.input.splice(pos, 0, { type: 'message', role: 'user', content: [{ type: 'input_text', text: proof.text }] });
  } else if (proof) {
    body.messages = packet.messages;
  }
  if (!index) {
    for (const input of [packet, body]) {
      const text = JSON.stringify(input);
      if (text.split('Project tests ran for this request on the initial files.').length !== (proof ? 2 : 1) ||
          proof && !text.includes(proof.text)) throw new Error('Missing or duplicate test evidence.');
    }
  }
  return { ...result, paired };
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
  let refused = false, problem, early = null;
  const { tools: actions, final, result } = await open({ item, arm, agent }, (run, proof) => bridge({
    agent, model: plan.runtime.model, limit: plan.limit, run,
  }, async ({ packet, index, path, res, reject }) => {
    if (refused) return reject();
    const { body, hash, paired } = prepare(agent, item, packet, index, proof);
    if (hash !== plan.toolHashes[agent]) throw new Error('Client tools or reasoning settings changed.');
    if (!index) firstInput(paired);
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
    if (!index && proof) early = { timing: proof.timing, passed: proof.counts.passed,
      failed: proof.counts.failed, bytes: Buffer.byteLength(proof.text) };
    reports.observe(body);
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
  if (problem) return { id: item.id, status: 'unmetered', calls, problem, early };
  const tools = reports.mark(actions);
  if (!calls.length) throw new Error('Missing inference charge.');
  const outcome = parse(agent, result, calls);
  const answer = item.file ? (tools.some(t => t.tool === 'write_file' && t.ok) ? final : '') : outcome.answer;
  return { id: item.id, answer, status: refused ? 'exit' : outcome.status, tools, calls, early };
}
