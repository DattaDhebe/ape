// Compare setup with and without intermediate-folder reuse. Fresh clients
// send one request to a rejecting local mock. No inference or saved prompts.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { session, verifyActivation, withProject } from './check-setup.mjs';

const previous = fileURLToPath(new URL('../ape.mjs', import.meta.url));
const current = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const rule = (await readFile(new URL('../profiles/coding.md', import.meta.url), 'utf8')).trim();
const prompt = 'Fix the cart total so an empty cart returns zero.';
const guides = {
  codex: ['AGENTS.md', 'Keep the public API.', 'Preserve cart identifiers.', 'Use integer prices.'],
  claude: ['CLAUDE.md', 'Keep the currency labels.', 'Preserve cart discounts.', 'Keep price rounding.'],
};
const receipt = '.agent-prompt-engineer.json';

for (const selection of ['both', 'codex']) {
  await withProject(async ({ cwd, root, options }) => {
    const shop = join(cwd, 'shop'), src = join(shop, 'src');
    await mkdir(src, { recursive: true });
    const setup = (cli, dir, agent, ...actions) => {
      const args = [cli, 'setup', '--target', dir, '--agent', agent, ...actions];
      const run = spawnSync(process.execPath, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
      assert.equal(run.status, 0, run.stdout + run.stderr);
      return run.stdout;
    };
    for (const [file, top, middle, child] of Object.values(guides)) {
      await writeFile(join(cwd, file), top + '\n');
      await writeFile(join(shop, file), middle + '\n');
      await writeFile(join(src, file), child + '\n');
    }
    setup(previous, shop, selection, '--yes');
    const parents = [join(shop, receipt), ...Object.values(guides).flatMap(([file]) => [join(cwd, file), join(shop, file)])];
    const originals = await Promise.all(parents.map(path => readFile(path)));
    for (const cli of [previous, current]) {
      const old = cli === previous;
      const managed = old ? ['AGENTS.md', 'CLAUDE.md'] : selection === 'both' ? [] : ['CLAUDE.md'];
      const output = setup(cli, src, 'both', '--yes');
      if (!old) assert.match(output, /Reusing a verified parent folder rule/);
      setup(cli, src, 'both', '--check');
      if (managed.length) {
        const record = JSON.parse(await readFile(join(src, receipt), 'utf8'));
        assert.deepEqual(Object.keys(record.files), managed);
      }
      for (const [client, [file, ...markers]] of Object.entries(guides)) {
        const phase = old ? 'previous' : 'current';
        const expected = old && (selection === 'both' || client === selection) ? 2 : 1;
        await session(src, join(root, phase + '-' + client), client, packet => {
          const count = verifyActivation(packet, client, prompt, rule, expected);
          for (const marker of markers) assert.equal(count(marker), 1, 'Unexpected project marker count.');
        }, prompt);
        const suffix = managed.includes(file) ? '\n' + rule + '\n' : '';
        assert.equal(await readFile(join(src, file), 'utf8'), markers.at(-1) + '\n' + suffix);
        console.log('Parent setup', selection, phase, client, 'received all three markers, the original request,',
          'coding tools and', expected, 'rule(s),', expected * Buffer.byteLength(rule), 'bytes of rule text.');
      }
      if (managed.length) setup(cli, src, 'both', '--undo', '--yes');
      assert.deepEqual((await readdir(src)).sort(), ['AGENTS.md', 'CLAUDE.md']);
      for (const [file, , , child] of Object.values(guides)) {
        assert.equal(await readFile(join(src, file), 'utf8'), child + '\n');
      }
      assert.deepEqual(await Promise.all(parents.map(path => readFile(path))), originals);
    }
  });
}
