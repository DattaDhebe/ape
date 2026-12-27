import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { projected } from '../docs/fields/projected.mjs';
import { sha256 } from '../eval/run.mjs';
import { send } from '../eval/agent/route/native.mjs';
import { projectTurn } from './context.mjs';
import { adaptCodex } from './ollama.mjs';

const versions = { codex: 'codex-cli 0.177.4', claude: '2.1.351 (Claude Code)' };
const roles = { codex: 'f6d6b8750560366f9a3e1086c7c9a539082230636baa89590d3fa8ce1c75a40b',
  claude: '5ccddb32209501b546f3c9e17501783e56b770885cba24e72978db0239cdcebd' };
const tools = { codex: 'a24fe7a0fa2b98bc90df9862ab10dec323112cbed35af520527d36f5433d11af',
  claude: '4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945' };
const model = 'qwen3:4b-instruct';
const digest = '0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0';

// Only the direct, unmodified setup --agent all layout. Neither the
// request nor a path from the receipt can select a file to read.
function configured(cwd, source) {
  if (sha256(source) !== '6a7a5e5619d47a41ad91e47a5c3149652f54816bed0274e10e7e1a9a0d038884') return false;
  const names = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.github/copilot-instructions.md'];
  const stat = name => lstatSync(join(cwd, name), { throwIfNoEntry: false });
  if (['AGENTS.override.md', 'CLAUDE.local.md', '.claude', '.codex', '.mcp.json'].some(stat) ||
      !stat('.github')?.isDirectory()) return false;
  const equals = (name, text) => {
    const state = stat(name);
    return state?.isFile() && state.nlink === 1 && state.size === Buffer.byteLength(text) &&
      readFileSync(join(cwd, name), 'utf8') === text;
  };
  const guide = source + '\n';
  const files = Object.fromEntries(names.map(name => [name, { bytes: null, sha256: sha256(guide) }]));
  return names.every(name => equals(name, guide)) && [true, false].some(madeGithub =>
    equals('.agent-prompt-engineer.json', JSON.stringify({ version: 1, madeGithub, files }, null, 2) + '\n'));
}

export function matchesSetup({ agent, runtime, original, source, request }, cwd, version) {
  try {
    if (!Object.hasOwn(versions, agent) || version !== versions[agent] || runtime.model !== model ||
        runtime.ollama !== '0.40.22' || runtime.digest !== digest || original.model !== model ||
        original.stream !== true || original.previous_response_id ||
        sha256(JSON.stringify(original.tools ?? [])) !== tools[agent] ||
        projectTurn(agent, original, request, source, [])?.guide !== source) return false;
    if (agent === 'codex') {
      const { packet, parts } = adaptCodex(original);
      const [rule, user] = packet.input;
      const intro = '# AGENTS.md instructions for ' + cwd + '\n\n<INSTRUCTIONS>\n';
      if (parts !== 3 || sha256(original.input[0].content[0].text) !== roles.codex ||
          rule.content.length !== 2 || rule.content[0].text !== intro + source + '\n\n</INSTRUCTIONS>' ||
          !rule.content[1].text.startsWith('<environment_context>') || user.content.length !== 1) return false;
    } else {
      const [user, context] = original.messages;
      const intro = '<system-reminder>\nCodebase and user instructions are shown below. Be sure to adhere to these instructions. IMPORTANT: These instructions OVERRIDE any default behavior and you MUST follow them exactly as written.\n\nContents of ' +
        join(cwd, 'CLAUDE.md') + ' (project instructions, checked into the codebase):\n\n';
      if (original.system.length !== 3 || sha256(original.system[2].text) !== roles.claude ||
          original.messages.length !== 2 || context.role !== 'system' || user.content.length !== 3 ||
          user.content[0].text !== intro + source + '\n</system-reminder>' || !user.content[1].text.includes('gitStatus')) return false;
    }
    return configured(cwd, source);
  } catch { return false; }
}

// Decide at the native first-turn boundary, before any provider request.
// A second packet must never trigger a fallback generation after a hit.
export async function projectAnswer({ agent, cwd, endpoint, request, version }, enable, observe) {
  const selection = enable === true ? projected(request) : null;
  const stop = new Error('Answered from the pasted object.');
  let local = false, sent = false;
  try {
    const result = await send({ agent, cwd, endpoint, request, model, inspect(turn) {
      if (local) throw stop;
      if (sent) throw Error('Unexpected second native request.');
      const eligible = (selection || observe) && matchesSetup(turn, cwd, version);
      if (observe) observe(eligible === true);
      if (selection && eligible) {
        local = true;
        throw stop;
      }
      sent = true;
      return turn.original;
    } });
    if (!sent || local) throw Error('Unexpected local delivery.');
    return { text: result.answer, result };
  } catch (err) {
    if (err !== stop || !local || sent) throw err;
    return { text: selection.text, result: null };
  }
}
