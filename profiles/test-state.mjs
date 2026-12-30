import { sha256 } from '../eval/run.mjs';
import { adaptCodex, codexContext } from './ollama.mjs';
import { projectTurn } from './context.mjs';
import { testState } from '../docs/state/projection.mjs';

// Called at the last local boundary before sending a verified native
// packet. Only an exact, approved workload may replace the log. Never
// touch system messages, guide text, tools, roles, model or instructions.
export function projectState(event, version, profile) {
  const { agent, original, request, source, runtime } = event;
  try {
    if (!profile || !['codex', 'claude'].includes(agent) || profile.agent !== agent ||
        profile.version !== version || profile.context !== codexContext ||
        profile.model !== runtime.model || profile.digest !== runtime.digest ||
        profile.ollama !== runtime.ollama || original.model !== runtime.model ||
        sha256(source) !== profile.guide ||
        sha256(JSON.stringify(original.tools ?? [])) !== profile.toolsHash) return original;
    const state = testState(request);
    if (!state || !profile.instructions.includes(request.split(/\r?\n/, 1)[0])) return original;
    const codex = agent === 'codex';
    const role = codex ? original.input[0].content[0].text : original.system[2].text;
    if (sha256(role) !== profile.role || (!codex && original.system.length !== 3) ||
        (codex && adaptCodex(original).parts !== profile.developerParts) ||
        JSON.stringify([original.reasoning, original.thinking, original.temperature, original.top_p,
          original.max_tokens, original.max_output_tokens]) !== profile.sampling ||
        projectTurn(agent, original, request, source, [])?.guide !== source) return original;
    const body = structuredClone(original);
    const messages = codex ? body.input : body.messages;
    messages.findLast(m => m.role === 'user').content.at(-1).text = state.request;
    return body;
  } catch {
    return original;
  }
}
