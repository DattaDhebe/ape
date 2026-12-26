import { postLocal } from '../grounded/transport.mjs';
import { codexEvents, reconcile } from '../workspace/transport.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { classifyFailure } from '../checked/diagnose.mjs';
import { initial } from '../status/policy.mjs';

import { prepare } from '../concise/transport.mjs';
import { launch } from '../concise/client.mjs';
import { conciseRole } from '../../../profiles/concise.mjs';
import length from '../../../docs/length/total.js';

// Only the trusted local assistant role may receive a numeric reminder.
// All project and task messages retain their native ordering and text.
export const fixedCue = 'When the user sets a word range for your whole reply, plan for the upper half of that range. ' +
  'Allow around 15 words per sentence unless the requested structure calls for a different pace. ' +
  'Develop the facts supplied, keep every constraint, and quietly count and adjust before sending.';

export function addCue(agent, body, request, fixed = false) {
  const cue = fixed ? fixedCue : length.cue(request);
  if (!cue) return false;
  const codex = agent === 'codex';
  const candidates = codex ? [body] : body.system;
  const field = codex ? 'instructions' : 'text';
  const hits = candidates.filter(c => c[field]?.includes(conciseRole));
  if (hits.length !== 1 || hits[0][field].split(conciseRole).length !== 2) throw Error('Unrecognized local role.');
  hits[0][field] = hits[0][field].replace(conciseRole, conciseRole + '\n\n' + cue);
  return true;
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
  if (!['baseline', 'short', 'target', 'fixed'].includes(arm)) throw Error('Unexpected condition.');
  const active = arm === 'baseline' ? 'baseline' : 'optimized';
  const result = await launch({ open, item, arm: active, agent }, run => bridge({
    agent, model: plan.runtime.model, limit: 1, run,
  }, async ({ packet, index, path, res, reject }) => {
    if (index || calls.length) throw Error('Unexpected second call.');
    const { body, hash } = prepare(agent, active, item, packet, plan);
    if (plan.toolHashes[agent] && hash !== plan.toolHashes[agent]) throw Error('Client settings changed.');
    const matched = initial(agent, body, item);
    const changed = (arm === 'target' || arm === 'fixed') && addCue(agent, body, item.request, arm === 'fixed');
    if (matched !== initial(agent, body, item)) throw Error('Changed request or configuration.');
    firstInput(matched, changed);
    if (practice) return reject();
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
  if (practice) {
    if (result.ok || calls.length) throw Error('Mock reached the provider.');
    return;
  }
  if (problem) return { id: item.id, status: 'unmetered', calls, answer: '', problem };
  if (calls.length !== 1) throw Error('Missing inference charge.');
  const outcome = parse(agent, result, calls);
  return { id: item.id, calls, ...outcome, ...(refused ? { status: 'exit', answer: '' } : {}) };
}
