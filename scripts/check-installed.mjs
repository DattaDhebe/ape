// Optional real-client smoke test. The project and all requests are synthetic.
// Run from a checkout with the pinned local runtimes, optionally passing an
// unpacked npm package to exercise the distribution in place of the source.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { matches } from '../eval/run.mjs';

if (process.argv.length > 3) throw new Error('Use node scripts/check-installed.mjs [unpacked-package]');
const cli = resolve(process.argv[2] ?? fileURLToPath(new URL('..', import.meta.url)), 'ape.mjs');
const cwd = await mkdtemp(join(tmpdir(), 'ape-installed-'));
try {
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (/^GIT_/i.test(key)) delete env[key];
  Object.assign(env, { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(cwd, '.gitconfig') });
  const options = { cwd, env, windowsHide: true, encoding: 'utf8', stdio: 'pipe' };
  execFileSync('git', ['init', '--quiet', '--template=', '--initial-branch=main'], options);
  const setup = (...args) => execFileSync(process.execPath, [cli, 'setup', ...args], options);
  const request = 'A shop sold 8 pears. Return only a JSON object with keys item and count. Use the plural item name and a numeric count.';
  function check(agent, mode, input = request) {
    const args = [cli, 'ask', agent, '--track', ...(mode === 'full' ? ['--full'] : [])];
    const run = spawnSync(process.execPath, args, { ...options, input, timeout: 240000 });
    if (run.status !== 0) throw new Error(agent + ' failed the ' + mode + ' startup check.');
    const activated = /^(Removed one JSON fence|JSON request recognized)/m.test(run.stderr);
    const changed = /^Removed one JSON fence/m.test(run.stderr);
    const exact = matches(run.stdout, { item: 'pears', count: 8 });
    console.log(agent, mode, { activated, changed }, ...(input === request ? [{ exact }] : []));
    if (activated !== (mode === 'automatic') || (!activated && !/^Kept the original context and reply/m.test(run.stderr)) ||
        !/^Tokens · fresh [1-9]\d* · cached 0 · cache writes 0 · output [1-9]\d*$/m.test(run.stderr) ||
        !/^Estimated turn cost · \$[\d.]+ · unrated/m.test(run.stderr) || !run.stdout.trim() ||
        /Estimated turn cost|^Tokens ·/m.test(run.stdout)) throw new Error('Unexpected activation or usage.');
  }

  setup('--agent', 'all', '--yes');
  check('claude', 'automatic');
  check('claude', 'full');
  check('codex', 'fallback');
  check('claude', 'api', 'Fix the API so its response is only a JSON object with keys item and count.');
  setup('--check');
  setup('--undo', '--yes');
  check('claude', 'uninstalled');
  if ((await readdir(cwd)).some(name => name !== '.git')) throw new Error('Unexpected project changes.');
} finally {
  await rm(cwd, { recursive: true, force: true, maxRetries: 15, retryDelay: 200 });
}
