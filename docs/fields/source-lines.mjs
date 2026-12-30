// Point to physical source lines on stdout without guessing whether the
// user wanted Markdown. This checks delimiters and a shared declaration
// name. Never execute, rewrite, log or approve returned code.
export function sourceLines(request, reply) {
  if (typeof request !== 'string' || typeof reply !== 'string' || request.length > 65536 || reply.length > 65536 ||
      /[\p{Default_Ignorable_Code_Point}\p{Zl}\p{Zp}\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]|\r(?!\n)/u.test(reply)) return null;
  const lines = reply.split(/\r?\n/);
  const start = lines.findIndex(s => s.trim());
  const end = lines.findLastIndex(s => s.trim());
  if (start < 0 || end < start + 2 || !/^ {0,3}\x60{3}(?:js|javascript)?[ \t]*$/i.test(lines[start]) ||
      !/^ {0,3}\x60{3}[ \t]*$/.test(lines[end])) return null;
  const body = lines.slice(start + 1, end).join('\n').trim();
  const name = /^function[ \t]+([A-Za-z_$][\w$]{0,100})\s*\([\s\w$,]{0,320}\)\s*\{/.exec(body)?.[1];
  if (!name || !/}\s*;?$/.test(body) || body.includes('\x60\x60\x60')) return null;
  // Decline obvious extra statements, multiple declarations and uncertain
  // braces. This is a text boundary check, not JavaScript validation.
  const declaration = body.replace(/;$/, '').trimEnd();
  if (/\bfunction\b/.test(declaration.slice(8))) return null;
  let depth = 0;
  const braces = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\/|[{}\x60'"\/]/g;
  for (const m of declaration.matchAll(braces)) {
    const token = m[0];
    if (token.length > 1) continue;
    if (token === '{') depth++;
    else if (token === '}') {
      if (--depth === 0 && m.index < declaration.length - 1) return null;
    } else {
      if (token !== '/') return null;
      const left = declaration.slice(Math.max(0, m.index - 64), m.index).trimEnd();
      if (!/[\w$)\]]$/.test(left) || /\b(?:return|throw|case|yield)$/.test(left)) return null;
    }
  }
  if (depth !== 0) return null;
  const supplied = [...request.matchAll(/\bfunction[ \t]+([A-Za-z_$][\w$]{0,100})\s*\([^()\r\n]{0,320}\)\s*\{/g)];
  if (supplied.length !== 1 || supplied[0][1] !== name) return null;
  return { first: start + 2, last: end };
}
