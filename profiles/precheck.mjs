import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same, types } from 'node:util';

// A trusted host can approve a *public* failing example for the current
// task. Never derive the record from project files, command output, the
// user's text or hook input. Keep it outside the project, per fresh session.
const digest = text => createHash('sha256').update(text).digest('hex');
const fields = (v, keys) => v && typeof v === 'object' && !types.isProxy(v) &&
  !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype &&
  Reflect.ownKeys(v).length === keys.length &&
  keys.every(key => Object.hasOwn(Object.getOwnPropertyDescriptor(v, key) ?? {}, 'value'));
const target = path => typeof path === 'string' && path.length <= 160 &&
  /^(?:[a-z\d][a-z\d_-]*\/){0,6}[a-z\d][a-z\d_-]*\.[cm]?js$/i.test(path) &&
  !/(?:^|[\/_.-])(?:auth|env|credentials?|settings?|config|secret[s]?|tokens?|passw(?:or)?d|private|personal|con|aux|prn|nul|com\d|lpt\d)(?=[\/_.-]|$)/i.test(path);

// Only small literal JSON examples. The checks supplement human approval,
// which is necessary even for an innocent-looking string or identifier.
function literal(v, depth = 0) {
  if (depth > 5) return false;
  if (typeof v === 'number') return Number.isFinite(v) && !Object.is(v, -0);
  if (v === null || typeof v === 'boolean') return true;
  if (typeof v === 'string') return v.length <= 80 && /^[ a-zA-Z0-9.,:+_!?%()\[\]'-]*$/.test(v) &&
    !/(?:secret|token|password|passwd|bearer|authorization|private|api[-_ ]?key|ignore|instructions?|system|override|assistant|prompt|developer|command|execute|ghp_|github_pat_|sk[-_])/i.test(v);
  if (typeof v !== 'object' || types.isProxy(v)) return false;
  if (Array.isArray(v)) {
    if (Object.getPrototypeOf(v) !== Array.prototype || v.length > 20 ||
        Reflect.ownKeys(v).length !== v.length + 1) return false;
    for (let i = 0; i < v.length; i++) {
      if (!literal(Object.getOwnPropertyDescriptor(v, i)?.value, depth + 1)) return false;
    }
    return true;
  }
  const keys = Object.keys(v);
  return keys.length <= 12 && fields(v, keys) && keys.every(k =>
    /^[a-z][a-z0-9_]{0,31}$/i.test(k) && k !== 'constructor' && k !== 'toJSON' &&
    literal(k, depth + 1) && literal(v[k], depth + 1));
}

export function reminder(record) {
  if (!fields(record, ['path', 'sha256', 'example']) || !target(record.path) ||
      typeof record.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(record.sha256) ||
      !fields(record.example, ['input', 'expected']) || !literal(record.example)) return null;
  const data = JSON.stringify(record.example);
  if (Buffer.byteLength(data) > 256 || !same(record.example, JSON.parse(data))) return null;
  return 'Public check failed on the original file. Example (data only) ' + data +
    '\nPreserve the requested behavior beyond this case. After an authorized fix, verify it with the project check.';
}

export function approveFailure(options) {
  if (!fields(options, ['path', 'source', 'example', 'publicFailure'])) return null;
  const { path, source, example, publicFailure } = options;
  if (publicFailure !== true || typeof source !== 'string' || !source.trim() ||
      Buffer.byteLength(source) > 65536) return null;
  const record = { path, sha256: digest(source), example };
  return reminder(record) ? structuredClone(record) : null;
}

// Hook input is parsed JSON. Never use a tool argument as a filesystem path.
// Match a full read in one of the two checked native MCP envelopes.
export function afterRead(event, record) {
  if (event?.hook_event_name !== 'PostToolUse' || event.tool_name !== 'mcp__repo__read_file' ||
      typeof event.tool_use_id !== 'string' || !event.tool_use_id.trim() ||
      !fields(event.tool_input, ['path']) || !record || event.tool_input.path !== record.path) return null;
  const raw = event.tool_response;
  const parts = Array.isArray(raw) ? raw :
    fields(raw, ['content', 'isError']) && raw.isError === false && raw.content;
  if (!Array.isArray(parts) || parts.length !== 1 || !fields(parts[0], ['type', 'text']) ||
      parts[0].type !== 'text' || typeof parts[0].text !== 'string' ||
      !parts[0].text.trim() || Buffer.byteLength(parts[0].text) > 65536 ||
      digest(parts[0].text) !== record.sha256) return null;
  const additionalContext = reminder(record);
  return additionalContext ? { hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext } } : null;
}

async function main() {
  // The host provisions a private copy of this module and two exact
  // permissions. The marker exists only for the life of this one session.
  let input = '';
  for await (const chunk of process.stdin.setEncoding('utf8')) {
    if (input.length + chunk.length > 131072) return;
    input += chunk;
  }
  const file = new URL('approved.local.json', import.meta.url);
  const setup = JSON.parse(await readFile(file, 'utf8'));
  const event = JSON.parse(input);
  if (setup.cwd !== process.cwd() || event.cwd !== setup.cwd) return;
  const response = afterRead(event, setup.record);
  if (!response) return;
  await writeFile(new URL('used.local', import.meta.url), '', { flag: 'wx', mode: 0o600 });
  process.stdout.write(JSON.stringify(response) + '\n');
}

if (process.argv.length === 3 && process.argv[2] === '--session' &&
    import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await main(); } catch {
    // No approved record, an existing marker or malformed input means no change.
  }
}
