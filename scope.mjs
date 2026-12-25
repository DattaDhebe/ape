#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { isUtf8 } from 'node:buffer';
import {
  closeSync, constants, fstatSync, ftruncateSync, lstatSync, openSync, readFileSync,
  readdirSync, realpathSync, unlinkSync, writeFileSync, writeSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { folderGuide, rebuildGuide } from './profiles/folder-guide.mjs';

const rule = readFileSync(new URL('./profiles/coding.md', import.meta.url), 'utf8').trim();
const receipt = '.ape-scope.json';
const agents = { codex: ['AGENTS.md'], claude: ['CLAUDE.md'], both: ['AGENTS.md', 'CLAUDE.md'] };
const usage = `Usage: ape scope [--agent codex|claude|both] [--target DIR] [--dry-run | --yes | --check]
       ape scope --undo [--target DIR] [--dry-run | --yes]

Experimental setup for a trusted Git root. Preview is the default.
Mark optional background between ## Optional reference (./packages/shop)
and ## End optional reference on separate lines in the existing root guide.
The folder must exist with no local guide. Keep required rules at the root.
Review all moves before --yes. Start a fresh session in the relevant folder.
Use --check to check files and --undo --yes to restore an unchanged setup.`;

class ScopeError extends Error {}
const stop = message => { throw new ScopeError(message); };
const inspect = path => lstatSync(path, { throwIfNoEntry: false });
const hash = text => createHash('sha256').update(text).digest('hex');

// A normal setup receipt or a second rule in a child would prevent undo.
// Leave setup --undo available for recovery from older clients.
export function withinScope(args) {
  const { values } = parseArgs({ args, strict: false, options: {
    target: { type: 'string' }, agent: { type: 'string' },
  } });
  if (typeof values.target !== 'undefined' && typeof values.target !== 'string') return false;
  const target = resolve(values.target ?? '.');
  for (let dir = target; ; dir = dirname(dir)) {
    if (!inspect(dir)?.isDirectory()) return false;
    if (dir === dirname(dir)) break;
  }
  for (let dir = target; ; dir = dirname(dir)) {
    if (inspect(join(dir, receipt))) return true;
    if (dir === dirname(dir) || inspect(join(dir, '.git'))) return false;
  }
}

function directory(path) {
  if (!inspect(path)?.isDirectory()) stop('Expected existing folders without links.');
}

function rootAt(target) {
  const root = resolve(target);
  for (let p = root; ; p = dirname(p)) {
    directory(p);
    if (dirname(p) === p) break;
  }
  const git = join(root, '.git');
  if (process.env.GIT_DIR || process.env.GIT_WORK_TREE || !inspect(git)?.isDirectory() ||
      !inspect(join(git, 'HEAD'))?.isFile() || !inspect(join(git, 'objects'))?.isDirectory()) {
    stop('Start in an ordinary Git root without worktree overrides.');
  }
  return root;
}

// Only follow literal folder names validated by the guide parser.
// Never traverse a nested Git checkout or follow a path from the receipt.
function destination(root, file, path = '', undo = false) {
  let dir = root;
  const names = file === 'AGENTS.md' ? ['AGENTS.override.md', '.codex'] : ['.claude', 'CLAUDE.local.md'];
  function conflicts() {
    if (undo) return;
    if ([...names, '.agent-prompt-engineer.json'].some(n => inspect(join(dir, n)))) {
      stop('Review existing setup, overrides and agent settings before scoping.');
    }
  }
  conflicts();
  if (path) for (const part of path.split('/')) {
    if (!undo && dir !== root && inspect(join(dir, file))) stop('An intermediate guide could change which rules apply.');
    if (!readdirSync(dir).includes(part)) stop('Each marked folder must exist with matching capitalization.');
    dir = join(dir, part);
    directory(dir);
    if (inspect(join(dir, '.git')) || inspect(join(dir, receipt))) stop('Cannot cross a nested checkout or scope.');
    conflicts();
  }
  return join(dir, file);
}

function read(path) {
  const prior = inspect(path);
  if (!prior) return null;
  if (!prior.isFile() || prior.nlink !== 1 || prior.size > 32768) stop('Use ordinary, unlinked files up to 32 KiB.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 1 || stat.ino !== prior.ino || stat.dev !== prior.dev ||
        stat.size !== prior.size) stop('A file changed during inspection.');
    const data = readFileSync(fd);
    if (stat.size !== data.length || !isUtf8(data)) stop('Expected stable UTF-8 files.');
    return data.toString('utf8');
  } finally { closeSync(fd); }
}

