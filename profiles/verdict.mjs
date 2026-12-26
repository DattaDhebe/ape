import { decideLabel, parseDecision } from '../docs/fields/decision.mjs';
import { approveFields } from './field-source.mjs';

// No file access until the host chooses and approves the source inventory.
// Only the original text may reach a fallback agent.
export async function decisionSession(root, files) {
  const read = await approveFields(root, files);
  if (!read) return null;
  return async request => {
    const query = parseDecision(request);
    if (!query) return null;
    try {
      const text = decideLabel(request, await read(query.path));
      return text === null ? null : { path: query.path, text };
    } catch { return null; }
  };
}
