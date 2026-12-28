import { literalCheck } from './accept-literal.mjs';
import { constrain } from './constrained.mjs';

// Experimental. Only for an application with a known short answer format.
// A length bound is not a tokenizer guarantee. Reject incomplete turns.
export function shortReply(contract) {
  if (!contract || typeof contract !== 'object' || Object.getPrototypeOf(contract) !== Object.prototype) return null;
  const keys = Reflect.ownKeys(contract);
  const { labels, prefix, digits, absent } = contract;
  if (keys.length === 1 && keys.includes('labels') && Array.isArray(labels) &&
      labels.length >= 2 && labels.length <= 32 &&
      Array.from(labels).every(s => typeof s === 'string' && /^[a-zA-Z][a-zA-Z0-9_-]{0,7}$/.test(s))) {
    return literalCheck('--label', labels.join('/'));
  }
  if (keys.length === 3 && ['prefix', 'digits', 'absent'].every(k => keys.includes(k)) &&
      typeof prefix === 'string' && /^[A-Z][A-Z0-9]{0,2}-$/.test(prefix) &&
      Number.isInteger(digits) && digits >= 1 && digits <= 4 &&
      typeof absent === 'string' && /^[A-Z][A-Z0-9_]{0,7}$/.test(absent)) {
    return literalCheck('--id', [prefix, digits, absent].join('/'));
  }
  return null;
}

export function withBudget(body, contract) {
  if (!body || body.model !== 'qwen3:4b-instruct' || body.temperature !== 0 ||
      body.stream !== false || body.max_output_tokens !== 128 || !shortReply(contract) ||
      !constrain(body, contract, 'literal')) return body;
  return { ...body, max_output_tokens: 16 };
}
