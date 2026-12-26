import { fieldSession as directSession } from './fields.mjs';
import { localQuery } from '../docs/fields/pick.mjs';

export async function fieldSession(root, files) {
  const lookup = await directSession(root, files);
  if (!lookup) return null;
  return async request => {
    const candidate = localQuery(request);
    return candidate === null ? null : lookup(candidate);
  };
}
