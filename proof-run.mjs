import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import {
  closeSync, constants, fstatSync, lstatSync, openSync, readSync, readdirSync, realpathSync,
} from 'node:fs';
import { basename, delimiter, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { repairProof } from './profiles/repair-proof.mjs';
import { testLine } from './profiles/verified-save.mjs';

const usage = 'Usage: ape-proof run --target src/cart.js --test test/cart.test.mjs [--regression test/other.test.mjs] [--guard PATH]... [--before] [--require-failure] [--yes] -- PROGRAM [args...]';
const help = usage + '\n\n' +
  'Preview one foreground command and local Node.js tests in a trusted Git root.\n' +
  'Use ordinary unlinked relative paths with forward slashes. Choose a trusted executable outside the project.\n' +
  'With --yes the agent inherits your terminal and environment. Arguments pass through unchanged, without a shell.\n' +
  'Review every test and the code it loads. They execute with your permissions. This is not a sandbox.\n' +
  'Optional --before runs the test before launch. A final check requires exit 0 and a changed target.\n' +
  'Optional --require-failure implies --before. Require a Node assertion failure before launch and the same tests passing afterward.\n' +
  'Repeat --guard PATH to check that a helper or fixture stays unchanged at each checkpoint.\n' +
  'Optional --regression adds a second suite only after all focused tests pass on the final file.\n' +
  'Only named files are checked for changes. Stop other writers until the receipt appears.\n' +
  'The wrapper cannot see manual test calls or individual edits, or tell what the agent observed.';

class Refusal extends Error {}
function refuse(message) { throw new Refusal(message); }
const win = process.platform === 'win32';
const inspect = path => lstatSync(path, { throwIfNoEntry: false });
const digest = data => createHash('sha256').update(data).digest('hex');

function options(args) {
  const i = args.indexOf('--');
  if (i < 1 || !args[i + 1]) refuse(usage);
  const str = { type: 'string' }, bool = { type: 'boolean' };
  let parsed;
  try {
    parsed = parseArgs({ args: args.slice(0, i), tokens: true, options: {
      target: str, test: str, regression: str, before: bool, yes: bool,
      'require-failure': bool, guard: { type: 'string', multiple: true },
    } });
  } catch { refuse(usage); }
  const { values, tokens } = parsed;
  const single = tokens.filter(t => t.name !== 'guard');
  if (tokens.some(t => t.kind !== 'option') || new Set(single.map(t => t.name)).size !== single.length ||
      !values.target || !values.test || values.regression === '' || args.some(a => a.includes('\0'))) refuse(usage);
  const strict = !!values['require-failure'];
  return { ...values, strict, before: strict || !!values.before, command: args[i + 1], tail: args.slice(i + 2) };
}

// Never search the working directory or run through a platform shell.
// A trusted executable may be a Node entry point on Unix.
export function resolveProgram(root, name) {
  const invalid = 'Use a trusted executable outside the project. Shell wrappers and .cmd or .bat files are unsupported.';
  const shell = file => /^(?:cmd|powershell|pwsh|sh|ash|bash|dash|zsh|csh|tcsh|ksh|fish|env|wscript|cscript)(?:\.exe)?$/i.test(basename(file)) ||
    /\.(?:cmd|bat|ps1|sh|vbs)$/i.test(file);
  if (shell(name) || /[\x00-\x1f\x7f]/.test(name)) refuse(invalid);
  let candidates;
  if (isAbsolute(name)) candidates = [name];
  else {
    if (!/^[a-z0-9][a-z0-9_.+-]*$/i.test(name)) refuse(invalid);
    const exe = win && !/\.exe$/i.test(name) ? name + '.exe' : name;
    candidates = (process.env.PATH ?? '').split(delimiter).filter(isAbsolute).map(dir => join(dir, exe));
  }
  for (const candidate of candidates) {
    if (!inspect(candidate)) continue;
    const file = realpathSync(candidate);
    const rel = relative(root, file);
    const stat = inspect(file);
    if (!stat?.isFile() || shell(file) || !isAbsolute(rel) && !rel.startsWith('..' + sep) ||
        (win ? !/\.exe$/i.test(file) : !(stat.mode & 0o111))) refuse(invalid);
    if (!win) {
      const fd = openSync(file, 'r');
      try {
        const head = Buffer.alloc(256);
        const line = head.subarray(0, readSync(fd, head)).toString().split('\n')[0];
        if (line.startsWith('#!') && !/^#!\s*(?:\/usr\/bin\/env node|\/[^\s]+\/node)$/.test(line)) refuse(invalid);
      } finally { closeSync(fd); }
    }
    return file;
  }
  refuse('Program or Git executable not found. ' + invalid);
}

function pathParts(path) {
  const parts = path.split('/');
  if (path.length > 240 || parts.some(p => !/^[a-z0-9_][a-z0-9_.-]*$/i.test(p) || p.endsWith('.') ||
      /^(?:con|aux|prn|nul|com\d|lpt\d)(?:\.|$)/i.test(p))) {
    refuse('Use plain project-relative file names with forward slashes.');
  }
  return parts;
}

const environment = () => Object.fromEntries(['SystemRoot', 'WINDIR', 'PATH', 'PATHEXT', 'TEMP', 'TMP', 'TMPDIR', 'LANG']
  .filter(k => process.env[k]).map(k => [k, process.env[k]]));

function file(root, parts) {
  let path = root;
  for (const part of parts) {
    if (!inspect(path)?.isDirectory() || inspect(join(path, '.git')) && path !== root) {
      refuse('Linked directories and nested checkouts are unsupported.');
    }
    const matches = readdirSync(path).filter(n => n.toLowerCase() === part.toLowerCase());
    if (matches.length !== 1 || matches[0] !== part) refuse('Check file names and capitalization.');
    path = join(path, part);
  }
  const bad = 'Use ordinary unlinked files no larger than 4 MiB.';
  const stat = lstatSync(path, { bigint: true });
  if (!stat.isFile() || stat.nlink !== 1n || stat.size > 4194304n) refuse(bad);
  const identity = s => [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs, s.nlink].join(':');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    // On older Windows builds lstat can report device 0 for a regular
    // file. Use the opened handle's volume for those path comparisons
    // and retain the full handle identity across all checkpoints.
    const opened = fstatSync(fd, { bigint: true });
    const nameIdentity = s => win && s.dev === 0n ? identity({ ...s, dev: opened.dev }) : identity(s);
    const id = identity(opened);
    const same = () => id === nameIdentity(stat) && id === identity(fstatSync(fd, { bigint: true }));
    if (!same()) refuse(bad);
    const bytes = Buffer.alloc(Number(stat.size));
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, offset);
      if (!count) refuse(bad);
      offset += count;
    }
    if (!same() || identity(lstatSync(path, { bigint: true })) !== identity(stat)) refuse(bad);
    const hash = digest(bytes);
    return { hash, revision: digest(id + ':' + hash) };
  } finally { closeSync(fd); }
}

