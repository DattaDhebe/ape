import { postLocal } from '../grounded/transport.mjs';
import { codexEvents, reconcile } from '../workspace/transport.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { classifyFailure } from '../checked/diagnose.mjs';
import { inputDigest } from '../steady/stability.mjs';

import { pinDay } from '../recovery/transport.mjs';
import { sha256 } from '../../run.mjs';
import { adaptCodex } from '../../../profiles/ollama.mjs';
import { selectRange } from '../../../profiles/word-budget.mjs';
import { correction } from '../../../profiles/word-range.mjs';
import { isDeepStrictEqual as same } from 'node:util';
import { launch } from './client.mjs';

function prepare(agent, item, packet, index, plan, bounds) {
  const codex = agent === 'codex';
  const messages = codex ? packet.input : packet.messages;
  const cut = messages.findIndex(m => m.role === 'assistant');
  const opening = cut < 0 ? messages : messages.slice(0, cut);
  const literal = t => JSON.stringify(t).slice(1, -1);
  if (packet.previous_response_id || !!index !== (cut >= 0) ||
      JSON.stringify(opening).split(literal(item.request)).length !== 2) throw Error('Unexpected opening.');
  if (index) {
    const content = messages[cut].content;
    const answer = typeof content === 'string' ? content : content.map(c => c.text).join('');
    const reason = correction(bounds, answer)?.reason;
    if (!reason || !JSON.stringify(messages.slice(cut + 1)).includes(literal(reason))) throw Error('Unexpected retry.');
  }
  const hash = sha256(JSON.stringify([packet.tools, packet.reasoning, packet.thinking,
    packet.output_config, packet.parallel_tool_calls]));
  let body;
  if (codex) {
    const adapted = adaptCodex({ ...packet, input: opening }).packet;
    body = { ...adapted, input: [...adapted.input, ...messages.slice(opening.length)], max_output_tokens: plan.output };
  } else body = { ...packet, max_tokens: plan.output };
  if (body.temperature !== undefined && body.temperature !== 0) throw Error('Unexpected temperature.');
  body.tools = [];
  body.temperature = 0;
  pinDay(agent, body, item.request);
  return { body, hash };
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

export async function execute({ open, endpoint, agent, arm, item, plan, onCharge, firstInput, practice }) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint)) throw new Error('Only local inference is supported.');
  const calls = [];
  const bounds = arm === 'optimized' ? selectRange(item.request) : null;
  let refused = false, problem;
  const requests = new Set();
  let completed = 0;
  const { result, submit, stops } = await launch({ open, item, arm, agent }, run => bridge({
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
    const { body, hash } = prepare(agent, item, packet, index, plan, bounds);
    if (plan.toolHashes[agent] && hash !== plan.toolHashes[agent]) throw Error('Client settings changed.');
    if (!index) firstInput(inputDigest(agent, body));
    if (practice) {
      practice({ agent, res, index, hash });
      calls.push({ input: 16, cacheRead: 0, cacheWrite: 0, output: 8, extraCost: 0 });
      completed++;
      return;
    }
    if (!plan.toolHashes[agent]) throw Error('Missing client fingerprint.');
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
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(output);
  }));
  if (!same(submit.range, bounds)) throw Error('Range at submission differs.');
  const answers = calls.map((_, i) => stops[i]?.answer ?? '');
  const retry = !!correction(bounds, answers[0]);
  if (stops.some((s, i) => !same(s.key, submit.key) || s.retry !== (!i && retry)) ||
      (calls.length + Number(!!problem) > 1 && !retry)) throw Error('Unexpected Stop activation.');
  if (problem) return { id: item.id, status: 'unmetered', calls, answers, problem };
  if (!calls.length) throw Error('Missing inference charge.');
  const outcome = parse(agent, result, calls);
  if (outcome.status === 'complete' && (answers.at(-1) !== outcome.answer ||
      stops.length !== calls.length || calls.length !== (retry ? 2 : 1))) throw Error('Delivery mismatch.');
  return { id: item.id, answers, status: refused ? 'exit' : outcome.status, calls };
}
