import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sha256, readText } from '../../run.mjs';
import { withProject } from '../../../scripts/check-setup.mjs';
import { withHomeSlot } from '../../../profiles/home.mjs';

const names = ['AGENTS.md','CLAUDE.md'];
const receipt = '.agent-prompt-engineer.json';
const source = path => readText(new URL('../../../' + path, import.meta.url));

// Build the two installations in sibling directories, outside the test
// project. Both use the actual CLI and setup engine. Only coding.md varies.
async function installer(root, arm, rule) {
  const dir = join(root, arm);
  await mkdir(dir);
  await mkdir(join(dir, 'profiles'));
  const save = (path, text) => writeFile(join(dir, path), text, { flag: 'wx', mode: 0o600 });
  for (const file of ['install.mjs','setup.mjs']) await save(file, await source(file));
  await save('profiles/coding.md', rule + '\n');
  return join(dir, 'install.mjs');
}

export const guideFor = (study, arm) => study.plan.shared +
  (study.rules[arm] ? '\n\n' + study.rules[arm] : '');

export async function environment(study, work) {
  return withProject(async env => {
    const installers = {};
    for (const [arm, rule] of Object.entries(study.rules)) installers[arm] = await installer(env.root, arm, rule);
    for (const name of names) await writeFile(join(env.cwd, name), study.plan.shared + '\n', { flag: 'wx' });
    // Only the two project guides are visible in Git status in every setup.
    const info = join(env.cwd, '.git', 'info');
    await mkdir(info, { recursive: true });
    await writeFile(join(info, 'exclude'), '/' + receipt + '\n', { flag: 'wx' });
    return withHomeSlot(slot => work({ ...env, slot, installers }));
  });
}

export async function project(env, study, arm, work) {
  assert.ok(study.plan.arms.includes(arm));
  const { cwd, options, installers } = env;
  const run = (...args) => execFileSync(process.execPath, [installers[arm], 'setup', ...args], options);
  const check = async mode => {
    const installed = !!installers[mode];
    const guide = guideFor(study, mode) + '\n';
    const files = ['.git', ...names];
    if (installed) files.push(receipt);
    assert.deepEqual((await readdir(cwd)).sort(), files.sort());
    for (const name of names) assert.equal(await readFile(join(cwd, name), 'utf8'), guide);
    if (installed) {
      const item = { bytes: Buffer.byteLength(study.plan.shared + '\n'), sha256: sha256(guide) };
      assert.deepEqual(JSON.parse(await readFile(join(cwd, receipt), 'utf8')), {
        version: 1, madeGithub: false, files: Object.fromEntries(names.map(name => [name, item])),
      });
    }
  };
  await check('original');
  if (installers[arm]) run('--agent', 'both', '--yes');
  try {
    if (installers[arm]) run('--agent', 'both', '--check');
    await check(arm);
    const result = await work();
    await check(arm);
    return result;
  } finally {
    if (installers[arm]) run('--undo', '--yes');
    await check('original');
  }
}
