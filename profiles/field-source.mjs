import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, readdir, realpath } from 'node:fs/promises';
import { delimiter, dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import { validInventory } from './approved-files.mjs';

const limit = 65536;
const windows = process.platform === 'win32';
const stamp = s => [s.dev, s.ino, s.nlink, s.size, s.mtimeNs, s.ctimeNs].join(':');
const inspect = file => lstat(file, { bigint: true });
const unsafe = /[\p{Default_Ignorable_Code_Point}\p{Cf}\p{Cc}\p{Cs}\u2028\u2029]/u;
const sensitive = /(?:password|passwd|passphrase|secret|credential|apikey|accesskey|privatekey|authorization|auth$|authtoken|accesstoken|refreshtoken|sessiontoken|apitoken|bearertoken|token$)/i;
const secret = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY|\bbearer\s+\S{6,}|:\/\/[^/\s@]+@|\b(?:sk[-_]|gh[porsu]_|github[_]pat_|xox[baprs]-|AIza|AKIA|ASIA)[A-Za-z0-9_-]{12,}|\beyJ[\w-]+\.[\w-]+\.[\w-]+/i;
const assignment = /(?:api[-_ ]?key|access[-_ ]?key|token|password|passwd|passphrase|secret|authorization)["']?\s*[:=]/i;

// Check every decoded string, including escaped keys and earlier duplicate
// members that would be lost by traversing the parsed object alone.
function publicText(text) {
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object') return false;
  for (const m of text.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?/g)) {
    const s = JSON.parse(m[1] ? m[0].slice(0, -m[1].length) : m[0]);
    if (unsafe.test(s) || secret.test(s) || assignment.test(s) ||
        m[1] && sensitive.test(s.replace(/[^a-z]/gi, ''))) return false;
  }
  return true;
}

// Use an installed Git on the host's trusted PATH. Never search the
// project or evaluate a package script, shell command or filesystem hook.
async function installedGit(root) {
  const outside = file => {
    const rel = relative(root, file);
    return isAbsolute(rel) || rel.startsWith('..' + sep);
  };
  for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    if (!isAbsolute(dir) || !outside(dir)) continue;
    const exe = await realpath(join(dir, windows ? 'git.exe' : 'git')).catch(() => null);
    if (!exe || !outside(exe)) continue;
    if ((await lstat(exe)).isFile()) return exe;
  }
  return null;
}

async function visible(root, paths) {
  const git = await installedGit(root);
  const repo = join(root, '.git');
  if (!git || !(await lstat(repo)).isDirectory() || !(await lstat(join(repo, 'HEAD'))).isFile() ||
      !(await lstat(join(repo, 'objects'))).isDirectory()) return false;
  const keys = ['SystemRoot', 'WINDIR', 'HOME', 'USERPROFILE', 'XDG_CONFIG_HOME', 'TEMP', 'TMP', 'TMPDIR'];
  const env = Object.fromEntries(keys.filter(k => process.env[k]).map(k => [k, process.env[k]]));
  const result = spawnSync(git, ['--no-optional-locks', '--git-dir=' + repo, '--work-tree=' + root,
    '-c', 'core.fsmonitor=false', 'check-ignore', '--no-index', '--', ...paths],
    { cwd: root, env, windowsHide: true, timeout: 5000, stdio: ['ignore', 'ignore', 'pipe'] });
  return result.status === 1 && !result.stderr.length;
}

async function project(root) {
  if (typeof root !== 'string' || !isAbsolute(root) || root.split(/[\\/]/).includes('..') ||
      windows && !/^[a-z]:[\\/]/i.test(root)) return null;
  const base = resolve(root);
  if (base === parse(base).root || await realpath(base) !== base) return null;
  const dir = await inspect(base);
  if (!dir.isDirectory()) return null;
  for (let p = dirname(base); dirname(p) !== p; p = dirname(p)) {
    if (!(await lstat(p)).isDirectory()) return null;
  }
  return { root: base, id: dir.dev + ':' + dir.ino };
}

async function regular(root, name) {
  let path = root;
  for (const part of name.split('/')) {
    if (!(await lstat(path)).isDirectory()) return null;
    const names = await readdir(path);
    if (path !== root && names.some(n => n.toLowerCase() === '.git')) return null;
    const matching = names.filter(n => n.toLowerCase() === part);
    if (matching.length !== 1 || matching[0] !== part) return null;
    path = join(path, part);
  }
  const s = await inspect(path);
  if (!s.isFile() || s.nlink !== 1n || !s.size || s.size > limit || await realpath(path) !== path) return null;
  return { path, stamp: stamp(s), size: Number(s.size) };
}

async function read(base, name) {
  const file = await regular(base.root, name);
  if (!file) return null;
  const handle = await open(file.path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const same = async () => stamp(await handle.stat({ bigint: true })) === file.stamp;
    if (!await same()) return null;
    const buffer = Buffer.alloc(file.size + 1);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    if (bytesRead !== file.size || !await same() || (await project(base.root))?.id !== base.id ||
        (await regular(base.root, name))?.stamp !== file.stamp) return null;
    const bytes = buffer.subarray(0, bytesRead);
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    if (!publicText(text)) return null;
    return { text, version: file.stamp + ':' + createHash('sha256').update(bytes).digest('hex') };
  } finally {
    await handle.close();
  }
}

// The host approves an explicit set of public files for one trusted local
// session with no concurrent writers. Keep only paths and fingerprints.
export async function approveFields(root, files) {
  try {
    if (!validInventory(files) || files.length > 8) return null;
    const paths = Array.from({ length: files.length }, (_, i) => Object.getOwnPropertyDescriptor(files, i).value);
    if (paths.some(path => !path.endsWith('.json'))) return null;
    const base = await project(root);
    if (!base) return null;
    for (const name of paths) if (!await regular(base.root, name)) return null;
    if (!await visible(base.root, paths)) return null;
    const approved = new Map();
    for (const name of paths) {
      const snapshot = await read(base, name);
      if (!snapshot) return null;
      approved.set(name, snapshot.version);
    }
    return async name => {
      try {
        if (!approved.has(name) || (await project(base.root))?.id !== base.id ||
            !await regular(base.root, name) || !await visible(base.root, [name])) return null;
        const current = await read(base, name);
        return current?.version === approved.get(name) ? current.text : null;
      } catch { return null; }
    };
  } catch { return null; }
}