function build(root, agent, saved, undo = false) {
  const roots = [], children = [], files = [];
  if (!undo) {
    for (const name of ['AGENTS.md', 'CLAUDE.md', 'CLAUDE.local.md', 'GEMINI.md']) {
      if (agents[agent].includes(name)) continue;
      const text = read(join(root, name));
      if (text && /@[^\r\n]*(?:AGENTS|CLAUDE)\.md/i.test(text)) {
        stop('Review imports from other project guides before moving reference material.');
      }
    }
  }
  for (const file of agents[agent]) {
    const path = destination(root, file, '', undo);
    const text = read(path);
    if (text === null) stop('Missing root ' + file + '. Select the agent that uses the marked guide.');
    const note = saved?.files?.[files.length];
    if (saved && (note?.file !== file || note.root !== hash(text))) stop('Root guide or receipt changed.');
    let source, plan;
    try {
      source = saved ? rebuildGuide(text, file, rule, folder => read(destination(root, file, folder, undo))) : text;
      plan = folderGuide(source, file, rule);
    } catch (error) {
      if (error instanceof ScopeError) throw error;
      if (error.constructor === Error && !error.code) stop(error.message);
      throw error;
    }
    if (saved && plan.root !== text) stop('The installed guide changed.');
    roots.push({ path, name: file, from: source, to: plan.root });
    const local = [];
    for (const s of plan.sections) {
      const path = destination(root, file, s.path, undo);
      if (read(path) !== (saved ? s.text : null)) {
        stop('A local guide exists or has changed. Leave it intact and review the layout.');
      }
      const name = s.path + '/' + file;
      children.push({ path, name, from: null, to: s.text });
      local.push({ name, hash: hash(s.text) });
    }
    files.push({ file, original: hash(source), root: hash(plan.root), local });
  }
  if (!undo) {
    const names = [...roots, ...children].map(item => item.name);
    const git = spawnSync('git', ['-c', 'core.fsmonitor=false', 'check-ignore', '--no-index', '--', ...names, receipt],
      { cwd: root, windowsHide: true, stdio: 'ignore', timeout: 5000 });
    if (git.status !== 1) stop('Check Git availability and ignore rules. All guides and .ape-scope.json must be visible to Git.');
  }
  const record = JSON.stringify({ version: 1, agent, files }, null, 2) + '\n';
  return { roots, children, record };
}

function replace({ path, from, to }) {
  if (read(path) !== from) stop('A file changed after preview.');
  if (to === null) return unlinkSync(path);
  if (from === null) return writeFileSync(path, to, { flag: 'wx', mode: 0o600 });
  const prior = inspect(path);
  const fd = openSync(path, constants.O_RDWR | (constants.O_NOFOLLOW ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 1 || stat.ino !== prior.ino ||
        stat.dev !== prior.dev || !readFileSync(fd).equals(Buffer.from(from))) stop('The source changed before writing.');
    const rewrite = text => {
      const bytes = Buffer.from(text);
      let written = 0;
      while (written < bytes.length) {
        const n = writeSync(fd, bytes, written, bytes.length - written, written);
        if (!n) stop('Incomplete write.');
        written += n;
      }
      ftruncateSync(fd, bytes.length);
    };
    try { rewrite(to); } catch (error) { rewrite(from); throw error; }
  } finally { closeSync(fd); }
}

const reverse = change => ({ ...change, from: change.to, to: change.from });
function apply(changes) {
  const done = [];
  try {
    for (const change of changes) {
      replace(change);
      done.unshift(reverse(change));
    }
  } catch (error) {
    for (const undo of done) {
      try { replace(undo); }
      catch { stop('Rollback could not finish. Review all guide files and the receipt before continuing.'); }
    }
    throw error;
  }
}

function run(args) {
  let parsed;
  try {
    parsed = parseArgs({ args, tokens: true, options: { agent: { type: 'string' }, target: { type: 'string' },
      'dry-run': { type: 'boolean' }, yes: { type: 'boolean' }, check: { type: 'boolean' },
      undo: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } });
  } catch { stop(usage); }
  const { values: v, tokens } = parsed;
  if (v.help) return console.log(usage);
  if (tokens.some(t => t.kind !== 'option') || new Set(tokens.map(t => t.name)).size !== tokens.length ||
      [v.check, v.yes, v['dry-run']].filter(Boolean).length > 1 || v.check && v.undo ||
      v.target !== undefined && !v.target.trim()) stop(usage);
  const root = rootAt(v.target ?? '.');
  const path = join(root, receipt);
  const raw = read(path);
  let saved, agent = v.agent ?? 'both';
  if (raw !== null) {
    try { saved = JSON.parse(raw); } catch { stop('Invalid scope receipt.'); }
    if (v.agent === undefined) agent = saved?.agent;
    if (agent !== saved?.agent) stop('Select all the agents recorded by this scope.');
  } else if (v.check || v.undo) stop('No scoped setup recorded here.');
  if (typeof agent !== 'string' || !Object.hasOwn(agents, agent)) stop(usage);
  const { roots, children, record } = build(root, agent, saved, v.undo);
  if (saved && raw !== record) stop('A guide or receipt changed. Review the files before continuing.');
  if (saved && !v.undo) return console.log('Verified scoped guides for ' + agent + '. Check activation in a new session.');

  const changes = [...children, ...roots];
  const action = v.undo ? 'Restore' : 'Scope';
  for (const item of changes) {
    const from = Buffer.byteLength(item.from ?? '');
    const to = Buffer.byteLength(item.to);
    console.log(action, item.name, v.undo ? to : from, 'to', v.undo ? from : to, 'bytes');
  }
  if (!v.yes) return console.log('Preview only. Review the optional references and rerun with --yes to apply.');
  const refreshed = build(root, agent, saved, v.undo);
  if (refreshed.record !== record || read(path) !== raw) stop('The plan changed before writing.');
  apply([...(v.undo ? changes.reverse().map(reverse) : changes), { path, from: raw, to: v.undo ? null : record }]);
  console.log(v.undo ? 'Original guides restored.' : 'Scoped guides installed. Verify with --check and start a fresh session.');
}

export function scope(args) {
  try { run(args); }
  catch (error) {
    console.error(error instanceof ScopeError ? error.message : 'Unable to process scope. Review file access and repository state.');
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) scope(process.argv.slice(2));
