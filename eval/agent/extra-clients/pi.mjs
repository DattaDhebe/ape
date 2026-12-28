// Pi discovers the fixture's AGENTS.md normally, even with --no-approve.
// Use an empty home and a print-only client with no tools or ancillary calls.
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const packageName = '@earendil-works/pi-coding-agent';
const local = new URL('../../../.agent-local/pi-study/node_modules/' + packageName + '/dist/bundle/cli.js', import.meta.url);

export async function pi({ cwd, home, env, baseURL, model, request }) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}\/[a-zA-Z0-9_-]+\/v1$/.test(baseURL) ||
      model !== 'qwen3:4b-instruct' || !request.trim() || /^[-@/]/.test(request)) {
    throw new Error('Expected an isolated local Pi request.');
  }
  const cli = resolve(process.env.APE_PI_CLI || fileURLToPath(local));
  const pkg = JSON.parse(await readFile(resolve(dirname(cli), '../../package.json'), 'utf8'));
  if (pkg.name !== packageName || pkg.version !== '1.12.0') throw new Error('Expected Pi 1.12.0.');
  const dir = join(home, 'pi-agent');
  await mkdir(dir);
  const models = { providers: { fixture: {
    api: 'openai-completions', baseUrl: baseURL, apiKey: 'mock-only',
    models: [{ id: model, name: model, reasoning: false, input: ['text'], contextWindow: 24576, maxTokens: 2048 }],
  } } };
  const settings = { compaction: { enabled: false }, retry: { enabled: false, provider: { maxRetries: 0 } } };
  for (const [key, value] of Object.entries({ models, settings })) {
    await writeFile(join(dir, key + '.json'), JSON.stringify(value), { flag: 'wx' });
  }
  const args = [cli, '--print', '--no-session', '--no-approve', '--no-tools', '--no-mcp',
    '--no-extensions', '--no-skills', '--no-themes', '--no-prompt-templates',
    '--provider', 'fixture', '--model', model, '--thinking', 'off', request];
  try {
    const pending = run(process.execPath, args, {
      cwd, env: { ...env, PI_CODING_AGENT_DIR: dir, PI_OFFLINE: '1' },
      windowsHide: true, timeout: 660000, maxBuffer: 1024 * 1024,
    });
    // In print mode Pi reads piped input until EOF before sending the request.
    pending.child.stdin.end();
    const { stdout } = await pending;
    return { text: stdout.trim(), ok: true };
  } catch {
    return { text: '', ok: false };
  }
}
