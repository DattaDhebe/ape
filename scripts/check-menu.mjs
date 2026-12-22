// Compare the previous and current interactive setup in disposable projects.
// The loopback provider inspects one opening request per fresh session,
// refuses inference and keeps no request bodies.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { session, verifyActivation, withProject } from './check-setup.mjs';
import { menu } from './drive-menu.mjs';

const previous = fileURLToPath(new URL('../ape.mjs', import.meta.url));
const current = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const rule = (await readFile(new URL('../profiles/coding.md', import.meta.url), 'utf8')).trim();
const prompt = 'Fix the cart total so an empty cart returns zero.';
const guides = {
  codex: ['AGENTS.md', 'Preserve the cart API.', 'Keep cart identifiers stable.'],
  claude: ['CLAUDE.md', 'Preserve the currency labels.', 'Keep the currency conversion table.'],
};
const receipt = '.agent-prompt-engineer.json';

for (const imported of [false, true]) {
  await withProject(async ({ cwd, root, options }) => {
    const child = join(cwd, 'cart');
    await mkdir(child);
    const setup = (cli, dir, ...args) => {
      const run = spawnSync(process.execPath, [cli, 'setup', '--target', dir, '--agent', 'both', ...args], options);
      assert.equal(run.status, 0, 'Setup failed for ' + args.join(' '));
    };
    for (const [file, parent, local] of Object.values(guides)) {
      const suffix = imported && file === 'CLAUDE.md' ? '\n\n@AGENTS.md' : '';
      await writeFile(join(cwd, file), parent + suffix + '\n');
      await writeFile(join(child, file), local + '\n');
    }
    setup(previous, cwd, '--yes');
    const parentFiles = ['AGENTS.md', 'CLAUDE.md', receipt];
    const originals = await Promise.all(parentFiles.map(file => readFile(join(cwd, file))));
    for (const cli of [previous, current]) {
      const old = cli === previous;
      const managed = old ? ['AGENTS.md', 'CLAUDE.md'] : imported ? ['CLAUDE.md'] : [];
      const answers = managed.length ? ['both', 'yes'] : ['both'];
      await menu(cli, cwd, answers, ['--target', child], 0, options.env);
      setup(cli, child, '--check');
      if (managed.length) {
        const saved = JSON.parse(await readFile(join(child, receipt), 'utf8'));
        assert.deepEqual(Object.keys(saved.files), managed);
      }
      for (const [agent, [file, parent, local]] of Object.entries(guides)) {
        const expected = old && !(imported && agent === 'claude') ? 2 : 1;
        const phase = old ? 'previous' : 'current';
        await session(child, join(root, phase + '-' + agent), agent, packet => {
          const count = verifyActivation(packet, agent, prompt, rule, expected);
          assert.equal(count(parent), 1, 'Unexpected root marker count.');
          assert.equal(count(local), 1, 'Unexpected subfolder marker count.');
        }, prompt);
        const suffix = managed.includes(file) ? '\n' + rule + '\n' : '';
        assert.equal(await readFile(join(child, file), 'utf8'), local + '\n' + suffix);
        console.log(imported ? 'Parent import' : 'Direct guides', phase, agent,
          'received both markers, the original request, coding tools and', expected, 'coding rule(s).');
      }
      if (managed.length) setup(cli, child, '--undo', '--yes');
      assert.deepEqual((await readdir(child)).sort(), ['AGENTS.md', 'CLAUDE.md']);
      for (const [file, , local] of Object.values(guides)) {
        assert.equal(await readFile(join(child, file), 'utf8'), local + '\n');
      }
      assert.deepEqual(await Promise.all(parentFiles.map(file => readFile(join(cwd, file)))), originals);
    }
  });
}
