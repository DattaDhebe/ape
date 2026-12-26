// For an approved, isolated JavaScript repair. The trusted host supplies
// an immutable source snapshot and tests copies without writing to disk.
// This deliberately small scanner declines syntax it cannot disambiguate.
const swap = new Map([['<', '<='], ['<=', '<'], ['>', '>='], ['>=', '>']]);
export function comparisons(source) {
  if (typeof source !== 'string' || source.length > 4096 || !/^\s*function\s+[A-Za-z_$][\w$]*\s*\(/.test(source) ||
      /[^\x20-\x7e\r\n\t]|\r(?!\n)|\b(?:while|for|do|eval|Function|import|require)\b/.test(source)) return [];
  const edits = [];
  // Consume quotes and comments as a whole. Refuse templates, division
  // and regexps. Skip arrows, reject shifts and HTML comment forms.
  const token = /\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|'(?:[^'\\\r\n]|\\[^\r\n])*'|"(?:[^"\\\r\n]|\\[^\r\n])*"|=>|[<>]=?|[\x60'"\/\\]/g;
  for (const { 0: op, index } of source.matchAll(token)) {
    if (!swap.has(op)) {
      if (op.length === 1) return [];
      continue;
    }
    const end = index + op.length;
    if (/[<>=!+\-]/.test(source[index - 1]) || /[<>=!]/.test(source[end]) ||
        !/[\w$\])][ \t]*$/.test(source.slice(0, index)) || !/^[ \t]*[-+(\w$]/.test(source.slice(end)) ||
        edits.length === 4) return [];
    const before = source.slice(0, index);
    const to = swap.get(op);
    edits.push({ line: before.split('\n').length, column: index - before.lastIndexOf('\n'),
      from: op, to, candidate: before + to + source.slice(end) });
  }
  return edits;
}

// Each probe must return an ordered boolean for every approved case.
// No user request, logs, answers, function text or test values in a hint.
// Never promote a single candidate when another check was unavailable.
export async function compareEdges({ approved, source, check, signal } = {}) {
  let probes = 0;
  const none = () => ({ probes, hint: null, candidate: null });
  if (approved !== true || typeof check !== 'function') return none();
  const edits = comparisons(source);
  if (!edits.length) return none();
  async function test(text, size) {
    if (signal?.aborted) throw Error();
    probes++;
    const marks = await check(text, signal);
    if (signal?.aborted || !Array.isArray(marks) || marks.length < 2 || marks.length > 100 ||
        (size !== undefined && marks.length !== size) || [...marks].some(m => typeof m !== 'boolean')) throw Error();
    return marks;
  }
  try {
    const initial = await test(source);
    if (!initial.includes(true) || !initial.includes(false)) return none();
    let winner;
    for (const edit of edits) {
      if (!(await test(edit.candidate, initial.length)).every(Boolean)) continue;
      if (winner) return none();
      winner = edit;
    }
    if (!winner || signal?.aborted) return none();
    const { candidate, line, column, from, to } = winner;
    return { probes, candidate, hint: 'Local trial on a copy: line ' + line + ', column ' + column +
      ', changing ' + from + ' to ' + to + ' passed ' + initial.length +
      ' project cases. Check the request and other cases before editing.' };
  } catch { return none(); }
}
