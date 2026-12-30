import { createHash } from 'node:crypto';
import { lstat, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { knownQuery } from './known-query.mjs';

const digits = /^[0-9]{1,12}$/;

// The approved proposal has one ID. This filter can only reject requests.
// knownQuery still validates the original wording, file and selected record.
function prefilter(example, stem) {
  const slots = [...example.matchAll(/[A-Za-z0-9_-]+/g)]
    .filter(([word]) => word.startsWith(stem) && digits.test(word.slice(stem.length)));
  if (slots.length !== 1) return null;
  const [slot] = slots;
  const prefix = example.slice(0, slot.index + stem.length);
  const suffix = example.slice(slot.index + slot[0].length);
  return request => {
    if (typeof request !== 'string' || request.length > 1026) return false;
    const line = request.replace(/\r?\n$/, '');
    return line.length <= 1024 && line.startsWith(prefix) && line.endsWith(suffix) &&
      digits.test(line.slice(prefix.length, line.length - suffix.length));
  };
}

async function inspect(path) {
  try { return await lstat(path, { bigint: true }); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

async function fingerprint(path) {
  const stat = await inspect(path);
  if (!stat) return null;
  if (!stat.isFile() || stat.nlink !== 1n || stat.size > 65536n) throw Error('Unsupported project guide');
  const digest = createHash('sha256').update(await readFile(path)).digest('hex');
  return [stat.dev, stat.ino, stat.mtimeNs, stat.ctimeNs, digest].join(':');
}

// Same trusted project and no concurrent writers as approveFields. Pin the
// direct guides on the table's path, not imports or external agent settings.
async function snapshot(root, file) {
  try {
    let dir = resolve(root);
    const paths = [];
    for (const part of ['', ...file.split('/').slice(0, -1)]) {
      dir = join(dir, part);
      if (!(await inspect(dir))?.isDirectory()) return null;
      for (const name of ['AGENTS.md', 'AGENTS.override.md', 'CLAUDE.md', 'CLAUDE.local.md']) {
        paths.push(join(dir, name));
      }
      const claude = join(dir, '.claude');
      const stat = await inspect(claude);
      if (stat && !stat.isDirectory()) return null;
      paths.push(join(claude, 'CLAUDE.md'));
    }
    return JSON.stringify(await Promise.all(paths.map(fingerprint)));
  } catch { return null; }
}

export async function guardedQuery(root, file, example, approve) {
  if (typeof approve !== 'function') return null;
  let matches, guides;
  const query = await knownQuery(root, file, example, async draft => {
    matches = prefilter(example, draft.stem);
    guides = await snapshot(root, file);
    if (!matches || !guides || await approve(draft) !== true) return false;
    return await snapshot(root, file) === guides;
  });
  if (!query) return null;
  function close() {
    matches = null;
    query.close();
  }
  return {
    async answer(request) {
      if (!matches?.(request)) return null;
      if (await snapshot(root, file) !== guides) {
        close();
        return null;
      }
      return query.answer(request);
    },
    close,
  };
}
