import { readText } from '../../run.mjs';
import { guidance, rule } from '../workspace/client.mjs';
import { initial } from '../volume/transport.mjs';
import { prepare as native } from '../recovery/transport.mjs';

export const candidate = (await readText(new URL('../../../profiles/grounded.md', import.meta.url))).trim();
const guides = new Map([['baseline', ''], ['counts', rule], ['optimized', candidate]]);

// The current rule is absent from the original and the candidate. Use
// the existing transport to check that invariant, the request and tools.
// The provider always gets the complete body including the installed rule.
// Only the comparison copy of the opening has that paragraph removed.
export function prepare(agent, arm, item, packet, index) {
  if (!guides.has(arm)) throw new Error('Unexpected guide.');
  const expected = guides.get(arm);
  const mode = arm === 'counts' ? 'counts' : 'baseline';
  const result = native(agent, mode, item, packet, index);
  const copy = structuredClone(result.body);
  const messages = agent === 'codex' ? copy.input : copy.messages;
  let hits = 0;
  for (const m of messages) {
    if (m.role === 'assistant') break;
    const chunks = typeof m.content === 'string' ? [m] : m.content ?? [];
    for (const chunk of chunks) {
      const key = chunk === m ? 'content' : 'text';
      const text = chunk[key];
      if (typeof text !== 'string') continue;
      const marker = guidance + (expected ? '\n\n' + expected : '');
      if (text.includes(marker)) {
        hits++;
        if (!index) chunk[key] = text.replace(marker, guidance);
      }
    }
  }
  const count = s => JSON.stringify(result.body).split(JSON.stringify(s).slice(1, -1)).length - 1;
  if (hits !== 1 || count(candidate) !== Number(arm === 'optimized') ||
      count(rule) !== Number(arm === 'counts')) throw new Error('Missing, altered or duplicate guide.');
  if (!index) result.paired = initial(agent, 'baseline', copy);
  return result;
}
