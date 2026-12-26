import { countWords } from './word-range.mjs';

// A count is useful at rating time even when a limit applies to just
// one paragraph. Never infer bounds, request a retry or judge the reply.
export function wordNotice(request, reply) {
  if (typeof request !== 'string' || typeof reply !== 'string' || !/\bwords?\b/i.test(request)) return '';
  if (reply.length > 65536) return '';
  const n = countWords(reply);
  return 'Full reply · ' + n + (n === 1 ? ' word.' : ' words.');
}

export function withWordCount(handle) {
  return async turn => {
    const result = await handle(turn);
    const notice = wordNotice(turn.request, result.text);
    return notice ? { ...result, status: result.status + '\n' + notice } : result;
  };
}
