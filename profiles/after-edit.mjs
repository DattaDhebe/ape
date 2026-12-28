// A fixed message only. No file access, commands, network, session storage
// or content from the edited file is included in the reply.
import { pathToFileURL } from 'node:url';

export const reminder = 'If allowed and still needed, run the focused checks on the saved change. Keep the requested reply format.';
export const matcher = '^(apply_patch|Edit|Write|mcp__repo__write_file)$';

function source(path) {
  return typeof path === 'string' && path.length <= 512 && !/[\u0000-\u001f\u007f-\u009f\p{Cf}]/u.test(path) &&
    /\.(?:[cm]?[jt]sx?|py|rs|go|java|kt|rb|swift|php|cs|[ch](?:pp)?|scala|dart|lua|exs?)$/i.test(path);
}

function saved(event) {
  const input = event.tool_input;
  const output = event.tool_response;
  if (!input || !output || Array.isArray(input) || event.tool_target_is_remote ||
      event.is_error || event.error || output.isError || output.error) return false;
  if (event.tool_name === 'apply_patch') {
    if (typeof input.command !== 'string' || typeof output !== 'string') return false;
    const result = /^Exit code: 0\r?\nWall time: \d+(?:\.\d+)? seconds\r?\nOutput:\r?\nSuccess\. Updated the following files:\r?\n([MA]) ([^\r\n]+)\r?\n?$/.exec(output);
    if (!result || !source(result[2])) return false;
    const lines = input.command.trimEnd().split(/\r?\n/);
    const action = result[1] === 'M' ? 'Update' : 'Add';
    return lines[0] === '*** Begin Patch' && lines.at(-1) === '*** End Patch' &&
      lines[1] === '*** ' + action + ' File: ' + result[2] &&
      lines.slice(2, -1).every(line => !line.startsWith('*** ')) &&
      lines.slice(2, -1).some(line => /^[+-]/.test(line));
  }
  if (event.tool_name === 'Edit' || event.tool_name === 'Write') {
    if (!source(input.file_path) || output.filePath !== input.file_path || output.userModified !== false) return false;
    if (event.tool_name === 'Write') {
      return ['create', 'update'].includes(output.type) && typeof input.content === 'string' &&
        input.content.trim().length > 0 && input.content === output.content && input.content !== output.originalFile;
    }
    return typeof input.old_string === 'string' && typeof input.new_string === 'string' &&
      input.old_string !== input.new_string && input.old_string === output.oldString &&
      input.new_string === output.newString && Array.isArray(output.structuredPatch) && output.structuredPatch.length > 0;
  }
  if (event.tool_name === 'mcp__repo__write_file') {
    if (typeof input.content !== 'string' || !input.content.trim() || !source(input.path)) return false;
    const parts = Array.isArray(output) ? output : output.isError === false && output.content;
    return Array.isArray(parts) && parts.length === 1 && parts[0]?.type === 'text' && parts[0].text === 'Saved.';
  }
  return false;
}

export function afterEdit(event) {
  if (event?.hook_event_name !== 'PostToolUse' || typeof event.tool_use_id !== 'string' ||
      !event.tool_use_id.trim() || !saved(event)) return null;
  return { hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: reminder } };
}

async function main() {
  let raw = '';
  for await (const part of process.stdin.setEncoding('utf8')) {
    if (raw.length + part.length > 256 * 1024) return;
    raw += part;
  }
  const reply = afterEdit(JSON.parse(raw));
  if (reply) process.stdout.write(JSON.stringify(reply));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // A failed optional reminder must never prevent an edit or alter its result.
  await main().catch(() => {});
}
