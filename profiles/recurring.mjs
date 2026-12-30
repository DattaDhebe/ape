import { isDeepStrictEqual as same } from 'node:util';
import { sha256 } from '../eval/run.mjs';
import { rolePart, commonRole } from '../eval/agent/common/role.mjs';
import { policy } from '../eval/agent/route/client.mjs';
import { adaptCodex } from './ollama.mjs';

// Read-only, local study only. The trusted application supplies the instruction
// and data separately. Never infer this boundary or an approval from a prompt.
export function recordRequest(instruction, data) {
  if (typeof instruction !== 'string' || typeof data !== 'string') throw new TypeError('Expected two strings.');
  return instruction + '\n\nData (JSON string): ' + JSON.stringify(data);
}

const clean = text => typeof text === 'string' && text.isWellFormed() && text === text.trim() &&
  text.length > 0 && text.length <= 4096 && !/[\x00-\x1f\x7f-\x9f\u2028\u2029]/.test(text);
const eligible = new Set(['classification', 'extraction']);

// A temporary capability belongs to one approved client and project. Store
// only fingerprints of owner-reviewed wording. No answers or input records.
export function recurringRole({ agent, version, cwd, guide, tools, runtime, approvals }) {
  const decline = event => event.original;
  const disabled = { select: decline, clear() {} };
  if (!cwd || !version || !guide || !['codex', 'claude'].includes(agent) ||
      runtime?.model !== 'qwen3:4b-instruct' || !Array.isArray(approvals) ||
      !approvals.length || approvals.length > 64) return disabled;
  const allowed = new Set();
  for (const entry of approvals) {
    if (!eligible.has(entry?.workload) || !clean(entry.instruction)) return disabled;
    allowed.add(sha256(entry.instruction));
  }
  if (allowed.size !== approvals.length) return disabled;
  const study = structuredClone({ guide, tools: { [agent]: tools }, models: { compact: runtime } });
  return {
    clear() { allowed.clear(); },
    select(event, turn) {
      const { original } = event;
      try {
        const { instruction, data } = turn;
        if (turn.cwd !== cwd || turn.version !== version || !clean(instruction) || !clean(data) ||
            !allowed.has(sha256(instruction)) || event.request !== recordRequest(instruction, data) ||
            event.agent !== agent || !same(event.runtime, study.models.compact) ||
            original.previous_response_id || original.stream !== true) return original;
        if (agent === 'codex' && adaptCodex(original).parts !== study.tools.codex.developerParts) return original;
        const packet = policy(study, { agent, arm: 'compact' }, event);
        if (rolePart(agent, packet)?.text !== commonRole) return original;
        return packet;
      } catch {
        return original;
      }
    },
  };
}
