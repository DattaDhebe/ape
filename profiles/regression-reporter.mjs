// This module is bundled into the installed reporter only on explicit opt-in.
// The trusted project owns the test code and its imports. Setup never loads it.
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from 'node:test';

export function regressionPath(name) {
  if (typeof name !== 'string' || name.length > 240) return false;
  const parts = name.split('/');
  const last = parts.at(-1);
  // Keep this suite outside both default Node discovery and the installer's
  // supported explicit *.test and *.spec selections.
  return parts.every(p => /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(p) && !p.endsWith('.') &&
    !/^(test|node_modules)$/i.test(p) && !/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(p)) &&
    /\.(?:mjs|cjs|js)$/.test(last) && !/^(?:test-|ape-reporter\.)|(?:^|[._-])(?:test|spec)\.[^.]+$/i.test(last);
}

export function regressionHash(root, name) {
  if (!regressionPath(name)) throw Error('Choose a separate Node suite outside test discovery, e.g. checks/extra.mjs.');
  const invalid = () => Error('Use an ordinary, unlinked regression file up to 1 MiB with exact path spelling.');
  for (let path = root; ; path = dirname(path)) {
    if (!lstatSync(path).isDirectory()) throw invalid();
    if (path === dirname(path)) break;
  }
  let path = root;
  for (const part of name.split('/')) {
    if (!lstatSync(path).isDirectory() || !readdirSync(path).includes(part)) throw invalid();
    path = join(path, part);
  }
  const stat = lstatSync(path, { bigint: true });
  if (!stat.isFile() || stat.nlink !== 1n || stat.size > 1048576n || !stat.size) throw invalid();
  // Older Node 22 on Windows reports dev=0 for lstat and a volume ID for fstat.
  const matches = s => (stat.dev === s.dev || (process.platform === 'win32' && stat.dev === 0n)) &&
    ['ino', 'size', 'ctimeNs', 'mtimeNs', 'nlink'].every(k => stat[k] === s[k]);
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    if (!matches(fstatSync(fd, { bigint: true }))) throw invalid();
    const data = readFileSync(fd);
    if (!matches(fstatSync(fd, { bigint: true })) || !matches(lstatSync(path, { bigint: true }))) throw invalid();
    return createHash('sha256').update(data).digest('hex');
  } finally { closeSync(fd); }
}

// Inspect structured events before rendering. Node may count an empty file
// as a pass in its final tally. Require the same number of real file tests.
async function* observeTests(stream, state) {
  let pending;
  for await (const event of stream) {
    const { type, data } = event;
    // Skipped and TODO suites can be missing from Node's summary counts.
    if (type === 'test:fail' || (type === 'test:pass' && (data.skip !== undefined || data.todo !== undefined))) {
      state.incomplete = true;
    }
    if (type === 'test:summary' && data.file !== undefined) {
      if (data.success === true) state.cases += data.counts.tests;
    }
    if (type === 'test:plan' && !data.file && data.nesting === 0 && !pending) pending = [];
    if (pending && type === 'test:diagnostic' && !data.file && data.nesting === 0 && pending.length < 8) {
      pending.push(event);
      continue;
    }
    if (type === 'test:summary' && data.file === undefined) {
      const { success, counts: c, duration_ms } = data;
      state.complete = !state.incomplete && success === true && c.tests > 0 && c.tests === c.passed && c.tests === state.cases &&
        ['failed', 'skipped', 'cancelled', 'todo'].every(k => c[k] === 0);
      // Replace only a complete, known Node trailer on success. Never
      // interpret user output or hide unusual diagnostics and failures.
      const lines = ['tests ' + c.tests, 'suites ' + c.suites, 'pass ' + c.passed, 'fail 0',
        'cancelled 0', 'skipped 0', 'todo 0', 'duration_ms ' + duration_ms];
      if (state.complete && pending?.length === lines.length &&
          pending.every((e, i) => e.data.message === lines[i] && (!e.data.level || e.data.level === 'info'))) {
        const first = pending[0];
        yield { type: first.type, data: { ...first.data,
          message: c.passed + '/' + c.tests + ' passed' + (c.suites ? ', ' + c.suites + ' suites' : '') } };
        pending = undefined;
      }
    }
    if (pending?.length) {
      yield* pending;
      pending = undefined;
    }
    yield event;
  }
  if (pending) yield* pending;
}

// A CLI filter can apply to run() too, with zero skipped tests in Node's
// summary. Only the original command can produce a combined result. On Unix
// the shell may already have expanded a project glob into several filenames.
function fullSelection(suffix) {
  const expected = suffix.trim().split(' ').filter(Boolean);
  const options = ['--test', '--test-reporter=./ape-reporter.mjs'];
  if (expected[0]?.startsWith('--test-concurrency=')) options.push(expected.shift());
  if (process.env.NODE_OPTIONS?.trim() || process.execArgv.length !== options.length ||
      options.some((value, i) => value !== process.execArgv[i])) return false;
  const files = process.argv.slice(1);
  if (!expected.some(p => p.includes('*'))) {
    return files.length === expected.length && files.every((file, i) => file === expected[i]);
  }
  // The setup grammar allows only a final *.test or *.spec pattern and
  // an optional ** directory. Every expansion must still belong to it.
  const selections = expected.map(pattern => {
    const literal = pattern.replaceAll('.', '\\.').replaceAll('**/', '(?:[^/]+/)*').replace(/\*\\\./g, '[^/]*\\.');
    return new RegExp('^' + literal + '$');
  });
  return files.every(f => selections.some(p => p.test(f))) && selections.every(p => files.some(f => p.test(f)));
}

export function regressionReporter(render, name, hash, suffix) {
  return async function* check(source) {
    const root = process.cwd();
    function approved() {
      try {
        return dirname(fileURLToPath(import.meta.url)) === root && regressionHash(root, name) === hash;
      } catch { return false; }
    }
    if (!fullSelection(suffix)) {
      yield* render(source);
      process.exitCode = 1;
      yield 'APE regression skipped. Use the installed npm test without extra arguments or NODE_OPTIONS.\n';
      return;
    }
    const ready = approved();
    const focused = { cases: 0 };
    yield* render(observeTests(source, focused));
    if (!focused.complete || process.exitCode) {
      process.exitCode = 1;
      yield 'APE regression skipped. The focused suite needs a complete pass with real tests.\n';
      return;
    }
    if (!ready || !approved()) {
      process.exitCode = 1;
      yield 'APE regression unavailable. Review the approved file and run ape reporter --check.\n';
      return;
    }
    const extra = { cases: 0 };
    yield 'APE regression · ' + name + '\n';
    yield* render(observeTests(run({ files: [join(root, name)], timeout: 20000 }), extra));
    if (!extra.complete || !approved()) {
      process.exitCode = 1;
      yield 'APE regression failed or incomplete. Check the suite and any file changes.\n';
    }
  };
}
