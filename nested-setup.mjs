import { isUtf8 } from 'node:buffer';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, opendirSync, openSync, readFileSync, readSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import workbench from './docs/workbench.js';
import { planSetup } from './inherit.mjs';

const limit = 32768;
const rule = readFileSync(new URL('./profiles/coding.md', import.meta.url), 'utf8').trim();
const inspect = path => lstatSync(path, { throwIfNoEntry: false });
const override = 'AGENTS.override.md';
const receipt = '.agent-prompt-engineer.json';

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
function readPrefix(path) {
  const before = inspect(path);
  if (!before) return { text: '', complete: true };
  if (!before.isFile() || before.nlink !== 1) throw new Error();
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const after = fstatSync(fd);
    if (!after.isFile() || after.nlink !== 1 || after.dev !== before.dev ||
        after.ino !== before.ino || after.size !== before.size) throw new Error();
    const bytes = Buffer.alloc(Math.min(limit, after.size));
    if (readSync(fd, bytes) !== bytes.length || !isUtf8(bytes)) throw new Error();
    return { text: bytes.toString('utf8'), complete: bytes.length === after.size };
  } finally { closeSync(fd); }
}

// Share bounded reads and scans between inheritance and its warnings.
// A fresh setup or --check always sees the current files.
function guideReader() {
  const cache = new Map();
  return (dir, file, requireComplete = false) => {
    const path = join(dir, file);
    if (!cache.has(path)) {
      const entry = readPrefix(path);
      entry.scan = workbench.scanCodingGuide(file, entry.text);
      cache.set(path, entry);
    }
    const entry = cache.get(path);
    if (requireComplete && (!entry.complete || entry.scan.error)) throw new Error();
    return entry;
  };
}

// inherit.mjs is pinned by the installed-policy study. Match its proof for
// an appended rule here without changing the bytes used by that study.
function managed(dir, file, text, only = false) {
  const { text: raw, complete } = readPrefix(join(dir, receipt));
  if (!complete) return false;
  const { version, madeGithub, files } = JSON.parse(raw);
  const note = files?.[file];
  if (!note || version !== 1 || typeof madeGithub !== 'boolean' ||
      (only && (madeGithub || Object.keys(files).length !== 1)) ||
      raw !== JSON.stringify({ version, madeGithub, files }, null, 2) + '\n') return false;
  const n = note.bytes;
  if (n !== null && (!Number.isSafeInteger(n) || n < 0 || n >= Buffer.byteLength(text))) return false;
  const sha256 = createHash('sha256').update(text).digest('hex');
  if (JSON.stringify(note) !== JSON.stringify({ bytes: n, sha256 })) return false;
  const prefix = Buffer.from(text).subarray(0, n ?? 0).toString('utf8');
  if (prefix.endsWith('\r')) return false;
  const eol = prefix.includes('\r\n') ? '\r\n' : '\n';
  const gap = !prefix || prefix === '\uFEFF' ? '' : prefix.endsWith('\n') ? eol : eol + eol;
  return prefix + gap + rule + eol === text && { prefix, files, madeGithub };
}

// Inspect at most two entries in the settings directory. Never enter
// skills/ or read any skill. Unknown entries or links keep setup local.
function skillsOnly(path, before) {
  if (!before.isDirectory()) return false;
  const dir = opendirSync(path, { bufferSize: 1 });
  try {
    const entry = dir.readSync();
    if (entry?.name !== 'skills' || !entry.isDirectory() || dir.readSync()) return false;
    const skills = inspect(join(path, 'skills'));
    const after = inspect(path);
    return skills?.isDirectory() && after?.isDirectory() &&
      before.dev === after.dev && before.ino === after.ino && before.ctimeMs === after.ctimeMs;
  } finally { dir.closeSync(); }
}

// The pinned installer already covers ordinary root inheritance. Extend
// it only for a skill-only directory or a direct rule below the Git root.
// The budget and settings apply to the whole path, even above the copy.
function parentRule(target, dirs, client, read, previewUndo = false) {
  const codex = client === 'codex';
  const file = codex ? 'AGENTS.md' : 'CLAUDE.md';
  const blocker = codex ? override : 'CLAUDE.local.md';
  let source, skills = false, bytes = 0;
  try {
    for (const dir of [target, ...dirs]) {
      if (inspect(join(dir, blocker))) return false;
      const settings = join(dir, codex ? '.codex' : '.claude');
      const entry = inspect(settings);
      if (entry) {
        if (!skillsOnly(settings, entry)) return false;
        skills = true;
      }
      const { text } = read(dir, file, true);
      bytes += Buffer.byteLength(text);
      if (bytes > limit || /<!--|-->|\x60{3}|~{3}|@/.test(text)) return false;
      if (!text.includes(rule)) continue;
      if (dir === target || source || text.split(rule).length !== 2) return false;
      const body = text.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n').trimEnd();
      if (body !== rule && !managed(dir, file, text)) return false;
      source = dir;
    }
    return !!source && (previewUndo || source !== dirs.at(-1) || skills);
  } catch { return false; }
}

