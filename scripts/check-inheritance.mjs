// Optional native check. Each client starts inside a Git subfolder with
// a fresh home. The local mock rejects inference and stores no requests.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { session, verifyActivation, withProject } from './check-setup.mjs';

const { values: { agent } } = parseArgs({ options: { agent: { type: 'string', default: 'both' } } });
if (!['codex', 'claude', 'both'].includes(agent)) throw new Error('Choose --agent codex, claude or both.');
const cli = fileURLToPath(new URL('../ape.mjs', import.meta.url));
const rule = (await readFile(new URL('../profiles/coding.md', import.meta.url), 'utf8')).trim();
const prompt = 'Fix the cart total so empty carts return zero.';
const guides = { codex: 'AGENTS.md', claude: 'CLAUDE.md' };
const parent = { codex: 'Preserve the cart API.', claude: 'Keep all existing currency labels.' };
const child = { codex: 'Keep cart identifiers stable.', claude: 'Preserve the currency conversion table.' };

async function snapshot(dir) {
  const files = {};
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === '.git') continue;
    const path = join(dir, entry.name);
    assert.ok(entry.isDirectory() || entry.isFile());
    files[entry.name] = entry.isDirectory() ? await snapshot(path)
      : [(await stat(path, { bigint: true })).mtimeNs, await readFile(path)];
  }
  return files;
}

for (const imported of ['', '@AGENTS.md', '@./AGENTS.md']) {
  await withProject(async ({ cwd, root, options }) => {
    const src = join(cwd, 'src');
    await mkdir(src);
    for (const [client, file] of Object.entries(guides)) {
      const text = parent[client] + (imported && client === 'claude' ? '\n\n' + imported : '');
      await writeFile(join(cwd, file), text + '\n');
      await writeFile(join(src, file), child[client] + '\n');
    }
    await writeFile(join(src, 'cart.js'), 'export const total = prices => prices.reduce((a, b) => a + b);\n');
    const fallback = Boolean(imported) && agent !== 'codex';
    const setup = (target, selection, ...actions) => {
      const args = [cli, 'setup', '--target', target, '--agent', selection, ...actions];
      const run = spawnSync(process.execPath, args, { ...options, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      assert.equal(run.status, 0, 'Setup failed for ' + selection + ' ' + actions.join(' '));
      if (target === src && !actions.includes('--undo') && !(fallback && agent === 'claude')) {
        assert.match(run.stdout, /Reusing the Git root/);
      }
    };
    const inspect = async (client, copies) => {
      await session(src, join(root, client + '-' + copies), client, packet => {
        const count = verifyActivation(packet, client, prompt, rule, copies);
        assert.equal(count(parent[client]), 1, 'Unexpected root marker count.');
        assert.equal(count(child[client]), 1, 'Unexpected subfolder marker count.');
      }, prompt);
    };
    // Claude Code can load direct parent guidance but omit its import
    // when started in a child directory. Check both import spellings.
    const selection = imported ? 'codex' : 'both';
    setup(cwd, selection, '--yes');
    setup(cwd, selection, '--check');
    if (fallback) await inspect('claude', 0);
    const before = await snapshot(cwd);
    setup(src, agent, '--dry-run');
    assert.deepEqual(await snapshot(cwd), before, 'Preview touched the project.');
    setup(src, agent, '--yes');
    const after = await snapshot(cwd);
    if (fallback) {
      const receipt = '.agent-prompt-engineer.json';
      assert.deepEqual(Object.keys(JSON.parse(after.src[receipt][1]).files), ['CLAUDE.md']);
      assert.equal(after.src['CLAUDE.md'][1].toString(), child.claude + '\n\n' + rule + '\n');
      assert.deepEqual(after, { ...before, src: { ...before.src,
        [receipt]: after.src[receipt], 'CLAUDE.md': after.src['CLAUDE.md'] } });
    } else assert.deepEqual(after, before, 'Nested setup touched the project.');
    setup(src, agent, '--check');
    assert.deepEqual(await snapshot(cwd), after, 'Verification touched the project.');
    for (const client of agent === 'both' ? ['codex', 'claude'] : [agent]) {
      await inspect(client, 1);
      console.log(client, imported || 'direct root guides',
        'loaded one rule and both project markers with the original request and coding tools.');
    }
    if (fallback) {
      setup(src, agent, '--undo', '--yes');
      const restored = await snapshot(cwd);
      before.src['CLAUDE.md'][0] = restored.src['CLAUDE.md'][0];
      assert.deepEqual(restored, before, 'Undo did not restore original instructions.');
    }
  });
}
