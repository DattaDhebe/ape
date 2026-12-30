import { approveFields } from './field-source.mjs';
import { localRequest, localizedFields } from '../docs/fields/languages.mjs';
import { parseFields } from '../docs/fields/lookup.mjs';

// The file list is approved separately at session start. A request cannot
// extend it. Read the same snapshot again just before copying any fields.
export async function localFields(root, files) {
  const read = await approveFields(root, files);
  if (!read) return null;
  return async request => {
    try {
      const normalized = localRequest(request);
      const query = normalized && parseFields(normalized);
      if (!query) return null;
      const text = localizedFields(request, await read(query.path));
      return text === null ? null : { path: query.path, text };
    } catch {
      return null;
    }
  };
}
