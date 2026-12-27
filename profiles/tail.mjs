import { isDeepStrictEqual } from 'node:util';
import { rolePart } from '../eval/agent/common/role.mjs';
import { send } from '../eval/agent/route/native.mjs';
import { requestKey } from './remember.mjs';
import { matchesSetup } from './project-answer.mjs';
import tail from '../docs/tail/check.js';

// Isolated 4B study only. No tools, external calls or task data are added.
// Require an exact opening, including the native role, installed project,
// version, model, and unmodified final input. Recheck before sending.
export function arrange(turn, cwd, version, enabled) {
  const { original, request, agent } = turn;
  const key = requestKey(turn, cwd, version);
  const verified = !!key && matchesSetup(turn, cwd, version);
  const stock = { key, verified, packet: original, selected: null };
  if (!verified || enabled !== true) return stock;
  try {
    const selected = tail.select(request);
    if (!selected || !Object.hasOwn(tail.reminders, selected)) return stock;
    const packet = structuredClone(original);
    const role = rolePart(agent, packet);
    if (!role) return stock;
    const user = (agent === 'codex' ? packet.input : packet.messages).findLast(m => m.role === 'user');
    if (user.content.at(-1).text !== request) return stock;
    const originalRole = role.text;
    role.text = tail.role;
    const type = agent === 'codex' ? 'input_text' : 'text';
    user.content.push({ type, text: '\n\n' + tail.reminders[selected] });

    // On an audit copy, undo precisely the two permitted operations.
    const check = structuredClone(packet);
    rolePart(agent, check).text = originalRole;
    const messages = agent === 'codex' ? check.input : check.messages;
    messages.findLast(m => m.role === 'user').content.pop();
    if (!isDeepStrictEqual(check, original)) return stock;
    return { key, verified, packet, selected };
  } catch { return stock; }
}

export async function tailTurn({ agent, cwd, version, request, endpoint, slot }, enabled, open) {
  let selected;
  const result = await send({ agent, request, cwd, endpoint, slot, model: 'qwen3:4b-instruct',
    inspect(turn) {
      const run = arrange(turn, cwd, version, enabled);
      open(turn, run);
      selected = run.selected;
      return run.packet;
    } });
  return { selected, result };
}
