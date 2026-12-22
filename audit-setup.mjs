import { isUtf8 } from 'node:buffer';
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import workbench from './docs/workbench.js';

const shared = 'AGENTS.md';
const guides = [shared, 'CLAUDE.md', 'GEMINI.md', '.github/copilot-instructions.md'];
const targets = {
  all: guides, both: guides.slice(0, 2), claude: [guides[1]], gemini: [guides[2]], copilot: [guides[3]],
  ...Object.fromEntries(['agents', 'codex', 'cursor', 'windsurf', 'cline', 'opencode'].map(a => [a, [shared]])),
};
const inspect = path => lstatSync(path, { throwIfNoEntry: false });

// Only read fixed guide paths the installer would inspect. A missing,
// unsafe or unreadable guide stays with the normal installer checks.
function scan(root, file) {
  if (file === guides[3] && !inspect(join(root, '.github'))?.isDirectory()) return;
  const path = join(root, file);
  const before = inspect(path);
  if (!before?.isFile() || before.nlink !== 1 || before.size > 32768) return;
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const after = fstatSync(fd);
    if (!after.isFile() || after.nlink !== 1 || after.dev !== before.dev ||
        after.ino !== before.ino || after.size !== before.size) return;
    const data = readFileSync(fd);
    if (data.length === after.size && isUtf8(data)) {
      return workbench.scanCodingGuide(basename(file), data.toString('utf8'));
    }
  } finally { closeSync(fd); }
}

// Existing checks cover direct + imported copies. Catch multiple active
// lines within one guide, including a guide imported by a single client.
export function duplicateRules(args) {
  const findings = [];
  try {
    const { values: v, tokens } = parseArgs({ args, tokens: true, options: {
      check: { type: 'boolean' }, local: { type: 'boolean' },
      agent: { type: 'string', default: 'all' }, target: { type: 'string', default: '.' },
    } });
    if (!v.check || !v.target.trim() || !Object.hasOwn(targets, v.agent) ||
        (v.local && !['codex', 'claude', 'both'].includes(v.agent)) ||
        tokens.some(t => t.kind !== 'option') || tokens.length !== new Set(tokens.map(t => t.name)).size) return [];
    const root = resolve(v.target);
    for (let dir = root; ; dir = dirname(dir)) {
      if (!inspect(dir)?.isDirectory()) return [];
      if (dir === dirname(dir)) break;
    }
    const files = new Set(targets[v.agent]);
    for (const file of files) {
      const guide = scan(root, file);
      if (guide?.imports?.length) files.add(shared);
      const lines = guide?.copies;
      if (lines?.length > 1) {
        const positions = lines.slice(0, 5).join(', ') + (lines.length > 5 ? ', …' : '');
        findings.push(file + ' has ' + lines.length + ' active APE rules on lines ' + positions + '.');
      }
    }
  } catch { /* Leave all invalid input and file errors to the installer. */ }
  return findings;
}
