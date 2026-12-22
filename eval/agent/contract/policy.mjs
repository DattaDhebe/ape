import { sha256 } from '../../run.mjs';
import { guidance, names } from '../workspace/client.mjs';
import { prepare as native } from '../compact/transport.mjs';
import { inputDigest } from '../steady/stability.mjs';
import { projectTurn } from '../../../profiles/project-turn.mjs';

export function selection(agent, arm, { request }) {
  if (!['baseline', 'optimized'].includes(arm)) throw new Error('Unknown setup.');
  return projectTurn({ agent, local: true, approved: arm === 'optimized', customRole: false,
    tools: names, guide: guidance + '\n', request });
}

const standard = {
  codex: 'f6d6b8750560366f9a3e1086c7c9a539082230636baa89590d3fa8ce1c75a40b',
  claude: '5ccddb32209501b546f3c9e17501783e56b770885cba24e72978db0239cdcebd',
};
const codexParts = packet => packet.input.filter(t => t.role === 'developer').flatMap(t => t.content);
const count = (obj, value) => JSON.stringify(obj).split(JSON.stringify(value).slice(1, -1)).length - 1;

export function prepare(agent, arm, item, packet, index) {
  const turn = selection(agent, arm, item);
  const { body, hash } = native(agent, 'baseline', item, packet, index);
  const codex = agent === 'codex';
  const parts = codex ? codexParts(packet) : packet.system;
  const text = parts[codex ? 0 : 2]?.text;
  if (parts.length !== 3 || !text || (turn.role ? text !== turn.role : sha256(text) !== standard[agent]) ||
      count(body, text) !== 1 || count(body, turn.guide.trimEnd()) !== 1 ||
      turn.request !== item.request) throw new Error('Unexpected role, guide or request.');
  return { body, hash };
}

// Compare the complete adapted request and every developer text block.
// Only the exact client role, added guide paragraph and the known clean
// Git status block may differ. The provider receives the untouched body.
export function initial(agent, arm, body, item, packet) {
  const turn = selection(agent, arm, item);
  if (!selection(agent, 'optimized', item).role) return inputDigest(agent, body);
  const copy = structuredClone(body);
  const codex = agent === 'codex';
  if (codex) {
    const blocks = codexParts(packet).map(p => p.text);
    if (copy.instructions !== blocks.join('\n\n')) throw new Error('Developer instructions changed.');
    copy.instructions = blocks.slice(1).join('\n\n');
  } else {
    copy.system[2].text = '[role]';
    const content = copy.messages[0].content;
    if (content.length !== (turn.role ? 2 : 3)) throw new Error('Unexpected clean project status.');
    if (content.length === 3) {
      const status = content[1].text;
      if (content[1].type !== 'text' || !status.startsWith('<system-reminder>\nAs you answer') ||
          !status.includes('\n# gitStatus\n') ||
          !/\nCurrent branch: main\n\nMain branch \(you will usually use this for PRs\): main\n\nStatus:\n\(clean\)\n\nRecent commits:\n[0-9a-f]{7,40} Initial project\n\nClaude Code attached this context automatically;[^\n]*\n<\/system-reminder>\s*$/.test(status)) {
        throw new Error('Unexpected Claude project status.');
      }
      content.splice(1, 1);
    }
    if (content.length !== 2 || !content[0].text?.startsWith('<system-reminder>\nCodebase and user instructions') ||
        content[1].text !== item.request) throw new Error('Unexpected initial Claude layout.');
    content[0].text = content[0].text.trimEnd();
  }
  const parts = codex ? copy.input.filter(t => t.role === 'user').flatMap(t => t.content) :
    copy.messages[0].content;
  const matches = parts.filter(p => p?.text?.includes(turn.guide.trimEnd()));
  if (matches.length !== 1) throw new Error('Expected one intact project guide.');
  matches[0].text = matches[0].text.replace(turn.guide.trimEnd(), guidance);
  return inputDigest(agent, copy);
}
