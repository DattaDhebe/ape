import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

// Use actual readline prompts. Sending all answers up front can lose the
// confirmation when the menu closes and the installer opens its own reader.
export async function menu(cli, cwd, answers, args = [], status = 0, env = process.env) {
  const entry = `import { pathToFileURL } from 'node:url';
    process.stdin.isTTY = process.stderr.isTTY = true;
    await import(pathToFileURL(process.argv[1]));`;
  const child = spawn(process.execPath, ['--input-type=module', '-e', entry, cli, 'setup', ...args],
    { cwd, env, windowsHide: true, timeout: 10000 });
  let output = '', pending = '';
  const prompts = [];
  child.stdout.setEncoding('utf8').on('data', chunk => { output += chunk; });
  child.stderr.setEncoding('utf8').on('data', chunk => {
    output += chunk;
    pending += chunk;
    const prompt = pending.match(/\[(all|y\/N)\] /)?.[1];
    if (!prompt) return;
    pending = '';
    const reply = answers[prompts.length];
    prompts.push(prompt);
    if (reply == null) child.stdin.end();
    else child.stdin.write(reply + '\n');
  });
  const [code] = await once(child, 'close');
  assert.equal(code, status, output);
  const explicit = args.some(a => a === '--undo' || a === '--agent' || a.startsWith('--agent='));
  assert.deepEqual(prompts, answers.map((_, i) => i || explicit ? 'y/N' : 'all'), output);
  return output;
}