function project(root, target, test, regression, guard) {
  const tests = regression ? [test, regression] : [test];
  const paths = [target, ...tests, ...guard];
  const parts = paths.map(pathParts);
  if (new Set(paths.map(p => p.toLowerCase())).size !== paths.length) {
    refuse('Choose distinct files for the target, tests and guards.');
  }
  if (tests.some(path => !/\.(?:js|mjs|cjs)$/.test(path))) {
    refuse('Choose a distinct .js, .mjs or .cjs Node test file.');
  }
  const git = resolveProgram(root, 'git');
  return () => {
    for (let path = root; ; path = dirname(path)) {
      if (!inspect(path)?.isDirectory()) refuse('Linked project roots are unsupported.');
      if (dirname(path) === path) break;
    }
    if (!inspect(join(root, '.git'))?.isDirectory() || !inspect(join(root, '.git/HEAD'))?.isFile() ||
        !inspect(join(root, '.git/objects'))?.isDirectory()) refuse('Start in an ordinary trusted Git root.');
    const [source, ...fixed] = parts.map(path => file(root, path));
    const suite = fixed.map(s => s.revision).join(':');
    const ignored = spawnSync(git, ['-c', 'core.fsmonitor=false', 'check-ignore', '--no-index', '--', ...paths],
      { cwd: root, stdio: 'ignore', env: environment(), windowsHide: true, timeout: 5000 });
    if (ignored.status !== 1) refuse('Check Git availability and ignore rules. All named files must be visible.');
    return { hash: source.hash, suite, revision: digest(source.revision + suite) };
  };
}

