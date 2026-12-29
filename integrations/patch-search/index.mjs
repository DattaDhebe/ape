// Optional host library. Parsing never executes the supplied program. Only
// the caller knows whether it can safely run copies in a separate sandbox.
import { parse } from './vendor/acorn.mjs';

function alternatives(...sets) {
  return new Map(sets.flatMap(group => group.map(name => [name, group.filter(s => s !== name)])));
}
const operations = alternatives(['<', '<=', '>', '>='], ['===', '!=='], ['==', '!='],
  ['+', '-'], ['*', '/', '%'], ['||', '&&', '??']);
const methods = alternatives(['padStart', 'padEnd'], ['startsWith', 'endsWith'], ['trimStart', 'trimEnd'],
  ['toLowerCase', 'toUpperCase'], ['indexOf', 'lastIndexOf'], ['some', 'every'], ['find', 'findLast']);
const math = alternatives(['ceil', 'floor', 'round', 'trunc'], ['min', 'max']);
const options = { ecmaVersion: 2022, sourceType: 'module', preserveParens: true };
const cap = 24;

export function singleEdits(source) {
  if (typeof source !== 'string' || !source.length || source.length > 4096 ||
      /[\p{Cf}\p{Cs}\u2028\u2029]|\r(?!\n)/u.test(source)) return [];
  try {
    const tokens = [];
    const { body } = parse(source, { ...options, onToken: tokens });
    const fn = body[0];
    if (body.length !== 1 || fn.type !== 'FunctionDeclaration' || fn.async || fn.generator) return [];
    const result = [];
    function offer(start, end, choices) {
      if (!choices) return;
      const from = source.slice(start, end);
      for (const to of choices) {
        const before = source.slice(0, start);
        const candidate = before + to + source.slice(end);
        // In particular, mixing ?? with unparenthesized && or || is invalid.
        try { parse(candidate, options); } catch { continue; }
        if (result.length === cap) throw Error('Search too broad.');
        result.push({ start, end, line: before.split('\n').length, column: start - before.lastIndexOf('\n'),
          from, to, candidate });
      }
    }

    function visit(n) {
      if (!n || typeof n.type !== 'string') return;
      // Changing loop conditions or iteration steps can introduce nontermination.
      if (['ForStatement','ForInStatement','ForOfStatement','WhileStatement','DoWhileStatement'].includes(n.type)) {
        return visit(n.body);
      }
      if (n.type === 'BinaryExpression' || n.type === 'LogicalExpression') {
        const op = tokens.find(t => t.start >= n.left.end && t.end <= n.right.start);
        if (op && source.slice(op.start, op.end) === n.operator) offer(op.start, op.end, operations.get(n.operator));
      }
      if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' &&
          !n.callee.computed && !n.callee.optional && !n.optional) {
        const { object, property } = n.callee;
        const { name, start, end } = property;
        if (property.type === 'Identifier' && source.slice(start, end) === name) {
          const table = object.type === 'Identifier' && object.name === 'Math' ? math : methods;
          offer(start, end, table.get(name));
          if (name === 'sort' && !n.arguments.length && source.slice(end, n.end) === '()') {
            offer(end, n.end, ['((a, b) => a - b)', '((a, b) => b - a)']);
          }
        }
      }
      for (const value of Object.values(n)) {
        if (Array.isArray(value)) value.forEach(visit);
        else if (value && typeof value === 'object') visit(value);
      }
    }
    visit(fn.body);
    return result;
  } catch { return []; }
}

function marks(result, sizes) {
  if (!Array.isArray(result) || result.length !== 2) throw Error('Both suites required.');
  return [0, 1].map(i => {
    const part = result[i];
    if (!Array.isArray(part) || part.length < 2 + i || part.length > 100 ||
        (sizes && sizes[i] !== part.length)) throw Error('Incomplete suite.');
    return Array.from(part, x => {
      if (typeof x !== 'boolean') throw Error('Incomplete result.');
      return x;
    });
  });
}

// Require explicit approval for this snapshot and two independently chosen
// suites. A host may abort or return an unknown result on any runner fault.
// Never expose test details or treat a failed runner as a failed assertion.
export async function findPatch({ source, approved, check, signal } = {}) {
  let probes = 0;
  const stop = reason => ({ reason, probes, edit: null });
  if (approved !== true || typeof check !== 'function' ||
      (signal !== undefined && (!(signal instanceof AbortSignal) || signal.aborted))) return stop('inactive');
  const edits = singleEdits(source);
  if (!edits.length) return stop('unsupported');
  async function test(copy, sizes) {
    signal?.throwIfAborted();
    probes++;
    const result = marks(await check(copy, signal), sizes);
    signal?.throwIfAborted();
    return result;
  }
  try {
    const start = await test(source);
    if (!start.every(suite => suite.includes(true) && suite.includes(false))) return stop('weak evidence');
    const sizes = start.map(s => s.length);
    let winner;
    for (const edit of edits) {
      if (!(await test(edit.candidate, sizes)).flat().every(Boolean)) continue;
      if (winner) return stop('ambiguous');
      winner = edit;
    }
    if (!winner) return stop('no match');
    // Recheck both sides. Never suggest a change when results drift.
    const again = await test(source, sizes);
    if (again.flat().some((pass, i) => start.flat()[i] !== pass) ||
        !(await test(winner.candidate, sizes)).flat().every(Boolean)) return stop('unstable');
    const { line, column, from, to } = winner;
    return { reason: 'review', probes, edit: winner, checks: sizes[0] + sizes[1],
      hint: 'On an isolated copy, changing ' + from + ' to ' + to + ' at line ' + line + ', column ' + column +
        ' passed ' + (sizes[0] + sizes[1]) + ' project cases. Check the request and verify the saved file.' };
  } catch { return stop('incomplete'); }
}
