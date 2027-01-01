import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packCatalog, unpackCatalog } from '../../../profiles/catalog.mjs';
import { readText } from '../../run.mjs';
import { guidance } from '../nearby/client.mjs';
import { inputDigest } from '../steady/stability.mjs';

const setup = fileURLToPath(new URL('../../../setup-entry.mjs', import.meta.url));
const files = ['AGENTS.md', 'CLAUDE.md'];
export async function variants(raw) {
  const rule = (await readText(new URL('../../../profiles/coding.md', import.meta.url))).trim();
  const packed = packCatalog(raw);
  assert.ok(packed && unpackCatalog(packed) === raw, 'Cannot reproduce every field.');
  const begin = 'For code changes only: ' + guidance + '\n\n## Product catalog\n\n';
  const guide = json => begin + '```json\n' + json + '\n```';
  return {
    original: guide(raw),
    installed: guide(raw) + '\n\n' + rule,
    packed: guide(packed) + '\n\n' + rule,
  };
}

// Each session starts inside withProjects' private repository. Both guides
// show as modified in all three arms. Only the setup receipt is ignored.
export async function project(cwd, arm, guides, work) {
  const check = async expected => {
    for (const file of files) assert.ok(await readFile(join(cwd, file), 'utf8') === expected + '\n',
      'Unexpected guide contents.');
  };
  const put = async text => {
    for (const file of files) await writeFile(join(cwd, file), text + '\n');
  };
  const run = (...args) => execFileSync(process.execPath, [setup, 'setup', '--yes', ...args],
    { cwd, windowsHide: true, stdio: 'pipe' });
  await check(guidance);
  await appendFile(join(cwd, '.git', 'info', 'exclude'), '/.agent-prompt-engineer.json\n');
  const base = arm === 'packed' ? guides.packed.slice(0, guides.packed.lastIndexOf('\n\n')) : guides.original;
  await put(base);
  if (arm !== 'original') run('--agent', 'both', '--verify');
  try {
    await check(guides[arm]);
    return await work();
  } finally {
    await check(guides[arm]);
    if (arm !== 'original') run('--undo');
    await check(base);
    await put(guidance);
  }
}

// Verify the exact native project instructions once. Compare everything
// else, including the original user text, on a copy only.
export function openingHash(agent, body, guide) {
  const quote = text => JSON.stringify(text).slice(1, -1);
  const parts = JSON.stringify(body).split(quote(guide));
  assert.ok(parts.length === 2, 'Missing, changed or repeated project instructions.');
  return inputDigest(agent, JSON.parse(parts.join(quote('[project guide]'))));
}
