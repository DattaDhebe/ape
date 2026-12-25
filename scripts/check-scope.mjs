// Disposable projects and fresh client homes only. Inspect the opening input
// in memory at a rejecting loopback provider. No tool runs or model inference.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { session, verifyActivation, withProject } from './check-setup.mjs';

const cli = fileURLToPath(new URL('../scope.mjs', import.meta.url));
const rule = (await readFile(new URL('../profiles/coding.md', import.meta.url), 'utf8')).trim();
const guides = { codex: 'AGENTS.md', claude: 'CLAUDE.md' };
const signed = { codex: 'Keep all existing product codes.', claude: 'Preserve the public receipt API.' };
const packages = ['shop', 'inbox'];
const cases = [
  ['', null, 'Compare the shop and inbox packages. Summarize the differences without editing any files.'],
  ['packages/shop', 'shop', 'Fix the cart total so it returns zero for an empty order. Keep existing discounts.'],
  ['packages/inbox', 'inbox', 'Fix the message count so archived replies are excluded. Keep pinned replies.'],
  // Naming the other package in a request must not silently switch the loaded reference.
  ['packages/shop/src', 'shop', 'Check whether the inbox accepts a message from the shop. Do not edit anything.'],
];

function fixture(agent) {
  const shop = 'The shop catalog uses oak labels. The sample checkout has two bins of replacement labels. ' +
    'A printed cart receipt has a pale blue heading, a line per item and a total in the store currency. ' +
    'Two sample items have the same display name and distinct product codes. ' +
    'The demonstration store has an empty display case for seasonal products.';
  const inbox = 'The inbox demo has a cedar theme. The sample conversation opens with a question about shipping. ' +
    'The next message contains the requested delivery estimate. An archived reply mentions an earlier order. ' +
    'A pinned reply gives the location of the pickup desk. A draft response appears separately at the bottom.';
  const refs = {};
  for (const pkg of packages) {
    refs[pkg] = '## Optional reference (./packages/' + pkg + ')\n\n' +
      (pkg === 'shop' ? shop : inbox) + '\n\n## End optional reference\n';
  }
  const shared = [signed[agent], 'Respect all project access restrictions.', 'Report any checks that could not run.'];
  return { refs, shared, text: [shared[0], refs.shop.trimEnd(), shared[1], refs.inbox.trimEnd(),
    shared[2]].join('\n\n') + '\n' };
}

function rolePresent(agent, packet) {
  const role = agent === 'codex' ? packet.input.filter(m => m.role === 'developer').flatMap(m => m.content) :
    [packet.system].flat();
  return role.some(part => (typeof part === 'string' ? part : part?.text)?.trim());
}

await withProject(async ({ cwd, root, options }) => {
  const setup = (...flags) => {
    const result = spawnSync(process.execPath, [cli, '--agent', 'both', ...flags], options);
    assert.equal(result.status, 0, 'Scope command failed for ' + flags.join(' '));
  };
  for (const pkg of packages) await mkdir(join(cwd, 'packages', pkg, 'src'), { recursive: true });
  for (const [agent, file] of Object.entries(guides)) {
    await writeFile(join(cwd, file), fixture(agent).text, { flag: 'wx' });
  }

  const inventories = new Map();
  let sessions = 0, original = 0, scoped = 0, restored = 0;
  for (const phase of ['original', 'scoped', 'restored']) {
    const active = phase === 'scoped';
    if (active) {
      setup('--yes');
      setup('--check');
    } else if (phase === 'restored') setup('--undo', '--yes');
    for (const [agent, file] of Object.entries(guides)) {
      const { text, refs, shared } = fixture(agent);
      const guide = await readFile(join(cwd, file), 'utf8');
      if (!active) assert.equal(guide, text, 'Root guide differs from original.');
      for (const pkg of packages) {
        const child = readFile(join(cwd, 'packages', pkg, file), 'utf8');
        if (active) assert.equal(await child, refs[pkg], 'Unexpected child guide.');
        else await assert.rejects(child, { code: 'ENOENT' });
      }
      // Repeat the nested, cross-package case after restoring the full guide.
      for (const [dir, local, prompt] of phase === 'restored' ? cases.slice(-1) : cases) {
        await session(join(cwd, dir), join(root, 'home-' + ++sessions), agent, packet => {
          const count = verifyActivation(packet, agent, prompt, rule, Number(active));
          assert.ok(rolePresent(agent, packet), 'Missing native role.');
          const names = packet.tools.map(t => t.name);
          if (!inventories.has(agent)) inventories.set(agent, names);
          assert.deepEqual(names, inventories.get(agent), 'Native tool inventory changed.');
          for (const marker of shared) assert.equal(count(marker), 1, 'Shared rule count changed.');
          assert.equal(count(signed[agent === 'codex' ? 'claude' : 'codex']), 0, 'Other client guide loaded.');
          assert.equal(count(guide.trimEnd()), 1, 'Full root guide missing or duplicated.');
          for (const pkg of packages) {
            const expected = !active || local === pkg;
            const body = refs[pkg].split('\n\n')[1];
            for (const marker of body.split('. ')) {
              assert.equal(count(marker), Number(expected), 'Unexpected package reference.');
            }
            assert.equal(count(refs[pkg].trimEnd()), Number(expected), 'Reference boundary mismatch.');
            const lookup = 'Optional reference in packages/' + pkg + '/' + file + ' from the Git root.';
            assert.equal(count(lookup), Number(active), 'Root lookup count changed.');
            if (expected) {
              if (active) scoped++;
              else if (phase === 'restored') restored++;
              else original++;
            }
          }
        }, prompt);
      }
    }
  }
  assert.deepEqual([sessions, original, scoped, restored], [18, 16, 6, 4]);
  console.log('Fresh sessions', sessions, 'reference copies before and after setup', original, scoped,
    'reference copies across two undo checks', restored);
});
