import { postLocal } from '../grounded/transport.mjs';
import { codexEvents, reconcile } from '../workspace/transport.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { classifyFailure } from '../checked/diagnose.mjs';
import { initial } from '../status/policy.mjs';

import { pinDay } from '../recovery/transport.mjs';
import { sha256 } from '../../run.mjs';
import { adaptCodex } from '../../../profiles/ollama.mjs';
import { conciseRole } from '../../../profiles/concise.mjs';
import { launch, rule } from './client.mjs';

export function prepare(agent, arm, item, packet, plan) {
  const codex = agent === 'codex';
  const messages = codex ? packet.input : packet.messages;
  const count = (obj, text) => JSON.stringify(obj).split(JSON.stringify(text).slice(1, -1)).length - 1;
  if (packet.previous_response_id || messages.some(m => m.role === 'assistant') ||
      count(packet, item.request) !== 1 || count(messages, rule) !== 1 ||
      messages.findLast(m => m.role === 'user')?.content.at(-1)?.text !== item.request) throw Error('Unexpected opening.');
  const hash = sha256(JSON.stringify([packet.tools, packet.reasoning, packet.thinking,
    packet.output_config, packet.parallel_tool_calls]));
  const body = codex ? { ...adaptCodex(packet).packet, max_output_tokens: plan.output } : { ...packet, max_tokens: plan.output };
  const role = codex ? body.instructions : body.system;
  if (count(body, conciseRole) !== Number(arm === 'optimized') ||
      count(role, conciseRole) !== Number(arm === 'optimized') || count(body, rule) !== 1 ||
      count(body, item.request) !== 1 || count(role, item.request) || count(role, rule)) throw Error('Role or project guide mismatch.');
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
  let refused = false, problem;
  const result = await launch({ open, item, arm, agent }, run => bridge({
    agent, model: plan.runtime.model, limit: 1, run,
  }, async ({ packet, index, path, res, reject }) => {
    if (index || calls.length) throw Error('Unexpected second call.');
    const { body, hash } = prepare(agent, arm, item, packet, plan);
    if (plan.toolHashes[agent] && hash !== plan.toolHashes[agent]) throw Error('Client settings changed.');
    firstInput(initial(agent, body, item));
    if (practice) {
      practice({ agent, res, index, hash });
      calls.push({ input: 16, cacheRead: 0, cacheWrite: 0, output: 8, extraCost: 0 });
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
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(output);
  }));
  if (problem) return { id: item.id, status: 'unmetered', calls, answer: '', problem };
  if (calls.length !== 1) throw Error('Missing inference charge.');
  const outcome = parse(agent, result, calls);
  return { id: item.id, calls, ...outcome, ...(refused ? { status: 'exit', answer: '' } : {}) };
}
