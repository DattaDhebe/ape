import { isDeepStrictEqual } from 'node:util';
import { send } from '../eval/agent/route/native.mjs';
import { requestKey } from './remember.mjs';
import { matchesSetup } from './project-answer.mjs';
import policy from '../docs/echo/policy.js';

// Isolated experiment. No default authorization to spend a second call.
// There is no retry on errors, a missing meter, or a changed opening.
export function opening(turn, cwd, version, retry) {
  const { agent, original, request } = turn;
  const key = requestKey(turn, cwd, version);
  const verified = !!key && matchesSetup(turn, cwd, version);
  const base = { key, verified, packet: original, feedback: false };
  if (!retry) return base;
  if (!verified || key !== retry.key || !policy.copied(request, retry.answer)) {
    throw Error('Retry context changed. Keep the first answer.');
  }
  if (retry.mode === 'repeat') return base;
  if (retry.mode !== 'feedback') throw Error('Unexpected retry policy.');
  const packet = structuredClone(original);
  const type = agent === 'codex' ? 'input_text' : 'text';
  const parts = body => (agent === 'codex' ? body.input : body.messages)
    .findLast(m => m.role === 'user').content;
  parts(packet).push({ type, text: '\n\n' + policy.feedback });
  const copy = structuredClone(packet);
  parts(copy).pop();
  if (!isDeepStrictEqual(copy, original)) throw Error('Unverified change.');
  return { key, verified, packet, feedback: true };
}

export async function runSequence({ agent, request, cwd, endpoint, slot, version }, mode = 'stock', observe = {}) {
  if (!['stock', 'repeat', 'feedback'].includes(mode)) throw Error('Unknown mode.');
  const results = [];
  let key;
  async function attempt(retry) {
    const result = await send({ agent, request, cwd, endpoint, slot, model: 'qwen3:4b-instruct',
      inspect(turn) {
        const run = opening(turn, cwd, version, retry);
        observe.open?.(turn, run, !!retry);
        key = run.verified ? run.key : null;
        return run.packet;
      } });
    results.push(result);
    await observe.charge?.(result);
    return result;
  }
  const first = await attempt();
  if (mode !== 'stock' && key && policy.copied(request, first.answer)) {
    if (![first.input, first.cacheRead, first.cacheWrite, first.output].every(n => Number.isSafeInteger(n) && n >= 0) ||
        first.input + first.cacheRead <= 0 || first.output <= 0 || first.extraCost !== 0) {
      throw Error('Unmetered initial attempt.');
    }
    await attempt({ mode, key, answer: first.answer });
  }
  return { results, text: results.at(-1).answer };
}
