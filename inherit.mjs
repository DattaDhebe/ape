import { isUtf8 } from 'node:buffer';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const rule = readFileSync(new URL('./profiles/coding.md', import.meta.url), 'utf8').trim();
const receipt = '.agent-prompt-engineer.json';
const shared = 'AGENTS.md';
const claude = 'CLAUDE.md';
const limit = 32768;
const inspect = path => lstatSync(path, { throwIfNoEntry: false });

// Inspect only known names inside the nearest ordinary Git checkout. No Git
// commands, arbitrary imports, paths from receipts or access to user settings.
function route(dir) {
  if (process.env.GIT_DIR || process.env.GIT_WORK_TREE) return [];
  for (let p = dir; ; p = dirname(p)) {
    if (!inspect(p)?.isDirectory()) return [];
    if (dirname(p) === p) break;
  }
  const parts = [];
  for (let p = dir; parts.length < 32; p = dirname(p)) {
    if (dirname(p) === p) return [];
    parts.unshift(p);
    const git = join(p, '.git');
    const entry = inspect(git);
    if (entry) {
      if (!entry.isDirectory() || !inspect(join(git, 'HEAD'))?.isFile() ||
          !inspect(join(git, 'objects'))?.isDirectory()) return [];
      return parts;
    }
  }
  return [];
}

function guide(dir, file) {
  const path = join(dir, file);
  const before = inspect(path);
  if (!before) return null;
  if (!before.isFile() || before.nlink !== 1 || before.size > limit) throw new Error();
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size !== before.size ||
        stat.dev !== before.dev || stat.ino !== before.ino) throw new Error();
    const bytes = readFileSync(fd);
    if (bytes.length !== stat.size || !isUtf8(bytes)) throw new Error();
    const text = bytes.toString('utf8');
    if (text.indexOf('\uFEFF', 1) !== -1 ||
        /[\0-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u2028\u2029\u202a-\u202e\u2066-\u2069]|\r(?!\n)/.test(text)) {
      throw new Error();
    }
    return text;
  } finally { closeSync(fd); }
}

const normal = text => (text ?? '').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n').trimEnd();
const complex = text => /<!--|-->|\x60{3}|~{3}/.test(text);
function managed(dir, file, text, only = false) {
  if (!text) return false;
  const raw = guide(dir, receipt);
  const record = JSON.parse(raw);
  const entry = record?.files?.[file];
  if (!entry || record.version !== 1 || typeof record.madeGithub !== 'boolean' ||
      (only && (record.madeGithub || Object.keys(record.files).length !== 1)) ||
      raw !== JSON.stringify({ version: 1, madeGithub: record.madeGithub, files: record.files }, null, 2) + '\n') return false;
  const n = entry.bytes;
  if (n !== null && (!Number.isSafeInteger(n) || n < 0 || n >= Buffer.byteLength(text))) return false;
  if (JSON.stringify(entry) !== JSON.stringify({ bytes: n, sha256: createHash('sha256').update(text).digest('hex') })) return false;
  const prefix = Buffer.from(text).subarray(0, n ?? 0).toString('utf8');
  const eol = prefix.includes('\r\n') ? '\r\n' : '\n';
  const gap = !prefix || prefix === '\uFEFF' ? '' : prefix.endsWith('\n') ? eol : eol + eol;
  return prefix + gap + rule + eol === text;
}

function installed(root, file, text) {
  const body = normal(text);
  if (body === rule) return true;
  if (!body.endsWith('\n\n' + rule) || body.split(rule).length !== 2 || complex(body) || body.includes('@')) return false;
  return managed(root, file, text);
}

// A root import that works when launched at the root may be absent from
// a session in a child. Require a direct rule for each client separately.
// An undo always goes through the normal installer for the target alone.
function inherits(dirs, agent) {
  const codex = agent === 'codex';
  const file = codex ? shared : claude;
  const blockers = codex ? ['AGENTS.override.md', '.codex'] : ['.claude', 'CLAUDE.local.md'];
  let bytes = 0;
  try {
    for (const dir of dirs) {
      if (blockers.some(name => inspect(join(dir, name)))) return false;
      const text = guide(dir, file);
      bytes += Buffer.byteLength(text ?? '');
      if (bytes > limit) return false;
      if (dir === dirs[0]) {
        if (!installed(dir, file, text)) return false;
      } else if (text && (complex(text) || text.includes(rule) || !codex && text.includes('@'))) {
        return false;
      }
    }
    return true;
  } catch { return false; }
}

export const help = 'In a trusted Git subfolder, --agent codex, claude or both can reuse a verified root rule.\n' +
  'Add --local to one of those choices to keep a separate setup in this directory.';

export function planSetup(args) {
  const original = { args };
  let parsed;
  try {
    parsed = parseArgs({ args, tokens: true, options: {
      target: { type: 'string' }, agent: { type: 'string' }, local: { type: 'boolean' },
      'dry-run': { type: 'boolean' }, check: { type: 'boolean' }, yes: { type: 'boolean' },
      undo: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
    } });
  } catch { return original; }
  const { tokens, values: v } = parsed;
  if (tokens.some(t => t.kind !== 'option') || tokens.length !== new Set(tokens.map(t => t.name)).size) return original;
  const options = args.filter(arg => arg !== '--local');
  if (v.help) return { args: options, help: true };
  if (!['codex', 'claude', 'both'].includes(v.agent)) return original;
  if (v.local) return { args: options };
  if (v.undo || (v.target !== undefined && !v.target.trim()) ||
      [v.check, v.yes, v['dry-run']].filter(Boolean).length > 1) return original;

  try {
    const dirs = route(resolve(v.target ?? '.'));
    if (dirs.length < 2) return original;
    const clients = v.agent === 'both' ? ['codex', 'claude'] : [v.agent];
    const reused = clients.filter(client => inherits(dirs, client));
    if (!reused.length) return original;
    if (reused.length === clients.length) {
      // A previous partial setup can manage only the opposite client.
      // Never silently skip the installer's other local receipt checks.
      const child = dirs.at(-1);
      if (inspect(join(child, receipt))) {
        const other = v.agent === 'codex' ? claude : shared;
        if (v.agent === 'both' || !managed(child, other, guide(child, other), true)) return original;
      }
      return { reused, args: null };
    }
    // Delegate any missing client, including its existing receipt checks,
    // to the normal installer. Never let a path named "both" change.
    const remaining = clients.find(client => !reused.includes(client));
    const { index, inlineValue } = tokens.find(t => t.name === 'agent');
    const local = [...args];
    if (inlineValue) local[index] = '--agent=' + remaining;
    else local[index + 1] = remaining;
    return { reused, args: local };
  } catch { return original; }
}
