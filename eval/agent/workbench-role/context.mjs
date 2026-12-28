import { names } from '../workspace/client.mjs';
import { initial } from '../volume/transport.mjs';
import { prepare as native } from '../grounded/prepare.mjs';
import { workbenchRole } from '../../../profiles/workbench-role.mjs';

export const role = workbenchRole(names);
if (!role) throw Error('Unexpected repository tools.');

export function prepare(agent, arm, item, packet, index) {
  if (!['baseline','counts','optimized'].includes(arm)) throw Error('Unknown setup.');
  const result = native(agent, 'baseline', item, packet, index);
  const { body } = result;
  const key = agent === 'codex' ? 'instructions' : 'system';
  const count = value => JSON.stringify(value ?? '').split(JSON.stringify(role).slice(1, -1)).length - 1;
  const expected = Number(arm !== 'baseline');
  if (!body[key] || count(body[key]) !== expected || count(body) !== expected) throw Error('Missing or duplicated native role.');
  // Only the comparison copy drops the role. The original project rules,
  // request, capabilities and sampling settings must still match.
  if (!index) {
    const copy = structuredClone(body);
    delete copy[key];
    // Claude Code omits its automatic clean Git status with a custom
    // role and adds a line ending to the project reminder. Compare the
    // remaining blocks exactly. No live request is edited here.
    if (agent === 'claude') {
      const parts = copy.messages[0].content;
      if (parts.length !== (expected ? 2 : 3) || !parts[0].text.startsWith('<system-reminder>')) {
        throw Error('Unexpected Claude project reminder.');
      }
      if (expected) {
        if (!parts[0].text.endsWith('</system-reminder>\n')) throw Error('Unexpected project ending.');
        parts[0].text = parts[0].text.slice(0, -1);
      } else {
        const { text } = parts[1];
        if (!text.startsWith('<system-reminder>\n') || !text.includes('\n# gitStatus\n') ||
            !/\nStatus:\n\(clean\)\n\nRecent commits:\n[0-9a-f]{7,40} Initial project\n\n/.test(text) ||
            !text.endsWith('</system-reminder>\n')) throw Error('Expected a clean initial commit.');
        parts.splice(1, 1);
      }
    }
    result.paired = initial(agent, 'baseline', copy);
  }
  return result;
}
