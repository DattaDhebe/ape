import { lstatSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Standalone local PostToolUse hook. Verify a completed built-in change first.
// Only file metadata is needed. Never open files, run checks, retain events,
// or put a path, tool output or project-controlled string into instructions.
const ownRoot = dirname(fileURLToPath(import.meta.url));
const single = value => value && typeof value === 'object' && !Array.isArray(value);
const valid = text => typeof text === 'string' && text.length > 0 && text.length <= 1024 &&
  text.isWellFormed() && !/[\p{C}\p{Zl}\p{Zp}]/u.test(text);

function savedPath(event) {
  if (event?.hook_event_name !== 'PostToolUse' || !valid(event.tool_use_id) ||
      !event.tool_use_id.trim() || event.tool_target_is_remote || event.is_error || event.error) return;
  const input = event.tool_input, result = event.tool_response;
  if (!single(input) || !result || result.isError || result.error) return;
  if (event.tool_name === 'apply_patch') {
    if (typeof input.command !== 'string' || typeof result !== 'string') return;
    const match = /^Exit code: 0\r?\nWall time: \d+(?:\.\d+)? seconds\r?\nOutput:\r?\nSuccess\. Updated the following files:\r?\n([AM]) ([^\r\n]+)\r?\n?$/.exec(result);
    if (!match) return;
    const lines = input.command.trimEnd().split(/\r?\n/);
    const action = match[1] === 'A' ? 'Add' : 'Update';
    if (lines[0] === '*** Begin Patch' && lines.at(-1) === '*** End Patch' &&
        lines[1] === '*** ' + action + ' File: ' + match[2] &&
        lines.slice(2, -1).every(s => !s.startsWith('*** ')) &&
        lines.slice(2, -1).some(s => /^[+-]/.test(s))) return match[2];
  }
  if (!single(result) || result.userModified !== false) return;
  // With a relative Claude edit, the client can expand the input path
  // but retain the relative spelling in the result. Accept only the
  // exact same file under the event's root. Check containment below.
  if (result.filePath !== input.file_path) {
    const path = result.filePath;
    if (!valid(path) || !valid(input.file_path) || !valid(event.cwd) ||
        !isAbsolute(event.cwd) || !isAbsolute(input.file_path) || isAbsolute(path) ||
        /^(?:[a-z]:|[\\/])|(?:^|[\\/])\.\.(?:[\\/]|$)/i.test(path) ||
        resolve(event.cwd, path) !== input.file_path) return;
  }
  if (event.tool_name === 'Write' && ['create', 'update'].includes(result.type) &&
      typeof input.content === 'string' && input.content.trim() && input.content === result.content &&
      input.content !== result.originalFile) return input.file_path;
  if (event.tool_name === 'Edit' && typeof input.old_string === 'string' &&
      typeof input.new_string === 'string' && input.old_string !== input.new_string &&
      input.old_string === result.oldString && input.new_string === result.newString &&
      Array.isArray(result.structuredPatch) && result.structuredPatch.length) return input.file_path;
}

// The candidate space is finite. A name match is only a location hint and
// says nothing about test coverage, project conventions or permission to run.
const web = ['.js', '.mjs', '.cjs', '.jsx', '.ts', '.mts', '.cts', '.tsx'];
function patterns(ext) {
  if (web.includes(ext)) return web.flatMap(e => ['.test' + e, '.spec' + e]);
  switch (ext) {
    case '.py': return ['test_', '_test.py'];
    case '.go': return ['_test.go'];
    case '.rb': return ['_spec.rb', '_test.rb'];
    case '.java': return ['Test.java'];
    case '.kt': return ['Test.kt'];
    case '.php': return ['Test.php'];
    case '.dart': return ['_test.dart'];
    case '.cs': return ['Test.cs', 'Tests.cs'];
    default: return [];
  }
}

function sibling(root, path) {
  if (!valid(path) || /(?:^|[\\/])\.\.(?:[\\/]|$)|^[\\/]{2}/.test(path)) return;
  const local = relative(root, resolve(root, path));
  if (!local || isAbsolute(local)) return;
  const parts = local.split(sep);
  if (parts.length > 20 || parts.some(part => !/^[\p{L}\p{N}_-][\p{L}\p{M}\p{N}_. -]{0,191}$/u.test(part) ||
      /[ .]$/.test(part) || /^(?:node_modules|vendor|dist|build|coverage|__pycache__|target)$/i.test(part))) return;
  const name = parts.pop();
  const dot = name.lastIndexOf('.');
  const stem = name.slice(0, dot);
  const choices = patterns(name.slice(dot));
  if (!choices.length || /(?:^|[_.-])(?:spec|tests?|generated|min|d)(?:$|[_.-])|Tests?$/i.test(stem)) return;
  let dir = root;
  for (const part of parts) {
    dir = join(dir, part);
    if (!lstatSync(dir).isDirectory()) return;
  }
  const regular = info => info.isFile() && info.nlink === 1 && info.size > 0;
  if (!regular(lstatSync(join(dir, name)))) return;
  let found;
  for (const pattern of choices) {
    const sibling = pattern === 'test_' ? pattern + name : stem + pattern;
    const info = lstatSync(join(dir, sibling), { throwIfNoEntry: false });
    if (!info) continue;
    if (found || !regular(info)) return;
    found = pattern;
  }
  return found;
}

export function nearbyTest(event, root = ownRoot) {
  try {
    const path = savedPath(event);
    if (!path || !valid(event.cwd) || !isAbsolute(event.cwd) || relative(root, event.cwd) ||
        !lstatSync(root).isDirectory()) return null;
    const pattern = sibling(root, path);
    if (!pattern) return null;
    const description = pattern === 'test_' ? 'prefix test_ on the source filename' :
      'suffix ' + pattern + ' on the source stem';
    const additionalContext = 'Nearby test candidate with ' + description +
      '. Respect the requested scope and project rules.';
    return { hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext } };
  } catch {
    return null;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of process.stdin) {
      if ((size += chunk.length) > 262144) break;
      chunks.push(chunk);
    }
    if (size && size <= 262144) {
      const input = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
      const hint = nearbyTest(JSON.parse(input));
      if (hint) process.stdout.write(JSON.stringify(hint) + '\n');
    }
  } catch {
    // Malformed data, filesystem errors and unknown layouts stay silent.
  }
}
