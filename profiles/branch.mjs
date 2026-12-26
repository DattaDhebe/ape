import { decisionSession as create } from './verdict.mjs';
import { localDecision } from '../docs/fields/branch.mjs';

export async function decisionSession(root, approved) {
  const decide = await create(root, approved);
  if (!decide) return null;
  return async request => {
    const q = localDecision(request);
    return q === null ? null : decide(q);
  };
}