// Accept only a complete Node TAP trailer consistent with the process exit.
// A skipped, cancelled or TODO case cannot contribute to a passing receipt.
function summary(output, code, suite, strict) {
  let tap = output.replaceAll('\r\n', '\n');
  let proof;
  if (strict) {
    proof = /^APE-PROOF ([a-f0-9]{64}) (\d+) (\d+)\n$/m.exec(tap);
    if (!proof || proof.index + proof[0].length !== tap.length) return null;
    tap = tap.slice(0, proof.index);
  }
  const trailer = /\n1\.\.\d+\n# tests (\d+)\n# suites \d+\n# pass (\d+)\n# fail (\d+)\n# cancelled (\d+)\n# skipped (\d+)\n# todo (\d+)\n# duration_ms [\d.]+\n$/.exec(tap);
  if (!tap.startsWith('TAP version 13\n') || !trailer || tap.split('\n# tests ').length !== 2) return null;
  const [total, passed, failed, cancelled, skipped, todo] = trailer.slice(1).map(Number);
  // Node can report the file itself as a passing test when it registered
  // no cases. Reject that ambiguous result, including TAP-escaped paths.
  if (total === 1) {
    const name = /^# Subtest: (.+)$/m.exec(tap)?.[1].replace(/\\+/g, '/').replace(/^\.\//, '');
    if (!name || name === suite || name.endsWith('/' + suite)) return null;
  }
  const counts = { total, passed, failed, cancelled, skipped, todo };
  if (code !== Number(!!(failed || cancelled)) || !testLine(counts, 'current')) return null;
  if (strict && (total !== Number(proof[2]) || failed !== Number(proof[3]) || skipped || todo || cancelled)) return null;
  return { counts, fingerprint: proof?.[1] };
}

function runChild(command, args, root, signal, testing, strict = false) {
  if (signal.aborted) refuse('Cancelled.');
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: root, windowsHide: true, shell: false, stdio: testing ? ['ignore', 'pipe', 'pipe'] : 'inherit',
      env: testing ? environment() : process.env,
    });
    let timer, closed = false, size = 0;
    const chunks = [];
    function done(value) {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      resolve(value);
    }
    function cancel() {
      if (closed) return;
      child.kill('SIGKILL');
      child.stdout?.destroy();
      child.stderr?.destroy();
      done(null);
    }
    signal.addEventListener('abort', cancel, { once: true });
    child.on('error', () => done(null));
    child.on('close', code => {
      if (!testing || code === null) return done(code);
      done(summary(Buffer.concat(chunks).toString('utf8'), code, args.at(-1), strict));
    });
    if (testing) {
      timer = setTimeout(cancel, 30000);
      for (const stream of [child.stdout, child.stderr]) {
        stream.on('error', cancel);
        stream.on('data', data => {
          if ((size += data.length) > 1024 * 1024) cancel();
          else if (stream === child.stdout) chunks.push(data);
        });
      }
    }
  });
}

