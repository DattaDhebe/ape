'use strict';

// A match is a text comparison only. No parsing, execution, model calls,
// rating, cache invalidation or automatic retries. Keep the message fixed.
function unchangedNotice(request, answer) {
  const safe = text => typeof text === 'string' && text.length <= 65536 &&
    text.isWellFormed() && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(text);
  if (!safe(request) || !safe(answer)) return '';
  const normalize = text => text.replaceAll('\r\n', '\n').replace(/\n$/, '');
  const declaration = /^(?:async[ \t]+)?function[ \t]+[a-zA-Z_$][\w$]*[ \t]*\([^()\n]*\)\s*\{/;
  function block(text, entire) {
    const lines = text.split('\n');
    const markers = [];
    for (const [i, line] of lines.entries()) {
      if (line.includes('\x60\x60\x60')) markers.push(i);
    }
    if (!markers.length) return null;
    const [start, end] = markers;
    if (markers.length !== 2 || end <= start + 1 || !/^\x60{3}[ \t]*$/.test(lines[end]) ||
        (entire && (start !== 0 || end !== lines.length - 1))) return false;
    const open = /^\x60{3}([a-z0-9_+#.-]{0,30})[ \t]*$/i.exec(lines[start]);
    if (!open) return false;
    return { body: lines.slice(start + 1, end).join('\n'), label: open[1].toLowerCase() };
  }
  const input = normalize(request), reply = normalize(answer);
  const source = block(input, false), result = block(reply, true);
  if (source === false || result === false) return '';
  const body = result ? result.body : reply;
  if (body.trim().length < 12) return '';
  if (source) {
    if (source.body !== body || (source.label && result?.label && source.label !== result.label)) return '';
    if (!source.label && !declaration.test(body)) return '';
  } else {
    // Also works on a single terminal line. Require a complete-looking
    // declaration at the end, never a fragment embedded in another word.
    const pos = input.length - body.length;
    if (pos <= 0 || !/\s/.test(input[pos - 1]) || !input.endsWith(body) ||
        !declaration.test(body) || !body.endsWith('}')) return '';
  }
  return 'Unchanged text · the reply matches the supplied snippet. If you expected a fix, test the failing case before accepting.';
}

if (typeof module === 'object') module.exports = { unchangedNotice };
else window.apeUnchanged = unchangedNotice;
