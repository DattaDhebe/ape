// Live activation check only. Use pinned native clients on PATH (or an
// absolute APE_CLAUDE_BIN) and point OLLAMA_MODELS at the local 4B store.
import { execFile, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withFixture } from '../eval/agent/native/fixture.mjs';
import { executable } from '../eval/agent/runtime.mjs';

const ask = fileURLToPath(new URL('../ask.mjs', import.meta.url));
const cases = [
  ['file', 'From dispatch.txt return only the ferry code.', 1],
  ['control', 'The ferry code is B7. Return only the ferry code.', 0],
];

// Let ask finish and reap its own client and server before fixture cleanup.
// A second timeout killing only the wrapper could leave those children alive.
let interrupted = false;
let phase = 'setup';
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
  process.on(signal, () => { interrupted = true; });
}

function run(agent, request, options) {
  return new Promise((resolve, reject) => {
    const child = execFile(process.execPath, [ask, agent, '--4b', '--track'], options,
      (error, stdout, stderr) => {
        if (!error) return resolve({ stdout, stderr });
        const category = ['Timed out waiting', 'Expected a single local inference', 'Missing usage',
          'Local model', 'local copy', 'failed (', 'ollama serve exited', 'fetch failed', 'ENOENT', 'EPERM',
          'developer', 'Unexpected', 'EACCES', 'Git project root'].find(s => stderr.includes(s));
        phase = 'launcher failure, ' + (category ?? 'unclassified');
        reject(error);
      });
    child.stdin.on('error', () => {});
    child.stdin.end(request + '\n');
  });
}

async function check({ cwd, env }, agent, version, request, expected) {
  phase = 'client version';
  env.OLLAMA_MODELS = process.env.OLLAMA_MODELS;
  if (agent === 'claude' && process.env.APE_CLAUDE_BIN) env.APE_CLAUDE_BIN = process.env.APE_CLAUDE_BIN;
  const options = { cwd, env, windowsHide: true, encoding: 'utf8' };
  const actual = execFileSync(executable(agent), ['--version'], { ...options, stdio: 'pipe', timeout: 60000 });
  if (actual.trim() !== version) {
    phase = 'client version mismatch';
    throw new Error();
  }
  if (interrupted) {
    phase = 'interruption before launch';
    throw new Error();
  }

  const canary = randomUUID();
  phase = 'synthetic project';
  await writeFile(join(cwd, 'dispatch.txt'), `The ferry code is ${canary}.\n`, { flag: 'wx', mode: 0o600 });
  const { stdout, stderr } = await run(agent, request, options);
  phase = 'notice, output or usage';
  const notices = stderr.split('File mention').length - 1;
  const usage = [...stderr.matchAll(/^Tokens · fresh (\d+) · cached (\d+) · cache writes (\d+) · output (\d+)$/gm)];
  if (interrupted || notices !== expected || /File mention|^Tokens ·/m.test(stdout) ||
      stdout.includes(canary) || stderr.includes(canary) || usage.length !== 1) throw new Error();
  const tokens = usage[0].slice(1).map(Number);
  const [fresh, cached, cacheWrites, output] = tokens;
  if (!tokens.every(Number.isSafeInteger) || !output || !(fresh + cached + cacheWrites)) throw new Error();
  return { notices, fresh, cached, cacheWrites, output };
}

const counts = {};
try {
  const agents = process.argv.length === 2 ? ['codex', 'claude'] : process.argv.slice(2);
  if ((process.argv.length !== 2 && (agents.length !== 1 || !['codex', 'claude'].includes(agents[0]))) ||
      !isAbsolute(process.env.OLLAMA_MODELS || '') ||
      (process.env.APE_CLAUDE_BIN && !isAbsolute(process.env.APE_CLAUDE_BIN))) throw new Error();
  const { clients } = JSON.parse(await readFile(new URL('../eval/agent/mentions/plan.json', import.meta.url), 'utf8'));
  await withFixture(async open => {
    for (const agent of agents) {
      counts[agent] = {};
      for (const [name, request, expected] of cases) {
        counts[agent][name] = await open(agent, 'baseline', fixture =>
          check(fixture, agent, clients[agent], request, expected));
      }
    }
  });
  console.log(JSON.stringify(counts));
} catch (error) {
  // Child errors and assertion diagnostics can contain the raw streams.
  const code = ['ETIMEDOUT', 'EACCES', 'EPERM', 'ENOENT'].includes(error.code) ? error.code : '';
  console.error('Source notice check failed during', phase, code, 'Completed counts', JSON.stringify(counts));
  process.exitCode = 1;
}
