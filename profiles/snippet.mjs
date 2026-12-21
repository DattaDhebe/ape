import { createHash } from 'node:crypto';

// A trusted host must explicitly support this write_file contract. Never
// infer capabilities or write access from user text or from file contents.
export const tip = 'For a small fix, call write_file with old_text set to a short unique snippet and content set to its replacement. Preserve unrelated code. Verify the fix and report briefly.';

const valid = text => typeof text === 'string' && text.length <= 65536 &&
  Buffer.byteLength(text) <= 65536 && !/[\u0000\ud800-\udfff]/u.test(text);
const digest = text => createHash('sha256').update(text).digest('hex');

// Use one instance per task. An owner-approved, editable source snapshot
// and an exact full read are both required. The original text block stays
// intact. This helper never opens a file, grants access or runs a tool.
export function editAdvice(options) {
  const { path, source, exactReplacement } = options ?? {};
  if (exactReplacement !== true || typeof path !== 'string' || path.length > 200 ||
      !/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.[cm]?js$/.test(path) ||
      !valid(source) || source.length < 500 || !source.trim() || source.includes(tip)) return event => event?.result;
  const original = digest(source);
  let sent = false;
  return event => {
    const { name, args, result } = event ?? {};
    if (name === 'write_file' && args?.path === path) sent = true;
    if (sent || name !== 'read_file' || !args || args.path !== path || !Object.hasOwn(args, 'path') ||
        Object.keys(args).length !== 1 || result?.isError !== false || Object.keys(result).length !== 2 ||
        !Array.isArray(result.content) || result.content.length !== 1) return result;
    const part = result.content[0];
    if (part?.type !== 'text' || Object.keys(part).length !== 2 || !valid(part.text) ||
        digest(part.text) !== original) return result;
    sent = true;
    return { ...result, content: [part, { type: 'text', text: tip }] };
  };
}

// Both comparison arms expose this same operation. Match the most recent
// complete read including whitespace. Overlaps count as multiple matches.
// Concatenation keeps replacement strings like "$&" literal. The host owns
// permissions, locking, validation, saving and verification of the result.
export function replaceOnce(options) {
  const { snapshot, current, oldText, content } = options ?? {};
  if (!valid(snapshot) || current !== snapshot || !valid(oldText) || !oldText.trim() ||
      !valid(content) || content === oldText) return null;
  const start = current.indexOf(oldText);
  if (start < 0 || current.indexOf(oldText, start + 1) !== -1) return null;
  const text = current.slice(0, start) + content + current.slice(start + oldText.length);
  return valid(text) ? text : null;
}
