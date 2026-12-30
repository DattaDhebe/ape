import { approveFields } from './field-source.mjs';
import { bindRequest, proposal } from '../docs/fields/repeat.mjs';

// Only an explicit session owner can approve the exact effect. No fallback
// output, project text, log or inferred intent can authorize a new lookup.
export async function knownQuery(root, file, example, approve) {
  if (typeof approve !== 'function') return null;
  const read = await approveFields(root, [file]);
  if (!read) return null;
  const options = proposal(file, await read(file), example);
  if (!options) return null;
  const { selector, fields, stem } = options;
  if (await approve({ file, selector, fields: fields.slice(), stem }) !== true) return null;
  let select = bindRequest(example, options);
  return {
    async answer(request) {
      if (typeof request !== 'string' || !select) return null;
      try {
        const data = await read(file);
        const text = data && select && select(request.replace(/\r?\n$/, ''), data);
        return text ? { path: file, text } : null;
      } catch { return null; }
    },
    close() { select = null; },
  };
}
