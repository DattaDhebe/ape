import { isUtf8 } from 'node:buffer';
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, readSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import workbench from './docs/workbench.js';
import { planSetup } from './inherit.mjs';

const limit = 32768;
const rule = readFileSync(new URL('./profiles/coding.md', import.meta.url), 'utf8').trim();
const inspect = path => lstatSync(path, { throwIfNoEntry: false });
const override = 'AGENTS.override.md';

// Use the same checkout boundary as inheritance. Restrict this advisory
// scan to fixed names and never follow Git metadata files or imports.
function parents(target) {
  if (process.env.GIT_DIR || process.env.GIT_WORK_TREE) return [];
  const dirs = [];
  for (let dir = target; dirs.length < 32 && dir !== dirname(dir); dir = dirname(dir)) {
    const git = join(dir, '.git');
    const entry = inspect(git);
    if (entry) return entry.isDirectory() && inspect(join(git, 'HEAD'))?.isFile() &&
      inspect(join(git, 'objects'))?.isDirectory() ? dirs : [];
    dirs.push(dirname(dir));
  }
  return [];
}

// Bounded reads even for a large ancestor. Do not inspect links, special
// files, invalid text or files replaced while opening the guide.
function read(dir, file) {
  const path = join(dir, file);
  const before = inspect(path);
  if (!before) return '';
  if (!before.isFile() || before.nlink !== 1) throw new Error();
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const after = fstatSync(fd);
    if (!after.isFile() || after.nlink !== 1 || after.dev !== before.dev ||
        after.ino !== before.ino || after.size !== before.size) throw new Error();
    const bytes = Buffer.alloc(Math.min(limit, after.size));
    if (readSync(fd, bytes) !== bytes.length || !isUtf8(bytes)) throw new Error();
    return bytes.toString('utf8');
  } finally { closeSync(fd); }
}

// Preserve CRLF, BOM and UTF-8 byte offsets. The final line ending can
// fall outside the budget without losing any part of the instruction.
function endOfRule(text, check) {
  const { copies } = workbench.scanCodingGuide('AGENTS.md', text);
  if (!copies) return;
  if (copies.length) return Buffer.byteLength(text.split('\n').slice(0, copies[0]).join('\n').trimEnd());
  if (check) return;
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const gap = !text || text === '\uFEFF' ? '' : text.endsWith('\n') ? eol : eol + eol;
  return Buffer.byteLength(text + gap + rule);
}

function ancestorInfo(dirs, codex) {
  let bytes = 0, active = false;
  for (const dir of dirs) {
    const file = codex ? (inspect(join(dir, override)) ? override : 'AGENTS.md') : 'CLAUDE.md';
    const text = read(dir, file);
    if (!text.trim() && !text.includes('\uFEFF')) continue;
    bytes += Buffer.byteLength(text);
    if (workbench.scanCodingGuide(file, text).copies?.length) active = true;
  }
  return { bytes, active };
}

export function setupFindings(args) {
  const findings = [];
  try {
    const { values: v, tokens } = parseArgs({ args, tokens: true, options: {
      target: { type: 'string', default: '.' }, agent: { type: 'string', default: 'all' },
      local: { type: 'boolean' }, check: { type: 'boolean' }, yes: { type: 'boolean' },
      'dry-run': { type: 'boolean' },
    } });
    if (!v.target.trim() || !['all', 'codex', 'claude', 'both'].includes(v.agent) ||
        (v.agent === 'all' && v.local) || [v.check, v.yes, v['dry-run']].filter(Boolean).length > 1 ||
        tokens.some(t => t.kind !== 'option') || tokens.length !== new Set(tokens.map(t => t.name)).size) return [];
    const target = resolve(v.target);
    for (let dir = target; ; dir = dirname(dir)) {
      if (!inspect(dir)?.isDirectory()) return [];
      if (dir === dirname(dir)) break;
    }
    if (v.agent !== 'claude' && inspect(join(target, override))) {
      return [{ block: true, message: 'Codex can skip AGENTS.md even when AGENTS.override.md is empty. Review the override before setup.' }];
    }
    const dirs = parents(target);
    if (!dirs.length) return [];
    const reused = planSetup(args).reused ?? [];
    const duplicates = [];
    if (v.agent !== 'claude' && !reused.includes('codex')) {
      const { bytes, active } = ancestorInfo(dirs, true);
      if (active) duplicates.push('Codex');
      const end = endOfRule(read(target, 'AGENTS.md'), v.check);
      if (end && bytes + end > limit) {
        findings.push({ block: !v.local, message:
          'The local APE rule ends beyond the default 32 KiB Codex project limit across folders. ' +
          'Review ancestor instructions or set up at the Git root. ' +
          (v.local ? 'The local file check cannot confirm activation.' :
            'For a separate setup use --agent codex or --agent both with --local.') });
      }
    }
    if (v.agent !== 'codex' && !reused.includes('claude') && ancestorInfo(dirs, false).active) {
      duplicates.push('Claude Code');
    }
    if (duplicates.length) findings.push({ message:
      'An ancestor already has an APE rule for ' + duplicates.join(' and ') + '. Local setup may duplicate it. ' +
      (v.agent === 'all' ? 'If you only need Codex and Claude Code, preview setup --agent both --dry-run from this folder.' :
        'Check the active instructions in a fresh session.') });
  } catch { /* Leave unsupported options, ambiguous paths and file errors to the installer. */ }
  return findings;
}
