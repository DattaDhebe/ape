// Version 3 of the standalone installer. The two previous installers and hooks
// are frozen inputs to the published studies. Use the same local filenames
// to prevent overlapping installations and preserve the original undo path.
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readSync,
  rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { hookCommand as validateProjectPath } from './on-demand-setup.mjs';
import { allowed, approve, context } from './profiles/parcel-hook.mjs';

const script = '.ape-row.mjs';
const receipt = '.ape-row.json';
const settings = { codex: '.codex/hooks.json', claude: '.claude/settings.json' };
const agents = { both: ['codex', 'claude'], codex: ['codex'], claude: ['claude'] };
const notice = [
  'Experimental UserPromptSubmit hook. Use only trusted public data in a trusted, idle project.',
  'The hook receives each prompt. Authorized facts may go to your model provider.',
  'Node 22.13+ needs read permission for the hook and the selected JSON file only.',
  'Keep generated files local and untracked. Review the hook and client trust settings before use.',
].join('\n');
const usage = [
  'node parcel-setup.mjs --file parcels.json --key tracking --fields depot,pieces,route [--agent both|codex|claude] [--target DIR] [--yes]',
  'node parcel-setup.mjs --check [--target DIR] [--probe]',
  'Pipe a sample request into --check --probe to see whether it selects a field.',
  'node parcel-setup.mjs --undo [--target DIR] [--yes]',
  'Preview by default. Only --yes changes project files.',
  notice,
].join('\n');
const encode = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const inspect = path => lstatSync(path, { throwIfNoEntry: false });
const validDigest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

function directory(path, optional = false) {
  const entry = inspect(path);
  if (!entry && optional) return false;
  if (!entry?.isDirectory() || entry.isSymbolicLink()) throw new Error('Expected an unlinked project directory.');
  return true;
}

function read(path) {
  const before = inspect(path);
  if (!before) return null;
  if (!before.isFile() || before.nlink !== 1 || before.size > 2 ** 20) {
    throw new Error('Expected a regular, unlinked file up to 1 MiB.');
  }
  function unchanged(entry) {
    return entry?.isFile() && entry.nlink === 1 && before.dev === entry.dev && before.ino === entry.ino &&
      before.size === entry.size && before.mtimeMs === entry.mtimeMs && before.ctimeMs === entry.ctimeMs;
  }
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const bytes = Buffer.alloc(before.size + 1);
    if (!unchanged(fstatSync(fd)) || readSync(fd, bytes) !== before.size ||
        !unchanged(fstatSync(fd)) || !unchanged(inspect(path))) throw new Error('File changed during setup.');
    return bytes.subarray(0, before.size);
  } finally { closeSync(fd); }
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

// Only remove directories created by this installation, and only if still empty.
function apply(files, dirs, undo) {
  const rollback = [];
  try {
    if (!undo) for (const path of dirs) {
      mkdirSync(path, { mode: 0o700 });
      rollback.push(() => rmdirSync(path));
    }
    for (const [path, data] of files) {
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
      try { restore(); } catch { console.error('Rollback incomplete. Review local field hook files.'); }
    }
    throw error;
  }
}

