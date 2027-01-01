import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { readText, sha256 } from '../../run.mjs';
import { listHooks } from '../cue/list.mjs';
import { withFixture } from '../native/fixture.mjs';
import { project } from '../native/client.mjs';
import { approve, context } from '../../../profiles/parcel-hook.mjs';

const setup = fileURLToPath(new URL('../../../parcel-setup.mjs', import.meta.url));
export const schema = { file: 'parcels.json', key: 'tracking', fields: ['depot', 'pieces', 'route'] };
const create = { flag: 'wx', mode: 0o600 };
export function fact(item) {
  const bytes = Buffer.from(item.files[schema.file]);
  return context(item.request, { ...schema, digest: approve(bytes, schema) }, () => bytes);
}

async function install({ cwd, home, env }, agent, item) {
  const config = join(home, 'config.toml');
  const project = '[projects.' + JSON.stringify(cwd) + ']\ntrust_level = "trusted"\n';
  const run = (...args) => execFileSync(process.execPath, [setup, ...args],
    { cwd, env, windowsHide: true, stdio: 'pipe' });
  run('--file', schema.file, '--key', schema.key, '--fields', schema.fields.join(','), '--yes');
  run('--check');
  const script = join(cwd, '.ape-row.mjs').replaceAll('\\', '/');
  assert.equal(sha256(await readText(script)), sha256(await readText(new URL('../../../profiles/parcel-hook.mjs', import.meta.url))));
  const bytes = Buffer.from(item.files[schema.file]);
  const digest = approve(bytes, schema);
  assert.ok(digest && (await readFile(join(cwd, schema.file))).equals(bytes));
  const record = join(cwd, schema.file).replaceAll('\\', '/');
  const command = 'node --permission --allow-fs-read="' + script + '" --allow-fs-read="' + record +
    '" "' + script + '" parcels.json tracking depot,pieces,route ' + digest;
  const file = join(cwd, '.codex', 'hooks.json');
  const settings = await readFile(file, 'utf8');
  const source = await readFile(script);
  for (const target of [file, join(cwd, '.claude', 'settings.json')]) {
    assert.deepEqual(JSON.parse(await readFile(target, 'utf8')),
      { hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', command, timeout: 5 }] }] } });
  }
  const restore = () => { run('--check'); run('--undo', '--yes'); };
  if (agent !== 'codex') return restore;

  // Model a reviewed definition in the disposable home only. Refuse
  // additional, changed or previously approved commands.
  async function inspect(status) {
    const hooks = await listHooks(cwd, env);
    const [h] = hooks;
    if (hooks.length !== 1 || !h.enabled || h.isManaged || h.source !== 'project' ||
        h.eventName !== 'userPromptSubmit' || h.trustStatus !== status || !h.key || !h.currentHash ||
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
  return restore;
}

// No synthetic user prompt ever reaches the installer. Keep identical clean
// starting commits and the same project rule, file list and tool permissions.
export function withProjects(work) {
  return withFixture(open => work(({ agent, arm, item }, visit) => {
    assert.ok(['baseline', 'optimized'].includes(arm));
    let fixture;
    const wrap = (name, mode, start) => open(name, 'baseline', async f => {
      assert.ok(name === agent && mode === arm);
      fixture = f;
      const info = join(f.cwd, '.git', 'info');
      await mkdir(info, { recursive: true });
      await writeFile(join(info, 'exclude'), '/.codex/\n/.claude/\n/.ape-row.mjs\n/.ape-row.json\n', create);
      return start(f);
    });
    return project(wrap, { agent, arm, item }, async run => {
      const undo = arm === 'optimized' ? await install(fixture, agent, item) : null;
      try { return await visit(run); }
      finally { undo?.(); }
    });
  }));
}
