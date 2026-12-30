import { createHash } from 'node:crypto';
import { closeSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, rmdirSync,
  unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';

const script = '.ape-sibling.mjs';
const receipt = '.ape-on-demand.json';
const matcher = '^(apply_patch|Edit|Write)$';
const settings = { codex: '.codex/hooks.json', claude: '.claude/settings.json' };
const agents = { both: ['codex', 'claude'], codex: ['codex'], claude: ['claude'] };
const description = 'This local PostToolUse hook is off by default. It requires Node 22.13 or later.\n' +
  'Node gets read permission for the entire project. The hook checks the edit event, which can include ' +
  'changed text, then inspects only file metadata for nearby tests. It never reads prompts or project ' +
  'file contents from disk, saves session data or runs tests.';
const usage = 'Usage: ape setup --on-demand [--target DIR] [--agent both|codex|claude] ' +
  '[--dry-run|--check|--yes] [--undo]\n' + description + '\nPreview first. Only --yes changes project files.';
const encode = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const inspect = path => lstatSync(path, { throwIfNoEntry: false });

export function hookCommand(root) {
  const path = root.split(sep).join('/').replace(/\/$/, '');
  const parts = path.replace(/^(?:[a-z]:)?\//i, '').split('/');
  // Accept international names without allowing shell expansion, invisible
  // characters or compatibility spellings of reserved directory names.
  const unsafe = p => !/^[\p{L}\p{M}\p{Nd}_. -]+$/u.test(p) || /[ .]$|^ |\p{Default_Ignorable_Code_Point}/u.test(p) ||
    /^(?:\.git|\.codex|\.claude|(?:con|prn|aux|nul|com\d|lpt\d)(?:\..*)?)$/i.test(p);
  if (!isAbsolute(root) || (sep === '\\' && !/^[a-z]:\//i.test(path)) ||
      parts.some(p => unsafe(p) || unsafe(p.normalize('NFKC')))) {
    throw new Error('Use a safe absolute project path with letters, digits, dots, spaces, hyphens or underscores.');
  }
  if (!relative(homedir(), root)) throw new Error('Choose a project directory outside the home root.');
  return 'node --permission --allow-fs-read="' + path + '" "' + path + '/' + script + '"';
}

function directory(path, optional = false) {
  const info = inspect(path);
  if (!info && optional) return false;
  if (!info?.isDirectory() || info.isSymbolicLink()) throw new Error('Expected an unlinked project directory.');
  return true;
}

function read(path) {
  const info = inspect(path);
  if (!info) return null;
  if (!info.isFile() || info.nlink !== 1 || info.size > 2 ** 20) {
    throw new Error('Expected a regular, unlinked file up to 1 MiB.');
  }
  return readFileSync(path);
}

function create(path, data) {
  const fd = openSync(path, 'wx', 0o600);
  let original;
  try {
    try {
      original = fstatSync(fd);
      writeFileSync(fd, data);
    } finally { closeSync(fd); }
  } catch (error) {
    const current = inspect(path);
    if (original && current?.dev === original.dev && current.ino === original.ino) unlinkSync(path);
    throw error;
  }
}

function remove(path, data) {
  if (!read(path)?.equals(data)) throw new Error('Managed file changed during setup.');
  unlinkSync(path);
}

// Use a trusted, idle project. Exclusive creates and byte checks also apply
// to rollback. A directory with other contents always stays in place.
function apply(root, files, dirs, undo) {
  const rollback = [];
  try {
    if (!undo) for (const path of dirs) {
      mkdirSync(path, { mode: 0o700 });
      rollback.push(() => rmdirSync(path));
    }
    for (const [name, data] of files) {
      const path = join(root, name);
      directory(dirname(path));
      (undo ? remove : create)(path, data);
      rollback.push(() => {
        directory(dirname(path));
        (undo ? create : remove)(path, data);
      });
    }
    if (undo) for (const path of dirs) {
      directory(path);
      try { rmdirSync(path); }
      catch (error) {
        if (['ENOTEMPTY', 'EEXIST'].includes(error.code)) continue;
        throw error;
      }
      rollback.push(() => mkdirSync(path, { mode: 0o700 }));
    }
  } catch (error) {
    for (const restore of rollback.reverse()) {
      try { restore(); } catch { console.error('Rollback incomplete. Review local APE hook files.'); }
    }
    throw error;
  }
}

export function setupOnDemand(args) {
  const { values: opt, tokens } = parseArgs({ args, tokens: true, options: {
    agent: { type: 'string' }, target: { type: 'string' }, 'dry-run': { type: 'boolean' },
    check: { type: 'boolean' }, yes: { type: 'boolean' }, undo: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  } });
  if (opt.help) return console.log(usage);
  if (tokens.some(t => t.kind !== 'option') || new Set(tokens.map(t => t.name)).size !== tokens.length ||
      [opt['dry-run'], opt.yes, opt.check].filter(Boolean).length > 1 || (opt.undo && opt.check) ||
      (opt.target !== undefined && !opt.target.trim()) ||
      (opt.agent !== undefined && !Object.hasOwn(agents, opt.agent))) throw new Error(usage);
  const root = resolve(opt.target ?? '.');
  const command = hookCommand(root);
  for (let path = root; ; path = dirname(path)) {
    directory(path);
    if (dirname(path) === path) break;
  }
  const local = name => join(root, name);
  const recorded = read(local(receipt));
  if (!recorded && opt.undo) return console.log('No recorded on-demand setup to undo.');
  if (!recorded && opt.check) throw new Error('Missing on-demand setup receipt.');
  let prior;
  if (recorded) {
    try { prior = JSON.parse(recorded); } catch { throw new Error('Unreadable on-demand receipt.'); }
    if (typeof prior?.agent !== 'string' || !Object.hasOwn(agents, prior.agent) || !Array.isArray(prior.created) ||
        (opt.agent && opt.agent !== prior.agent)) throw new Error('Invalid receipt or agent selection.');
  }
  const agent = prior?.agent ?? opt.agent ?? 'both';
  const clients = agents[agent];
  const created = clients.filter(id => {
    const present = directory(dirname(local(settings[id])), true);
    if (prior && !present) throw new Error('Missing on-demand directory.');
    return prior ? prior.created.includes(id) : !present;
  });
  if (!opt.undo) {
    const [major, minor] = process.versions.node.split('.').map(Number);
    if (major < 22 || (major === 22 && minor < 13) || !process.allowedNodeEnvironmentFlags.has('--permission')) {
      throw new Error('Use Node 22.13 or later with --permission support.');
    }
    if (inspect(local('.agent-prompt-engineer.json'))) throw new Error('Ordinary APE setup is already recorded.');
    const guides = ['AGENTS.md', 'AGENTS.override.md', 'CLAUDE.md', 'CLAUDE.local.md'];
    if (directory(local('.claude'), true)) guides.push('.claude/CLAUDE.md');
    const normalize = text => text.toString().replace(/\s+/gu, ' ').trim();
    const rule = normalize(read(new URL('./profiles/coding.md', import.meta.url)) ?? '');
    if (!rule) throw new Error('Missing APE coding rule.');
    if (guides.some(file => normalize(read(local(file)) ?? '').includes(rule))) {
      throw new Error('Project guidance already contains the APE coding rule.');
    }
  }

  const source = read(new URL('./profiles/sibling-hint.mjs', import.meta.url));
  if (!source?.length) throw new Error('Missing APE sibling test hook source.');
  const config = encode({ hooks: { PostToolUse: [{ matcher, hooks: [{ type: 'command', command, timeout: 5 }] }] } });
  const note = { version: 1, agent, created };
  const digest = createHash('sha256').update(encode(note)).update(source).update(config).digest('hex');
  const files = [[script, source], ...clients.map(id => [settings[id], config])];
  if (opt.undo) files.reverse();
  files.push([receipt, encode({ ...note, digest })]);
  for (const [name, data] of files) {
    const actual = read(local(name));
    if (recorded ? !actual?.equals(data) : actual !== null) {
      throw new Error((recorded ? 'Changed or missing on-demand file ' : 'Refusing to replace existing file ') + name);
    }
    if (opt.undo && !(inspect(local(name)).mode & 0o222)) throw new Error('Read-only file ' + name);
    const parent = inspect(dirname(local(name)));
    if ((!recorded || opt.undo) && parent && !(parent.mode & 0o222)) throw new Error('Read-only project directory.');
  }
  if (!opt.undo) console.log(description);
  console.log('Keep these files local and untracked. Do not commit the hook or machine-specific paths.');
  if (recorded && !opt.undo) return console.log('On-demand setup verified for', agent);
  for (const [name] of files) console.log(opt.undo ? 'Remove' : 'Create', name);
  if (!opt.undo) console.log('PostToolUse', matcher, command);
  if (!opt.yes) return console.log('Preview only. Pass --yes to apply this plan.');
  apply(root, files, created.map(id => dirname(local(settings[id]))), opt.undo);
  console.log(opt.undo ? 'Removed on-demand setup.' :
    'On-demand setup installed. Review the local hook and trust settings in a fresh session.');
}
