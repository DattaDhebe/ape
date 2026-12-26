import { parseFields, copyFields } from '../docs/fields/project.mjs';
import { approveFields } from './field-source.mjs';

// The owner explicitly selects permissible public project data. The request
// cannot authorize a new path. Only a complete match bypasses the client.
export async function fieldSession(root, approved) {
  const read = await approveFields(root, approved);
  if (!read) return null;
  return async function answer(request) {
    const query = parseFields(request);
    if (!query) return null;
    try {
      const result = copyFields(request, await read(query.path));
      if (result !== null) return { path: query.path, text: result };
    } catch { /* Leave the ordinary agent path intact. */ }
    return null;
  };
}
