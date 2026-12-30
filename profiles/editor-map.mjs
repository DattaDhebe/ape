// Experimental local adapter for a reviewed tool set. The host must have
// verified the returned source and the single sibling file. No request,
// project text, file path or third-party tool description enters the note.
const inventory = {
  codex: ['mcp__repo__list_files', 'mcp__repo__read_file', 'mcp__repo__check', 'write_file'],
  claude: ['Read', 'Edit', 'Write', 'mcp__repo__list_files', 'mcp__repo__check'],
};

export function editorMap({ agent, names, fullSource, singleSibling, changed } = {}) {
  if (typeof agent !== 'string' || !Object.hasOwn(inventory, agent) ||
      fullSource !== true || singleSibling !== true || changed !== false) return null;
  const tools = inventory[agent];
  if (!Array.isArray(names) || names.length !== tools.length || !tools.every(n => names.includes(n))) return null;
  const editor = agent === 'codex' ? 'write_file(path, content) applies a native apply_patch with the complete updated file.' :
    'Edit saves an exact replacement using file_path, old_string and new_string.';
  return 'Project tools for requested, permitted changes only. ' + editor +
    ' Verify the saved change with mcp__repo__check(path) on the matching .test.js file.';
}
