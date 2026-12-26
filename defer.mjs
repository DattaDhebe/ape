import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { isUtf8 } from 'node:buffer';
import {
  closeSync, constants, fstatSync, ftruncateSync, lstatSync, openSync, readFileSync,
  readdirSync, unlinkSync, writeFileSync, writeSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { inventory, deferGuide, restoreGuide } from './docs/defer/guide.mjs';

const rule = readFileSync(new URL('./profiles/coding.md', import.meta.url), 'utf8').trim();
const receipt = '.ape-defer.json';
const setup = '.agent-prompt-engineer.json';
const agents = {
  codex: ['AGENTS.md'], agents: ['AGENTS.md'], claude: ['CLAUDE.md'],
  both: ['AGENTS.md', 'CLAUDE.md'], gemini: ['GEMINI.md'],
};
const usage = `Usage: ape defer [--agent codex|agents|claude|both|gemini] [--target DIR]
       ape defer [same options] --sections 2,3 [--apply ID]
       ape defer --check [--target DIR]
       ape defer --undo [--target DIR] [--yes]

List ## sections in a trusted Git root. Default agent is both.
Preview only optional background. Required rules must stay in the guide.
Review the lines and files, then repeat the preview with its --apply ID.
The agent decides when to open a reference. It can miss facts or spend more.
Use --undo --yes before editing any managed guides or references.`;

class GuideError extends Error {}
const stop = message => { throw new GuideError(message); };
const inspect = path => lstatSync(path, { throwIfNoEntry: false });
const hash = text => createHash('sha256').update(text).digest('hex');

function installed(args) {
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

const append = text => {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  return text + (text.endsWith('\n') ? eol : eol + eol) + rule + eol;
};
function bodyAt(text, bytes) {
  if (!Number.isSafeInteger(bytes) || bytes < 1 || bytes >= Buffer.byteLength(text)) stop('Invalid guide receipt.');
  const body = Buffer.from(text).subarray(0, bytes).toString();
  if (append(body) !== text) stop('Changed guide or coding rule. Review before continuing.');
  return body;
}
function decode(raw) {
  try { return JSON.parse(raw); } catch { stop('Unreadable guide receipt.'); }
}
function transform(fn, ...args) {
  try { return fn(...args); } catch (error) { stop(error.message); }
}

// Only the fixed root filenames and validated integers can determine a path.
// The setup receipt, if present, stays intact for use after defer --undo.
function build(root, agent, sections, saved, undo) {
  const guides = agents[agent];
  const names = readdirSync(root);
  function get(name) {
    if (names.some(n => n !== name && n.toLowerCase() === name.toLowerCase())) {
      stop('Check capitalization for ' + name + '.');
    }
    return read(join(root, name));
  }
  if (!undo) {
    const conflicts = ['.ape-scope.json'];
    if (guides.includes('AGENTS.md')) conflicts.push('.codex', 'AGENTS.override.md');
    if (guides.includes('CLAUDE.md')) conflicts.push('.claude', 'CLAUDE.local.md');
    if (guides.includes('GEMINI.md')) conflicts.push('.gemini');
    if (conflicts.some(n => inspect(join(root, n)))) stop('Review existing overrides, settings or scope first.');
    for (const file of ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', 'CLAUDE.local.md']) {
      if (!guides.includes(file) && /@[^\n]*(AGENTS|CLAUDE|GEMINI)\.md/i.test(get(file) ?? '')) {
        stop('Review imports from other guides before moving material.');
      }
    }
  }
  const prior = get(setup);
  if (prior !== null && !saved) {
    const verify = spawnSync(process.execPath, [fileURLToPath(new URL('./entry.mjs', import.meta.url)),
      'setup', '--undo', '--dry-run'], { cwd: root, stdio: 'ignore', timeout: 10000, windowsHide: true });
    if (verify.status !== 0) stop('Review the previous setup before moving sections.');
  }
  const managed = prior === null ? {} : decode(prior)?.files;
  const files = {}, roots = [], notes = [], references = [];
  if (saved) {
    for (const n of sections) {
      const name = 'ape-ref-' + n + '.md';
      files[name] = get(name);
      if (!files[name] || saved.references?.[name] !== hash(files[name])) stop('Missing or changed ' + name + '.');
    }
  }
  for (const name of guides) {
    const text = get(name);
    if (text === null) stop('Missing ' + name + '. Select --agent for an existing guide.');
    const note = saved?.guides?.[name];
    if (saved && note?.active !== hash(text)) stop('Changed guide or receipt for ' + name + '.');
    const installed = managed?.[name];
    let body, from;
    if (saved) {
      body = transform(restoreGuide, bodyAt(text, note.bytes), files);
      from = installed ? append(body) : body;
    } else {
      from = text;
      body = installed ? bodyAt(from, installed.bytes) : from;
    }
    if (installed && (installed.bytes !== Buffer.byteLength(body) || installed.sha256 !== hash(from))) {
      stop('Previous setup changed in ' + name + '.');
    }
    if (body.replace(/\s+/g, ' ').includes(rule)) stop('Review the existing coding rule in ' + name + '.');
    const list = transform(inventory, body);
    notes.push({ name, list: sections ? list.filter(t => sections.includes(t.number)) : list });
    if (!sections) continue;
    const plan = transform(deferGuide, body, sections);
    for (const [key, value] of Object.entries(plan.files)) {
      if (Object.hasOwn(files, key) && files[key] !== value) stop('Both guides need identical selected sections.');
      files[key] = value;
    }
    const to = append(plan.root);
    if (Buffer.byteLength(to) >= Buffer.byteLength(from)) stop('No guide byte reduction in ' + name + '. Keep the original.');
    if (saved && to !== text) stop('Installed guide does not match the plan.');
    roots.push({ name, path: join(root, name), from, to, bytes: Buffer.byteLength(plan.root) });
  }
  if (!sections) return { notes };
  for (const [name, to] of Object.entries(files)) {
    if (get(name) !== (saved ? to : null)) stop('Reference collision or changed file at ' + name + '.');
    references.push({ name, path: join(root, name), from: null, to });
  }
  if (!undo) {
    const git = spawnSync('git', ['-c', 'core.fsmonitor=false', 'check-ignore', '--no-index', '--',
      ...guides, ...Object.keys(files), receipt], { cwd: root, windowsHide: true, stdio: 'ignore', timeout: 5000 });
    if (git.status !== 1) stop('Check Git availability and ignore rules. Guides, references and receipt must be visible.');
  }
  const record = JSON.stringify({
    version: 1, agent, sections, prior: prior === null ? null : hash(prior),
    guides: Object.fromEntries(roots.map(r => [r.name, { original: hash(r.from), active: hash(r.to), bytes: r.bytes }])),
    references: Object.fromEntries(references.map(r => [r.name, hash(r.to)])),
  }, null, 2) + '\n';
  return { notes, roots, references, record };
}

function run(args) {
  let parsed;
  try {
    const str = { type: 'string' }, bool = { type: 'boolean' };
    parsed = parseArgs({ args, tokens: true, options: {
      agent: str, target: str, sections: str, apply: str, check: bool, undo: bool, yes: bool,
      help: { ...bool, short: 'h' },
    } });
  } catch { stop(usage); }
  const { values: v, tokens } = parsed;
  if (v.help) return console.log(usage);
  if (tokens.some(t => t.kind !== 'option') || new Set(tokens.map(t => t.name)).size !== tokens.length ||
      v.target !== undefined && !v.target.trim() || v.yes && !v.undo || v.undo && v.check ||
      (v.check || v.undo) && (v.sections !== undefined || v.apply !== undefined) ||
      v.apply !== undefined && (!v.sections || !/^[0-9a-f]{64}$/.test(v.apply))) stop(usage);
  const root = rootAt(v.target ?? '.');
  const path = join(root, receipt);
  if (readdirSync(root).some(n => n.toLowerCase() === receipt && n !== receipt)) stop('Check receipt capitalization.');
  const raw = read(path);
  if ((raw !== null) !== Boolean(v.check || v.undo)) {
    stop(raw !== null ? 'Already installed. Use ape defer --check or --undo.' : 'No deferred guide recorded here.');
  }
  const saved = raw === null ? null : decode(raw);
  const agent = v.agent ?? saved?.agent ?? 'both';
  if (typeof agent !== 'string' || !Object.hasOwn(agents, agent)) stop(usage);
  let sections;
  if (v.sections !== undefined) {
    if (!/^[1-9]\d{0,3}(?:,[1-9]\d{0,3}){0,15}$/.test(v.sections)) stop(usage);
    sections = v.sections.split(',').map(Number).sort((a, b) => a - b);
  }
  if (raw !== null) {
    sections = saved?.sections;
    if (saved?.agent !== agent || !Array.isArray(sections) || !sections.length || sections.length > 16 ||
        sections.some((n, i) => !Number.isInteger(n) || n <= (sections[i - 1] ?? 0) || n > 9999)) {
      stop('Invalid receipt or selected agent.');
    }
  }
  const preview = () => build(root, agent, sections, saved, v.undo);
  const { notes, roots, references, record } = preview();
  if (saved && record !== raw) stop('Receipt, setup or guide changed. Review before continuing.');
  if (v.check) return console.log('Verified deferred guides and references for ' + agent + '. Check activation in a fresh session.');
  if (!v.undo) for (const { name, list } of notes) {
    console.log(name);
    for (const s of list) console.log(s.number + '.', 'lines', s.start + '-' + s.end, s.bytes, 'bytes', s.title);
  }
  if (!sections) return console.log('Keep all required rules. Preview only optional sections with --sections 2,3.');
  for (const r of roots) {
    console.log(r.name, Buffer.byteLength(r.from), 'to', Buffer.byteLength(r.to), 'active bytes including the coding rule');
  }
  for (const r of references) console.log(v.undo ? 'Remove' : 'Create', r.name, Buffer.byteLength(r.to), 'bytes');
  if (v.undo) {
    if (!v.yes) return console.log('Preview only. Restore original guides and remove ' + receipt + ' with --undo --yes.');
  } else {
    const id = hash(root + '\0' + record);
    if (v.apply === undefined) {
      console.log('Keep one coding rule\n' + rule);
      console.log('Create', receipt + '. Check the diff for private data before sharing.');
      console.log('The agent may skip a reference or pay more to read it. Keep required rules in the guide.');
      return console.log('Preview only. Review the lines above, then repeat this command with --apply ' + id);
    }
    if (v.apply !== id) stop('Plan changed or approval ID does not match. Preview again.');
  }
  if (preview().record !== record || read(path) !== raw) stop('The plan changed before writing.');
  const changes = [...references, ...roots];
  apply([...(v.undo ? changes.reverse().map(reverse) : changes), { path, from: raw, to: v.undo ? null : record }]);
  console.log(v.undo ? 'Restored prior guides.' : 'Installed. Run ape defer --check and start a fresh session.');
}

export function handle(command, args) {
  try {
    if (command === 'defer') run(args);
    else if (!args.some(a => ['--help', '-h', '--print'].includes(a)) && installed(args)) {
      stop('This project uses deferred references. Run ape defer --check or ape defer --undo at the Git root first.');
    } else return false;
  } catch (error) {
    console.error(error instanceof GuideError ? error.message : 'Unable to process guides. Review file access and repository state.');
    process.exitCode = 1;
  }
  return true;
}
