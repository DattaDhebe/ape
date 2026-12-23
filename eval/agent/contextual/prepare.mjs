import { isDeepStrictEqual as same } from 'node:util';
import { prepare as native } from '../grounded/prepare.mjs';
import { initial } from '../volume/transport.mjs';
import { inputDigest } from '../steady/stability.mjs';
import { compose } from './audit.mjs';

export function setup(arm, item) {
  if (!['baseline', 'counts', 'optimized'].includes(arm)) throw new Error('Unknown setup.');
  const installed = arm !== 'baseline';
  const proposed = arm === 'optimized' ? compose(item) : { request: item.request, source: null };
  const { request, source, via, added } = proposed;
  if (source) {
    // The independent expectation is used only to refuse an invalid delivery.
    if (source !== item.source || !request.endsWith('\n\n' + item.request) ||
        Buffer.byteLength(request) !== Buffer.byteLength(item.request) + added ||
        !same(JSON.parse(request.split('\n')[1]), { path: source, text: item.files[source] })) {
      throw new Error('Unexpected reference.');
    }
  } else if (request !== item.request) throw new Error('Request changed on abstention.');
  return { arm: installed ? 'counts' : 'baseline', item: { ...item, request },
    delivery: source ? { via, added } : null };
}

// Claude Code 2.1.351 also varies a three-character attribution field
// with the native text. Keep the original in every metered request.
// Ignore only that exact field and only in the comparison copies.
function comparison(agent, body) {
  const copy = structuredClone(body);
  const header = copy.system?.[0];
  if (agent === 'claude' && header?.text?.startsWith('x-anthropic-billing-header:')) {
    const format = /^(x-anthropic-billing-header: cc_version=2\.1\.351\.)[a-f0-9]{3}(; cc_entrypoint=sdk-cli;)$/;
    if (!format.test(header.text)) throw new Error('Unexpected attribution format.');
    header.text = header.text.replace(format, '$1[attribution]$2');
  }
  return copy;
}

export function prepare(agent, selected, original, packet, index) {
  const { body, hash } = native(agent, selected.arm, selected.item, packet, index);
  const copy = comparison(agent, body);
  const actual = !index && inputDigest(agent, copy);
  const messages = agent === 'codex' ? copy.input : copy.messages;
  let count = 0;
  for (const m of messages) {
    if (m.role === 'assistant') break;
    if (m.role !== 'user') continue;
    for (const p of m.content) {
      if (p.text !== selected.item.request) continue;
      p.text = original.request;
      count++;
    }
  }
  if (count !== 1) throw new Error('Missing or duplicated reference input.');
  const mode = selected.arm === 'counts' ? 'optimized' : 'baseline';
  return { body, hash, opening: index ? null : {
    paired: initial(agent, mode, copy), withRule: inputDigest(agent, copy),
    actual, included: !!selected.delivery,
  } };
}

export function match(openings) {
  const { baseline: a, counts: b, optimized: c } = openings;
  if (!a?.paired || !b || !c || a.paired !== b.paired || b.paired !== c.paired ||
      !a.actual || !b.actual || !c.actual || a.included || b.included ||
      a.withRule !== a.actual || b.withRule !== b.actual || a.actual === b.actual ||
      b.withRule !== c.withRule || (c.actual !== b.actual) !== c.included) {
    throw new Error('Unmatched opening inputs.');
  }
}