// An undo affects the entire receipt. Suggest only a preview, and only
// when every selected guide is managed and would inherit after restoring
// its exact prefix. Do not suggest removing a shared guide used by imports.
function canPreviewUndo(target, dirs, agent, read) {
  const clients = agent === 'both' ? ['codex', 'claude'] : [agent];
  try {
    if (!inspect(join(target, receipt)) || inspect(join(target, 'GEMINI.md'))) return false;
    if (agent === 'codex') {
      if (inspect(join(target, 'CLAUDE.md')) || inspect(join(target, 'CLAUDE.local.md'))) return false;
      const path = join(target, '.claude');
      const entry = inspect(path);
      if (entry && !skillsOnly(path, entry)) return false;
    }
    return clients.every(client => {
      const file = client === 'codex' ? 'AGENTS.md' : 'CLAUDE.md';
      const saved = managed(target, file, read(target, file, true).text);
      if (!saved || saved.madeGithub || Object.keys(saved.files).length !== clients.length) return false;
      const restored = (dir, name) => dir === target ? { text: saved.prefix } : read(dir, name, true);
      return parentRule(target, dirs, client, restored, true);
    });
  } catch { return false; }
}

function parentPlan(args, tokens, agent, target, dirs, rootClients, read) {
  const clients = agent === 'both' ? ['codex', 'claude'] : [agent];
  const reused = clients.filter(c => rootClients.includes(c) || parentRule(target, dirs, c, read));
  if (reused.length === rootClients.length) return;
  if (reused.length === clients.length) {
    // Never skip a local receipt check, including a prior partial setup.
    if (inspect(join(target, receipt))) {
      const other = agent === 'codex' ? 'CLAUDE.md' : 'AGENTS.md';
      if (agent === 'both' || !managed(target, other, read(target, other, true).text, true)) return;
    }
    return { reused, args: null };
  }
  const remaining = clients.find(c => !reused.includes(c));
  const { index, inlineValue } = tokens.find(t => t.name === 'agent');
  const local = [...args];
  if (inlineValue) local[index] = '--agent=' + remaining;
  else local[index + 1] = remaining;
  return { reused, args: local };
}

// Preserve CRLF, BOM and UTF-8 byte offsets. The final line ending can
// fall outside the budget without losing any part of the instruction.
function endOfRule({ text, scan: { copies } }, check) {
  if (!copies) return;
  if (copies.length) return Buffer.byteLength(text.split('\n').slice(0, copies[0]).join('\n').trimEnd());
  if (check) return;
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const gap = !text || text === '\uFEFF' ? '' : text.endsWith('\n') ? eol : eol + eol;
  return Buffer.byteLength(text + gap + rule);
}

function ancestorInfo(dirs, codex, read) {
  let bytes = 0, active = false;
  for (const dir of dirs) {
    const file = codex ? (inspect(join(dir, override)) ? override : 'AGENTS.md') : 'CLAUDE.md';
    const { text, scan } = read(dir, file);
    if (!text.trim() && !text.includes('\uFEFF')) continue;
    bytes += Buffer.byteLength(text);
    if (scan.copies?.length) active = true;
  }
  return { bytes, active };
}

export function setupPlan(args) {
  const findings = [];
  const result = { findings };
  try {
    const { values: v, tokens } = parseArgs({ args, tokens: true, options: {
      target: { type: 'string', default: '.' }, agent: { type: 'string', default: 'all' },
      local: { type: 'boolean' }, check: { type: 'boolean' }, yes: { type: 'boolean' },
      'dry-run': { type: 'boolean' },
    } });
    if (!v.target.trim() || !['all', 'codex', 'claude', 'both'].includes(v.agent) ||
        (v.agent === 'all' && v.local) || [v.check, v.yes, v['dry-run']].filter(Boolean).length > 1 ||
        tokens.some(t => t.kind !== 'option') || tokens.length !== new Set(tokens.map(t => t.name)).size) return result;
    const target = resolve(v.target);
    for (let dir = target; ; dir = dirname(dir)) {
      if (!inspect(dir)?.isDirectory()) return result;
      if (dir === dirname(dir)) break;
    }
    if (v.agent !== 'claude' && inspect(join(target, override))) {
      findings.push({ block: true, message: 'Codex can skip AGENTS.md even when AGENTS.override.md is empty. Review the override before setup.' });
      return result;
    }
    const dirs = parents(target);
    if (!dirs.length) return result;
    const read = guideReader();
    const rootClients = planSetup(args).reused ?? [];
    if (!v.local && v.agent !== 'all') {
      result.parent = parentPlan(args, tokens, v.agent, target, dirs, rootClients, read);
    }
    const reused = result.parent?.reused ?? rootClients;
    const duplicates = [];
    if (v.agent !== 'claude' && !reused.includes('codex')) {
      const { bytes, active } = ancestorInfo(dirs, true, read);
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
    if (v.agent !== 'codex' && !reused.includes('claude') && ancestorInfo(dirs, false, read).active) {
      duplicates.push('Claude Code');
    }
    if (duplicates.length) {
      const preview = v.check && !v.local && v.agent !== 'all' && canPreviewUndo(target, dirs, v.agent, read);
      const next = preview ?
        'The recorded local rules duplicate verified parent rules. To preview restoring the original guides, ' +
        'replace --check with --undo --dry-run. Check other clients before applying.' :
        v.agent === 'all' ? 'If you only need Codex and Claude Code, preview setup --agent both --dry-run from this folder.' :
          'Check the active instructions in a fresh session.';
      findings.push({ message: 'An ancestor already has an APE rule for ' + duplicates.join(' and ') +
        '. ' + (preview ? '' : 'Local setup may duplicate it. ') + next });
    }
  } catch { /* Leave unsupported options, ambiguous paths and file errors to the installer. */ }
  return result;
}

export const setupFindings = args => setupPlan(args).findings;
