// Exercise both clients in disposable projects with inert skill fixtures.
// The loopback mock checks guide and skill discovery before inference.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyActivation, withProject } from './check-setup.mjs';
import { skillSession } from './skill-session.mjs';

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const rule = (await readFile(new URL('../profiles/coding.md', import.meta.url), 'utf8')).trim();
const prompt = 'Fix the cart total so an empty cart returns zero.';
const guides = {
  codex: ['AGENTS.md', 'Keep the public API.', 'Preserve cart identifiers.', 'Use integer prices.'],
  claude: ['CLAUDE.md', 'Keep the currency labels.', 'Preserve cart discounts.', 'Keep price rounding.'],
};
const receipt = '.agent-prompt-engineer.json';

// Capture every fixture file and directory, including all skills and receipts.
async function snapshot(dir) {
  const entries = {};
  for (const item of await readdir(dir, { withFileTypes: true })) {
    if (item.name === '.git') continue;
    const path = join(dir, item.name);
    assert.ok(item.isDirectory() || item.isFile());
    entries[item.name] = item.isDirectory() ? await snapshot(path) : await readFile(path);
  }
  return entries;
}

for (const source of ['root', 'intermediate']) {
  await withProject(async ({ cwd, root, options }) => {
    const shop = join(cwd, 'shop'), src = join(shop, 'src');
    await mkdir(src, { recursive: true });
    const setup = (dir, ...actions) => {
      const args = [cli, 'setup', '--target', dir, '--agent', 'both', ...actions];
      const run = spawnSync(process.execPath, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
      assert.equal(run.status, 0, run.stdout + run.stderr);
      return run.stdout + run.stderr;
    };
    for (const [level, dir] of [cwd, shop, src].entries()) {
      for (const [file, ...markers] of Object.values(guides)) {
        await writeFile(join(dir, file), markers[level] + '\n');
      }
      for (const folder of ['.agents', '.claude', '.codex']) {
        const name = 'sample-' + folder.slice(1) + '-' + level;
        const skill = join(dir, folder, 'skills', name);
        await mkdir(skill, { recursive: true });
        await writeFile(join(skill, 'SKILL.md'),
          '---\nname: ' + name + '\ndescription: Prepare a fictional inventory report for ' + name + '.\n---\nSample text.\n');
      }
    }
    const initial = await snapshot(cwd);
    const parent = source === 'root' ? cwd : shop;
    setup(parent, '--yes');
    const installed = await snapshot(cwd);
    for (const mode of ['local', 'automatic']) {
      const local = mode === 'local', flags = local ? ['--local'] : [];
      const copies = local ? 2 : 1;
      setup(src, ...flags, '--dry-run');
      assert.deepEqual(await snapshot(cwd), installed);
      setup(src, ...flags, '--yes');
      setup(src, ...flags, '--check');
      if (local) {
        const record = JSON.parse(await readFile(join(src, receipt), 'utf8'));
        assert.deepEqual(Object.keys(record.files), ['AGENTS.md', 'CLAUDE.md']);
        assert.match(setup(src, '--check'), /replace --check with --undo --dry-run/);
        setup(src, '--undo', '--dry-run');
      } else assert.deepEqual(await snapshot(cwd), installed);
      for (const [client, [, ...markers]] of Object.entries(guides)) {
        await skillSession(src, join(root, mode + '-' + client), client, packet => {
          const count = verifyActivation(packet, client, prompt, rule, copies);
          for (const marker of markers) assert.equal(count(marker), 1, 'Unexpected project marker count.');
          const folders = client === 'codex' ? ['agents', 'codex'] : ['claude'];
          for (const folder of folders) for (const level of [0, 1, 2]) {
            assert.ok(count('sample-' + folder + '-' + level) > 0, 'Missing fixture skill.');
          }
        }, prompt, cwd, options);
        console.log(source, mode, client, 'received all three markers, project skills, the original request, coding tools and',
          copies, 'rule(s),', copies * Buffer.byteLength(rule), 'bytes of rule text.');
      }
      if (local) setup(src, '--undo', '--yes');
      assert.deepEqual(await snapshot(cwd), installed);
    }
    setup(parent, '--undo', '--yes');
    assert.deepEqual(await snapshot(cwd), initial);
  });
}
