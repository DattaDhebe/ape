import { sourceLines } from '../docs/fields/source-lines.mjs';

export { sourceLines };

// A format observation only. The request may explicitly want Markdown.
// Never print its words, infer allowed options, edit a reply or rate it.
const word = /^\p{L}[\p{L}\p{M}\p{N}_-]{0,63}$/u;
const wrappers = [
  /^\x60([^\x60\r\n]+)\x60$/,
  /^\*\*([^*\r\n]+)\*\*$/,
  /^\x60{3}(?:text)?\r?\n([^\r\n]+)\r?\n\x60{3}$/,
];

export function wrappedValue(request, reply) {
  if (typeof request !== 'string' || typeof reply !== 'string' ||
      request.length > 65536 || reply.length > 65536 ||
      /\p{Default_Ignorable_Code_Point}/u.test(reply)) return false;
  let start = 0, end = reply.length;
  while (start < end && /[ \t\r\n]/.test(reply[start])) start++;
  while (end > start && /[ \t\r\n]/.test(reply[end - 1])) end--;
  const text = reply.slice(start, end);
  for (const wrapper of wrappers) {
    const value = wrapper.exec(text)?.[1];
    if (!value || !word.test(value)) continue;
    for (const token of request.matchAll(/[\p{L}\p{M}\p{N}_\p{Default_Ignorable_Code_Point}-]+/gu)) {
      if (token[0] === value) return true;
    }
  }
  return false;
}

export function codeBlockReminder() {
  let shown = false;
  return (request, reply) => {
    if (shown) return '';
    const lines = sourceLines(request, reply);
    if (!lines) return '';
    shown = true;
    const where = lines.first === lines.last ? 'line ' + lines.first : 'lines ' + lines.first + '–' + lines.last;
    return 'Code block · If you need plain code, review and copy ' + where +
      ' of this reply without the Markdown fences. Test the result before retrying.';
  };
}

// Keep just one bit of session state, even across rejected replies.
export function markdownReminder() {
  let shown = false;
  return (request, reply) => {
    if (shown || !wrappedValue(request, reply)) return '';
    shown = true;
    return 'Markdown · The reply wraps one value from your request. If plain text is required, verify the value. You can remove the formatting without another call.';
  };
}
