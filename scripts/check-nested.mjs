// Compare the packaged setup preflight to actual opening requests. All
// fixtures are disposable. The loopback rejects inference and stores no logs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { session, verifyActivation, withProject } from './check-setup.mjs';

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const old = fileURLToPath(new URL('../ape.mjs', import.meta.url));
const rule = (await readFile(new URL('../profiles/coding.md', import.meta.url), 'utf8')).trim();
const prompt = 'Fix the cart total for zero items.';
const parent = 'Keep amounts in cents.';
const middle = 'Preserve currency labels.';
const local = 'Leave the public API unchanged.';

function run(options, dir, entry, status, ...args) {
  const result = spawnSync(process.execPath, [entry, 'setup', '--target', dir, ...args],
    { ...options, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  assert.equal(result.status, status, 'Unexpected setup status for ' + args.join(' '));
  return result.stderr + result.stdout;
}

for (const [name, size, override] of [
  ['Exact fit', 32768], ['One byte over', 32769], ['Exhausted before child', 32768 + rule.length],
  ['Empty override', 0, ''], ['Whitespace override', 0, ' \r\n\t'],
]) {
  await withProject(async ({ cwd, root, options }) => {
    const sub = join(cwd, 'packages'), child = join(sub, 'cart');
    await mkdir(child, { recursive: true });
    const put = (dir, text) => writeFile(join(dir, 'AGENTS.md'), text);
    await put(cwd, parent.padEnd(size - Buffer.byteLength(middle + rule), 'x'));
    await put(sub, middle);
    if (override !== undefined) await writeFile(join(child, 'AGENTS.override.md'), override);
    const before = await readdir(child);
    const fit = size === 32768;
    const setup = (entry, status, flag) => run(options, child, entry, status, '--agent=codex', flag);
    setup(cli, fit ? 0 : 1, '--yes');
    if (!fit) {
      assert.deepEqual(await readdir(child), before);
      // Recreate the previous false-ready project in the isolated fixture.
      setup(old, 0, '--yes');
      setup(old, 0, '--check');
    }
    const output = setup(cli, fit ? 0 : 1, '--check');
    if (!fit) assert.match(output, override === undefined ? /32 KiB/ : /AGENTS\.override\.md/);
    await session(child, join(root, 'home'), 'codex', packet => {
      const count = verifyActivation(packet, 'codex', prompt, rule, Number(fit));
      assert.equal(count(parent), 1);
      assert.equal(count(middle), 1);
      assert.equal(count(rule.slice(0, -1)), Number(fit || size === 32769));
    }, prompt);
    console.log('Codex', name, 'complete rules received', Number(fit), 'setup check', fit ? 'passed' : 'blocked');
  });
}

await withProject(async ({ cwd, root, options }) => {
  const child = join(cwd, 'cart');
  await mkdir(child);
  for (const file of ['AGENTS.md', 'CLAUDE.md']) {
    await writeFile(join(cwd, file), parent + '\n');
    await writeFile(join(child, file), local + '\n');
  }
  run(options, cwd, cli, 0, '--agent=both', '--yes');
  for (const mode of ['all', 'both']) {
    const check = flag => run(options, child, cli, 0, '--agent=' + mode, flag);
    for (const flag of ['--dry-run', '--yes', '--check']) {
      const output = check(flag);
      if (mode === 'all') assert.match(output, /Codex and Claude Code.*duplicate.*--agent both/);
      else assert.match(output, /Reusing the Git root/);
    }
    const expected = mode === 'all' ? 2 : 1;
    for (const agent of ['codex', 'claude']) {
      await session(child, join(root, mode + '-' + agent), agent, packet => {
        const count = verifyActivation(packet, agent, prompt, rule, expected);
        assert.equal(count(parent), 1);
        assert.equal(count(local), 1);
      }, prompt);
      console.log(agent, mode, 'received both project instructions and', expected, 'coding rule(s).');
    }
    if (mode === 'all') check('--undo');
    if (mode === 'all') run(options, child, cli, 0, '--undo', '--yes');
  }
});
