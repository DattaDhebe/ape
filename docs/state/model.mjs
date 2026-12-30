import { handoff } from './semantic.mjs';
import { testState } from './projection.mjs';

// Double-check every candidate against the exact deterministic projection
// measured before adding the classifier. It can only veto, never expand scope.
export function candidate(request, { data, classify }) {
  if (typeof request !== 'string' || request.length > 24000) return null;
  const phrase = request.split(/\r?\n/, 1)[0];
  if (!data.profiles.claude.instructions.includes(phrase)) return null;
  const model = handoff(request, classify);
  const checked = testState(request);
  if (!model || !checked || model.request !== checked.request ||
      model.runs !== checked.runs || model.failures !== checked.failures) return null;
  return model;
}