export async function runProject(args) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
    console.log(help);
    return 0;
  }
  const controller = new AbortController();
  const { signal } = controller;
  const cancel = () => controller.abort();
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP', ...(win ? ['SIGBREAK'] : [])];
  let ready = false, proof;
  try {
    const { target, test, regression, guard = [], before, strict, yes, command, tail } = options(args);
    const root = process.cwd();
    const executable = resolveProgram(root, command);
    const inspectProject = project(root, target, test, regression, guard);
    const initial = inspectProject();
    if (!yes) {
      console.log('Preview only. No agent or tests started.\nTarget ' + target + '\nNode test ' + test +
        '\nTiming ' + (before ? 'before launch and ' : '') + 'after successful exit with a changed target.' +
        (strict ? '\nRequire a Node assertion failure before launch and the same tests passing afterward.' : '') +
        guard.map(path => '\nGuard ' + path).join('') +
        (regression ? '\nRegression test ' + regression + ' only after the final focused tests pass.' : '') +
        '\nProgram ' + JSON.stringify(executable) + ' with ' + tail.length + ' arguments (hidden).' +
        '\nReview each test and all code it loads. Add --yes before -- to authorize execution with your permissions.');
      return 0;
    }
    ready = true;
    for (const name of signals) process.on(name, cancel);
    let checkpoint = initial, starting, ending;
    function revision() {
      const snapshot = inspectProject();
      if (snapshot.revision !== checkpoint.revision || snapshot.suite !== initial.suite) refuse('Project changed.');
      return snapshot.revision;
    }
    async function checkSuite(path) {
      revision();
      const reporter = strict ? new URL('./proof-reporter.mjs', import.meta.url).href : 'tap';
      const result = await runChild(process.execPath,
        ['--test', '--test-reporter=' + reporter, '--test-timeout=20000', '--', path], root, signal, true, strict);
      revision();
      return result;
    }
    proof = repairProof({ approved: true, before, signal, revision, async check() {
      const result = await checkSuite(test);
      if (before && !starting) starting = result;
      else ending = result;
      return result?.counts;
    } });
    // One opaque process occupies the entire edit window. The host cannot
    // infer manual tests, which writes occurred or what the model observed.
    const code = await proof.save(async () => {
      revision();
      if (signal.aborted || before && !starting) {
        refuse('Unable to verify the starting test run. Agent not launched.' +
          (strict ? ' Check for a complete Node assertion failure and use an up-to-date Node.js 22 or 24 release.' : ''));
      }
      if (strict && !starting.counts.failed) refuse('No failing assertion in the starting tests. Agent not launched.');
      const exit = await runChild(executable, tail, root, signal, false);
      if (exit !== 0 || signal.aborted) return exit;
      checkpoint = inspectProject();
      if (checkpoint.suite !== initial.suite) {
        refuse((guard.length ? 'Test or guarded file' : 'Test file') + ' changed. No final test run.');
      }
      if (checkpoint.hash === initial.hash) refuse('Target unchanged. No final test run.');
      return exit;
    });
    if (code !== 0 || signal.aborted) {
      console.error('Agent did not complete successfully. No final test run.');
      return code || 1;
    }
    const result = await proof.finish(true);
    if (!result?.after || signal.aborted) refuse('Verification unavailable. Check file changes, test limits and the test runner.');
    if (before && result.before?.counts.total !== result.after.counts.total) {
      refuse('Test count changed between runs. Review the suite before comparing results.');
    }
    if (strict && starting.fingerprint !== ending.fingerprint) {
      refuse('Registered tests changed between runs. No verified result.');
    }
    const passed = result.after.counts.total === result.after.counts.passed;
    if (!regression) {
      console.error(result.text);
      return passed ? 0 : 1;
    }
    if (!passed) {
      console.error(result.text + '\nRegression test skipped because the focused run did not pass.');
      return 1;
    }
    // Do not issue a passing receipt for an outdated file. Both suites
    // must see the same target and both original test files.
    const counts = (await checkSuite(regression))?.counts;
    if (!counts || signal.aborted) refuse('Regression test unavailable. No verified result.');
    console.error(result.text + '\nHost · Regression · ' + testLine(counts, 'current'));
    return counts.total === counts.passed ? 0 : 1;
  } catch (error) {
    console.error(error instanceof Refusal ? error.message : 'Verification unavailable. Review paths and access.');
    return ready ? 1 : 2;
  } finally {
    proof?.close();
    for (const name of signals) process.off(name, cancel);
  }
}
