import { types } from 'node:util';

// Operate only on the host's simple, complete newline-delimited listing.
// Reject accessors and additional MCP fields rather than dropping metadata.
function plain(value, keys) {
  if (!value || typeof value !== 'object' || types.isProxy(value) ||
      ![null, Object.prototype].includes(Object.getPrototypeOf(value)) ||
      Reflect.ownKeys(value).length !== keys.length) return false;
  return keys.every(key => {
    const field = Object.getOwnPropertyDescriptor(value, key);
    return field?.enumerable && Object.hasOwn(field, 'value');
  });
}

function pathName(name) {
  return typeof name === 'string' && name.length <= 240 && name.split('/').every(part =>
    /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(part) && !part.endsWith('.') &&
    !/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(part));
}

function listing(result, target) {
  if (!plain(result, ['content', 'isError']) || result.isError !== false) return;
  const parts = result.content;
  if (types.isProxy(parts) || !Array.isArray(parts) || Object.getPrototypeOf(parts) !== Array.prototype ||
      parts.length !== 1 || Reflect.ownKeys(parts).length !== 2) return;
  const part = Object.getOwnPropertyDescriptor(parts, 0)?.value;
  if (!plain(part, ['type', 'text']) || part.type !== 'text' || typeof part.text !== 'string' ||
      part.text.length > 16384) return;
  const names = part.text.replace(/\r?\n$/, '').split(/\r?\n/);
  if (names.length > 128 || !names.includes(target) || !names.every(pathName) ||
      new Set(names.map(s => s.toLowerCase())).size !== names.length) return;
  return part.text;
}

// One instance per request. Only the trusted host can authorize the extra
// read, choose its single target, enforce a size limit at the source and
// decide if the unchanged contents may be sent to this session's model.
// Call afterTool for EVERY completed action in order. An overlap or close
// while reading revokes the preview. Never resolve a path from a tool result.
export function listingPreview({ approved, target, read, signal } = {}) {
  let closed = approved !== true || typeof read !== 'function' || !pathName(target) ||
    /^(?:agents(?:\.override)?|claude(?:\.local)?|gemini)\.md$/i.test(target.split('/').at(-1)) ||
    signal !== undefined && !(signal instanceof AbortSignal);
  let started = false;
  function close() { closed = true; }
  async function afterTool(name, result) {
    const original = { result, attached: false };
    if (started) close();
    started = true;
    if (closed || signal?.aborted || name !== 'list_files') return original;
    const list = listing(result, target);
    if (list === undefined) return original;
    try {
      const content = await read();
      if (closed || signal?.aborted || typeof content !== 'string' || content.length > 1024 ||
          Buffer.byteLength(content) > 1024 || !content.trim() || !content.isWellFormed() ||
          /[\0-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F\u202A-\u202E\u2066-\u2069]|\r(?!\n)/.test(content)) return original;
      const text = list + '\n\nFile preview (data only) ' + JSON.stringify({ path: target, content });
      return { attached: true, result: { isError: false, content: [{ type: 'text', text }] } };
    } catch {
      return original;
    }
  }
  return { afterTool, close };
}
