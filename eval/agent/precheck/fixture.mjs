import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { listHooks } from '../cue/list.mjs';
import { withFixture } from '../native/fixture.mjs';
import { project as original } from '../map/client.mjs';
import { approveFailure } from '../../../profiles/precheck.mjs';

const create = { flag: 'wx', mode: 0o600 };
const hookHash = '1c9b3ce339578e950f17be5877ed06e6f3919e76448bc8d80a45f2c2b62bbd8b';

// This synthetic host prevalidates the first public failure before collection.
// Only a public case attached to an approved editable target can be eligible.
export function approval({ file, files, publicTests }) {
  if (!file || !publicTests?.length || !Object.hasOwn(files, file)) return null;
  const { input, expected } = publicTests[0];
  return approveFailure({ path: file, source: files[file], example: { input, expected }, publicFailure: true });
}

async function configure({ cwd, home, root, env }, agent, record) {
  const source = await readFile(new URL('../../../profiles/precheck.mjs', import.meta.url));
  if (createHash('sha256').update(source).digest('hex') !== hookHash) throw new Error('Changed hook.');
  const codex = agent === 'codex';
  const config = join(home, 'config.toml');
  const project = codex ? await readFile(config, 'utf8') : '';
  const script = join(root, 'example.mjs').replaceAll('\\', '/');
  if (!/^(?:[a-z]:)?\/[a-z0-9_./ -]+$/i.test(script)) throw new Error('Unsupported test path.');
  await writeFile(script, source, create);
  const approved = join(root, 'approved.local.json').replaceAll('\\', '/');
  const used = join(root, 'used.local').replaceAll('\\', '/');
  await writeFile(approved, JSON.stringify({ cwd, record }), create);
  const command = 'node --permission --allow-fs-read="' + script + '" --allow-fs-read="' + approved +
    '" --allow-fs-write="' + used + '" "' + script + '" --session';
  const settings = JSON.stringify({ hooks: { PostToolUse: [{ matcher: '^mcp__repo__read_file$', hooks: [{ type: 'command', command, timeout: 5 }] }] } });
  const dir = join(cwd, codex ? '.codex' : '.claude');
  const file = join(dir, codex ? 'hooks.json' : 'settings.json');
  await mkdir(dir);
  await writeFile(file, settings, create);
  if (!codex) return;

  // Model a reviewed definition in the disposable home only. Refuse
  // additional, changed or previously approved commands.
  async function inspect(status) {
    const hooks = await listHooks(cwd, env);
    const [h] = hooks;
    if (hooks.length !== 1 || !h.enabled || h.isManaged || h.source !== 'project' ||
        h.eventName !== 'postToolUse' || h.trustStatus !== status || !h.key || !h.currentHash ||
        h.handlerType !== 'command' || h.command !== command || h.timeoutSec !== 5 || h.async ||
        relative(file, h.sourcePath) !== '' || !(await readFile(script)).equals(source) ||
        await readFile(file, 'utf8') !== settings) throw new Error('Unexpected synthetic hook.');
    return h;
  }
  const hook = await inspect('untrusted');
  const state = '[hooks.state.' + JSON.stringify(hook.key) + ']\ntrusted_hash = ' + JSON.stringify(hook.currentHash) + '\n';
  if (await readFile(config, 'utf8') !== project) throw new Error('Unexpected project configuration.');
  await writeFile(config, state, { flag: 'a' });
  const reviewed = await inspect('trusted');
  if (reviewed.key !== hook.key || reviewed.currentHash !== hook.currentHash) throw new Error('Changed hook.');
}


// Reuse the original environment and five-tool host. No hook configuration
// or trust setting can be written outside its one disposable project.
export function withProjects(work) {
  return withFixture(open => work(async ({ agent, arm, item }, run) => {
    if (!['baseline', 'optimized'].includes(arm)) throw new Error('Unexpected setup.');
    const session = (client, unused, ready) => open(client, 'baseline', async fixture => {
      // The CLI includes the last commit ID in its initial context. Keep
      // test-only local hook definitions out of both synthetic commits.
      const info = join(fixture.cwd, '.git', 'info');
      await mkdir(info, { recursive: true });
      await writeFile(join(info, 'exclude'), '/.codex/hooks.json\n/.claude/settings.json\n', create);
      if (arm === 'optimized') await configure(fixture, client, approval(item));
      return ready(fixture);
    });
    return original(session, { agent, item, arm: 'baseline' }, run);
  }));
}
