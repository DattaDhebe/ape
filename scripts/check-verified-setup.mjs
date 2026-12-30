// Compare separate and combined setup commands in the same disposable project.
// The native mode checks activation against a rejecting local server.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { session, verifyActivation, withProject } from './check-setup.mjs';

const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const bin = fileURLToPath(new URL('../' + manifest.bin.ape, import.meta.url));
const guides = ['AGENTS.md', 'CLAUDE.md'];
const receipt = '.agent-prompt-engineer.json';
const policy = 'Keep all existing public identifiers.\n';
const prompt = 'Fix total in cart.js so an empty cart returns zero.';
const fixture = 'export const total = prices => prices.reduce((a, b) => a + b);\n';

export async function compareSetup({ native = false, tokens = false } = {}) {
  const rule = (await readFile(new URL('../profiles/coding.md', import.meta.url), 'utf8')).trim();
  const codec = tokens ? createRequire(import.meta.url)('js-tiktoken').getEncoding('o200k_base') : null;
  const output = {};
  await withProject(async ({ cwd, root, options }) => {
    for (const name of guides) await writeFile(join(cwd, name), policy, { flag: 'wx' });
    await writeFile(join(cwd, 'cart.js'), fixture, { flag: 'wx' });
    const inventory = () => readdir(cwd).then(rows => rows.sort());
    const initial = await inventory();
    const read = name => readFile(join(cwd, name), 'utf8');
    async function original() {
      assert.deepEqual(await inventory(), initial);
      for (const name of guides) assert.equal(await read(name), policy);
      assert.equal(await read('cart.js'), fixture);
    }
    const run = (...args) => {
      const r = spawnSync(process.execPath, [bin, 'setup', '--agent', 'both', ...args],
        { ...options, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      assert.equal(r.status, 0, r.stderr);
      assert.equal(r.stderr, '');
      return r.stdout.replaceAll(cwd, '<project>').replaceAll('\r\n', '\n');
    };
    let installed, preview;
    const tools = {};
    for (const mode of ['separate', 'combined']) {
      const before = run('--dry-run');
      preview ??= before;
      assert.equal(before, preview);
      assert.ok(before.includes(rule) && before.includes('Preview only.'));
      await original();
      const after = mode === 'separate' ? [run('--yes'), run('--check')] : [run('--yes', '--verify')];
      assert.match(after.at(-1), /Project files verified/);
      assert.deepEqual(await inventory(), [...initial, receipt].sort());
      const files = await Promise.all([...guides, receipt].map(read));
      installed ??= files;
      assert.deepEqual(files, installed);
      for (const text of files.slice(0, 2)) assert.equal(text, policy + '\n' + rule + '\n');
      const total = texts => ({
        commands: texts.length, bytes: Buffer.byteLength(texts.join('')),
        ...(codec ? { tokens: texts.reduce((n, s) => n + codec.encode(s, [], []).length, 0) } : {}),
      });
      output[mode] = { afterApproval: total(after), includingPreview: total([before, ...after]) };
      if (native) for (const agent of ['codex', 'claude']) {
        await session(cwd, join(root, mode + '-' + agent), agent, packet => {
          const copies = verifyActivation(packet, agent, prompt, rule, 1);
          assert.equal(copies(policy.trim()), 1);
          tools[agent] ??= packet.tools;
          assert.ok(JSON.stringify(packet.tools) === JSON.stringify(tools[agent]), 'Tool definitions changed');
        }, prompt);
      }
      run('--undo', '--yes');
      await original();
    }
    assert.ok(output.combined.includingPreview.bytes < output.separate.includingPreview.bytes);
  });
  return output;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: { native: { type: 'boolean' }, tokens: { type: 'boolean' } } });
  console.log(JSON.stringify(await compareSetup(values), null, 2));
}
