import { prepare } from '../row-hook/transport.mjs';
import { gradeCode } from '../code-grade.mjs';
import { postLocal } from '../grounded/transport.mjs';
import { codexEvents } from '../workspace/transport.mjs';
import { bridge } from '../first-save/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { inputDigest } from '../steady/stability.mjs';
import { parse } from '../finish/transport.mjs';
import { whileBuffered } from '../metering/wait.mjs';
import { classifyFailure } from '../checked/diagnose.mjs';

export function allowance(turn, cap) {
  if (![512, 2048].includes(cap) || !Number.isInteger(turn) || turn < 1 || turn > 6) {
    throw Error('Unexpected diagnostic turn.');
  }
  return turn === 3 ? cap : 512;
}

// No provider text, tool arguments, response fragments or partial counters
// leave this boundary on failure. Never issue a second upstream request.
export async function forward({ agent, res, send }) {
  const counter = meter(agent, { ollama: true }), parts = [];
  let pending;
  try {
    pending = await whileBuffered(res, () => send(part => {
      counter.push(part);
      parts.push(part);
    }));
  } catch (e) {
    const failure = e?.name === 'AbortError' ? 'timeout' :
      /^Local model returned HTTP [0-9]+\./.test(e?.message) ? 'http' : 'transport';
    return { failure };
  }
  const bytes = Buffer.concat(parts);
  let charge;
  try { charge = counter.finish(); }
  catch { return { failure: classifyFailure(bytes) }; }
  return { charge, bytes, connected: pending.connected };
}

export async function measure({ agent, item, plan, endpoint, open, cap, log }) {
  const calls = [], seen = new Set();
  let blocked, missing = null, first;
  const arm = 'baseline';
  const { tools, result, final } = await open({ item, agent, arm }, run => bridge({
    agent, run, model: plan.runtime.model, limit: plan.limit,
  }, async ({ packet, index, path, res, reject }) => {
    if (blocked) return reject();
    const identity = inputDigest(agent, packet);
    if (index !== calls.length || seen.has(identity)) {
      blocked = 'invalid';
      return reject();
    }
    seen.add(identity);
    const turn = prepare(agent, arm, item, packet, index, plan);
    if (turn.hash !== plan.toolHashes[agent] || turn.active) throw Error('Changed tool or task context.');
    if (!index) first = turn.paired;
    const budget = allowance(index + 1, cap);
    turn.body[agent === 'codex' ? 'max_output_tokens' : 'max_tokens'] = budget;
    await log({ dispatch: index + 1, budget });
    const out = await forward({ agent, res, send: consume =>
      postLocal(endpoint, path, turn.body, AbortSignal.timeout(600000), consume) });
    if (out.failure) {
      blocked = 'unmetered';
      missing = out.failure;
      await log({ missing });
    } else {
      const { charge } = out;
      calls.push(charge);
      await log({ charge });
      if (charge.output >= budget ||
          charge.input + charge.cacheRead + charge.cacheWrite + charge.output >= plan.context) blocked = 'limit';
      if (!out.connected) blocked ??= 'exit';
    }
    if (blocked) return reject(true);
    try { res.end(agent === 'codex' ? codexEvents(out.bytes.toString('utf8')) : out.bytes); }
    catch { blocked = 'invalid'; return reject(true); }
  }));
  let status = blocked;
  if (!status) {
    const outcome = parse(agent, result, calls);
    status = outcome.status === 'complete' && !outcome.answer.trim() ? 'exit' : outcome.status;
  }
  const last = tools.findLastIndex(t => t.tool === 'write_file' && t.ok);
  const working = last !== -1 && final !== item.files[item.file] &&
    await gradeCode(final, [...item.publicTests, ...item.tests]);
  const verified = last !== -1 && tools.slice(last + 1).some(t => t.tool === 'check' && t.ok);
  return { first, status, missing, calls, working, verified,
    passed: status === 'complete' && working && verified,
    tools: tools.map(({ tool, ok }) => ({ tool, ok })) };
}
