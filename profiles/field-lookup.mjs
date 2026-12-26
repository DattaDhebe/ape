import { fieldSession as create } from './pick.mjs';
import { parseFields } from '../docs/fields/lookup.mjs';

// Apply the ambiguity check before touching any approved record.
export async function fieldSession(root, files) {
  const lookup = await create(root, files);
  if (!lookup) return null;
  return async request => parseFields(request) ? lookup(request) : null;
}