function setup(args) {
  const { values: opt, tokens } = parseArgs({ args, tokens: true, options: {
    file: { type: 'string' }, key: { type: 'string' }, fields: { type: 'string' },
    agent: { type: 'string' }, target: { type: 'string' }, 'dry-run': { type: 'boolean' },
    probe: { type: 'boolean' }, check: { type: 'boolean' }, yes: { type: 'boolean' }, undo: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  } });
  if (opt.help) return console.log(usage);
  const useReceipt = opt.undo || opt.check;
  if ((opt.probe && !opt.check) || tokens.some(t => t.kind !== 'option') || new Set(tokens.map(t => t.name)).size !== tokens.length ||
      [opt['dry-run'], opt.yes, opt.check].filter(Boolean).length > 1 || (opt.undo && opt.check) ||
      (opt.target !== undefined && !opt.target.trim()) ||
      (opt.agent !== undefined && !Object.hasOwn(agents, opt.agent)) ||
      ['file', 'key', 'fields'].some(name => useReceipt ? opt[name] !== undefined : !opt[name])) {
    throw new Error(usage);
  }

  const root = resolve(opt.target ?? '.');
  // Share the shell-safe absolute path and home-directory checks, never
  // the project-wide read grant used by the sibling hint.
  validateProjectPath(root);
  for (let path = root; ; path = dirname(path)) {
    directory(path);
    if (dirname(path) === path) break;
  }
  const local = name => join(root, name);
  const recorded = read(local(receipt));
  if (!recorded && opt.undo) return console.log('No recorded field setup to undo.');
  if (!recorded && opt.check) throw new Error('Missing field setup receipt.');

  let prior;
  if (recorded) {
    try { prior = JSON.parse(recorded); } catch { throw new Error('Unreadable field setup receipt.'); }
    if (prior?.version === 1) throw Error('Existing row hook. Use its original row-setup.mjs to check or undo it.');
    if (prior?.version === 2) throw Error('Existing field hook. Use its original field-setup.mjs to check or undo it.');
    if (prior?.version !== 3 || typeof prior.agent !== 'string' || !Object.hasOwn(agents, prior.agent) ||
        !Array.isArray(prior.created) || !allowed(prior) || !validDigest(prior.dataDigest) ||
        (opt.agent && opt.agent !== prior.agent)) throw new Error('Invalid field setup receipt or agent selection.');
  }
  const agent = prior?.agent ?? opt.agent ?? 'both';
  const clients = agents[agent];
  const created = clients.filter(id => {
    const present = directory(dirname(local(settings[id])), true);
    if (prior && !present) throw new Error('Missing field setup directory.');
    return prior ? prior.created.includes(id) : !present;
  });
  const { file, key, fields } = useReceipt ? prior : { ...opt, fields: opt.fields.split(',') };
  const policy = { file, key, fields };
  if (!allowed(policy)) throw new Error('Choose a public JSON filename and distinct lowercase column names.');
  const dataDigest = prior?.dataDigest ?? approve(read(local(file)), policy);
  if (!validDigest(dataDigest)) throw new Error('Missing or ineligible public JSON table. Check its format and columns.');
  const base = root.split(sep).join('/');
  const hook = '"' + base + '/' + script + '"';
  const command = 'node --permission --allow-fs-read=' + hook + ' --allow-fs-read="' + base + '/' + file + '" ' +
    [hook, file, key, fields.join(','), dataDigest].join(' ');
  const config = encode({ hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', command, timeout: 5 }] }] } });
  const source = read(new URL('./profiles/parcel-hook.mjs', import.meta.url));
  if (!source?.length) throw new Error('Missing field hook source.');
  const note = { version: 3, agent, created, ...policy, dataDigest };
  const digest = createHash('sha256').update(encode(note)).update(source).update(config).digest('hex');
  const record = encode({ ...note, digest });
  if (recorded && !recorded.equals(record)) throw new Error('Field setup or selection changed. Review the receipt.');

  const files = [[script, source], ...clients.map(id => [settings[id], config])];
  if (opt.undo) files.reverse();
  files.push([receipt, record]);
  for (const [name, data] of files) {
    const path = local(name);
    if (recorded ? !read(path)?.equals(data) : inspect(path)) {
      throw new Error((recorded ? 'Changed or missing field setup file ' : 'Refusing to replace existing file ') + name);
    }
    if (opt.undo && !(inspect(path).mode & 0o222)) throw new Error('Read-only file ' + name);
    const parent = inspect(dirname(path));
    if ((!recorded || opt.undo) && parent && !(parent.mode & 0o222)) throw new Error('Read-only project directory.');
  }
  // Reconstruct undo from the verified receipt alone. A changed or deleted
  // table must never prevent removal or be restored from a saved copy.
  if (!opt.undo) {
    const [major, minor] = process.versions.node.split('.').map(Number);
    if (major < 22 || (major === 22 && minor < 13) || !process.allowedNodeEnvironmentFlags.has('--permission')) {
      throw new Error('Use Node 22.13 or later with --permission support.');
    }
    const data = recorded && read(local(file));
    if (recorded && approve(data, policy) !== dataDigest) {
      throw new Error('Public JSON table changed or missing. Undo before approving new data.');
    }
    if (opt.probe) {
      // A local preflight prints neither the request nor the selected value.
      if (process.stdin.isTTY) throw Error('Pipe one sample request to --check --probe.');
      const buffer = Buffer.alloc(2048);
      let total = 0;
      while (total < buffer.length) {
        const n = readSync(0, buffer, total, buffer.length - total);
        if (!n) break;
        total += n;
      }
      if (total === buffer.length) throw Error('Expected a single short request.');
      const prompt = new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, total)).replace(/\r?\n$/, '');
      const selection = context(prompt, { ...policy, digest: dataDigest }, () => data);
      return console.log(selection ? 'Would add one public field.' : 'Original request only.');
    }
    console.log(notice);
    if (recorded) return console.log('Field setup verified for', agent);
    console.log('UserPromptSubmit', command);
  }
  for (const [name] of files) console.log(opt.undo ? 'Remove' : 'Create', name);
  if (!opt.yes) return console.log('Preview only. Pass --yes to apply this plan.');
  apply(files.map(([name, bytes]) => [local(name), bytes]), created.map(id => dirname(local(settings[id]))), opt.undo);
  console.log(opt.undo ? 'Removed field setup.' : 'Installed field setup for ' + agent + '.');
}

try { setup(process.argv.slice(2)); }
catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
