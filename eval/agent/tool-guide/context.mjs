import { guidance, names } from '../workspace/client.mjs';
import { prepare as native } from '../grounded/prepare.mjs';
import { initial } from '../volume/transport.mjs';
import { toolGuide } from '../../../profiles/tool-guide.mjs';

export const guide = toolGuide(names);
if (!guide) throw new Error('Unexpected repository tools.');

// The original adapter validates the project rule, caller text, time,
// tools and generation settings. Remove the extra paragraph only from
// the comparison copy. The model receives and pays for the complete rule.
export function prepare(agent, arm, item, packet, index) {
  const result = native(agent, 'baseline', item, packet, index);
  if (!['baseline', 'counts', 'optimized'].includes(arm)) throw new Error('Unknown setup.');
  const installed = arm !== 'baseline';
  const copy = structuredClone(result.body);
  const messages = agent === 'codex' ? copy.input : copy.messages;
  let seen = 0;
  for (const message of messages) {
    if (message.role === 'assistant' || message.type === 'function_call') break;
    const chunks = typeof message.content === 'string' ? [message] : message.content ?? [];
    for (const chunk of chunks) {
      const key = chunk === message ? 'content' : 'text';
      const marker = guidance + '\n\n' + guide;
      if (typeof chunk[key] !== 'string' || !chunk[key].includes(marker)) continue;
      seen++;
      chunk[key] = chunk[key].replace(marker, guidance);
    }
  }
  if (seen !== Number(installed) || JSON.stringify(copy).includes(JSON.stringify(guide).slice(1, -1))) {
    throw new Error('Missing, duplicate or unexpected tool guide.');
  }
  if (!index) result.paired = initial(agent, 'baseline', copy);
  return result;
}
