// Invoked only by check-native-edit.mjs --nearby. Requests, projects, hook
// and permitted edits are fixed. Never run a tool in a user's project.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withFixture } from '../eval/agent/native/fixture.mjs';
import { listHooks } from '../eval/agent/cue/list.mjs';
import { executable } from '../eval/agent/runtime.mjs';
import { sha256, readText } from '../eval/run.mjs';
import { hookCommand } from '../on-demand-setup.mjs';

const cli = fileURLToPath(new URL('../ape-start.mjs', import.meta.url));
const guide = 'Keep the distance export compatible.';
const test = "import { distance } from './distance.js';\n" +
  "import assert from 'node:assert/strict';\nassert.equal(distance(4), 12);\nassert.equal(distance(-8), 0);\n";
const note = 'Nearby test candidate with suffix .test.js on the source stem. Respect the requested scope and project rules.';
const pinned = '3a4a8ebccae61fa5801f3f79928bd2d739210fbffa094b3fab6dae8c60be77f6';
const versions = { codex: 'codex-cli 0.177.4', claude: '2.1.351 (Claude Code)' };
const requests = [
  'Change subtraction to addition in distance.js.',
  'En distance.js cambia la resta por una suma.',
  'Dans distance.js, remplace la soustraction par une addition.',
  'distance.js の引き算を足し算に直してください。',
];

// The native fixture creates a brand new home and project for each attempt.
// Verify the exact definition and script before simulating its review there.
async function review({ home, cwd, env }, trusted) {
  const cfg = join(home, 'config.toml');
  const project = '[projects.' + JSON.stringify(cwd) + ']\ntrust_level = "trusted"\n';
  assert.equal(env.CODEX_HOME, home);
  assert.equal(await readFile(cfg, 'utf8'), project);
  const file = join(cwd, '.codex', 'hooks.json');
  const command = hookCommand(cwd);
  const inspect = async status => {
    assert.equal(sha256(await readText(join(cwd, '.ape-sibling.mjs'))), pinned);
    assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), { hooks: { PostToolUse: [{
      matcher: '^(apply_patch|Edit|Write)$', hooks: [{ type: 'command', command, timeout: 5 }],
    }] } });
    const hooks = await listHooks(cwd, env);
    const [hook] = hooks;
    assert.ok(hooks.length === 1 && hook.enabled && !hook.isManaged && hook.source === 'project' &&
      hook.eventName === 'postToolUse' && hook.trustStatus === status && hook.command === command &&
      hook.handlerType === 'command' && hook.timeoutSec === 5 && !hook.async && hook.key && hook.currentHash &&
      relative(file, hook.sourcePath) === '', 'Unexpected hook.');
    return hook;
  };
  const before = await inspect('untrusted');
  if (!trusted) return;
  const state = '[hooks.state.' + JSON.stringify(before.key) + ']\ntrusted_hash = ' +
    JSON.stringify(before.currentHash) + '\n';
  await writeFile(cfg, state, { flag: 'a' });
  const after = await inspect('trusted');
  assert.ok(after.key === before.key && after.currentHash === before.currentHash);
}

async function attempt(check, fixture, agent, scenario, ordinary, catalogs) {
  const { cwd, env } = fixture;
  const codex = agent === 'codex';
  const { mode, kind, language } = scenario;
  const document = kind === 'document';
  const tool = codex ? 'apply_patch' : kind === 'write' ? 'Write' : 'Edit';
  const options = { cwd, env, stdio: 'pipe', encoding: 'utf8', windowsHide: true };
  const run = (...args) => execFileSync(process.execPath, [cli, 'setup', ...args], options);
  const create = (name, text) => writeFile(join(cwd, name), text, { flag: 'wx' });
  for (const file of ['AGENTS.md', 'CLAUDE.md']) await create(file, guide + '\n');
  await create('package.json', '{"private":true,"type":"module"}\n');
  if (kind !== 'none') await create(document ? 'example.test.js' : 'distance.test.js', test);
  if (kind === 'ambiguous') await create('distance.spec.js', test);
  const flags = mode === 'installed' ? [] : ['--on-demand'];
  if (mode !== 'baseline') {
    run(...flags, '--agent', 'both', '--yes');
    run(...flags, '--agent', 'both', '--check');
    if (mode === 'undo') run(...flags, '--undo', '--yes');
    else if (mode !== 'installed') {
      assert.equal(sha256(await readText(join(cwd, '.ape-sibling.mjs'))), pinned);
      if (codex) await review(fixture, mode !== 'unreviewed');
    }
  }
  const expected = mode === 'nearby' && ['one', 'write'].includes(kind);
  const request = document ? 'Change subtraction to addition in example.md.' : requests[language];
  let packets = 0;
  const observed = await check(fixture, tool, false, document, undefined, {
    request, note, expected,
    inspect(packet, index, prompt) {
      const messages = codex ? packet.input : packet.messages;
      const text = [packet.system, packet.instructions, ...messages.map(m => m.content)].flat()
        .map(p => typeof p === 'string' ? p : p?.text).join('\n');
      assert.equal(text.split(guide).length - 1, 1);
      assert.equal(text.split(ordinary).length - 1, Number(mode === 'installed'));
      assert.ok(!text.includes('assert.equal(distance('));
      if (!index) {
        assert.equal(messages.findLast(m => m.role === 'user').content.at(-1).text, prompt);
        catalogs[agent] ??= packet.tools;
        assert.deepEqual(packet.tools, catalogs[agent]);
      }
      packets++;
    },
  });
  assert.equal(observed.length, packets);
  if (!document && kind !== 'none') {
    assert.equal(await readFile(join(cwd, 'distance.test.js'), 'utf8'), test);
    assert.equal(spawnSync(process.execPath, ['distance.test.js'], options).status, 0);
  }
  console.log(agent, mode, kind, language, tool, observed.join('/'));
}

export async function checkNearby(check) {
  const ordinary = (await readText(new URL('../profiles/coding.md', import.meta.url))).trim();
  const catalogs = {};
  await withFixture(async open => {
    for (const agent of ['codex', 'claude']) {
      const version = execFileSync(executable(agent), ['--version'], { encoding: 'utf8', windowsHide: true });
      assert.equal(version.trim(), versions[agent]);
      const scenarios = [
        ...requests.map((_, language) => ({ mode: 'nearby', kind: 'one', language })),
        ...['baseline', 'installed', 'undo', ...(agent === 'codex' ? ['unreviewed'] : [])]
          .map(mode => ({ mode, kind: 'one', language: 0 })),
        ...['none', 'ambiguous', 'document', ...(agent === 'claude' ? ['write'] : [])]
          .map(kind => ({ mode: 'nearby', kind, language: 0 })),
      ];
      for (const s of scenarios) {
        await open(agent, 'baseline', fixture => attempt(check, fixture, agent, s, ordinary, catalogs));
      }
    }
  });
}
