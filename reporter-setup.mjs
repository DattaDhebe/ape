import { regressionHash, regressionPath } from './profiles/regression-reporter.mjs';
import { isUtf8 } from 'node:buffer';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const manifest = 'package.json';
const reporter = 'ape-reporter.mjs';
const receipt = '.ape-reporter.json';
const command = 'node --test';
const flag = ' --test-reporter=./' + reporter;
const sizeLimit = 1024 * 1024;
const help = [
  'Usage: ape reporter [--sample] [--regression checks/extra.mjs] [--target DIR] [--dry-run | --check | --yes]',
  '       ape reporter --undo [--target DIR] [--dry-run | --yes]',
  '',
  'Use a trusted project with "node --test", optionally followed by --test-concurrency=N',
  'and relative .test or .spec files, e.g. node --test --test-concurrency=1 test/*.test.js',
  'Preview by default. Pass --yes to write or --check to verify the installed files.',
  'This changes npm test for everyone using this checkout. Setup runs no project scripts.',
  'The compact reporter hides ordinary pass lines. Keep full output if you need them.',
  'Use --sample to show the first 12 ordinary passes and a notice when more are hidden.',
  'Optional --regression FILE runs a trusted second Node suite after a complete pass.',
  'Review the file and everything it loads. Tests run with your permissions on npm test.',
  'Keep it outside normal discovery, for example checks/extra.mjs. Empty, skipped or TODO runs fail.',
  'Both modes keep failures, diagnostics and totals. Undo before changing modes.',
  'Use the same APE version for undo. Avoid concurrent edits to the project.',
].join('\n');

// Only recognize a short list of existing Node test arguments. Do not
// interpret shell syntax, enumerate files or expand globs during setup.
function selection(suffix) {
  if (!suffix) return true;
  if (!suffix.startsWith(' ') || /[^ a-zA-Z0-9_./=*-]/.test(suffix)) return false;
  const args = suffix.slice(1).split(' ');
  if (/^--test-concurrency=[1-9]\d{0,2}$/.test(args[0])) args.shift();
  return args.every(arg => {
    const parts = arg.replace(/^\.\//, '').split('/');
    const file = parts.pop();
    if (!/^(?:[a-zA-Z0-9_][a-zA-Z0-9_.-]*|\*)\.(?:test|spec)\.[cm]?js$/.test(file)) return false;
    // Keep wildcard expansion under an explicit relative path, so even a
    // filename beginning with a dash cannot turn into an additional option.
    if (file.startsWith('*') && !arg.includes('/')) return false;
    return parts.every((p, i) => p === '**' ? i === parts.length - 1 && (i > 0 || arg.startsWith('./')) :
      /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(p) && !p.endsWith('.'));
  });
}

// Map the decoded ASCII prefix back to the source token. The command can
// contain JSON escapes. Insert before any filenames and keep all original
// manifest bytes (including the spellings of the paths) reversible.
function prefixLength(token) {
  let offset = 1;
  for (let i = 0; i < command.length; i++) {
    offset += token[offset] !== '\\' ? 1 : token[offset + 1] === 'u' ? 6 : 2;
  }
  return offset;
}

// Validate the whole document, then scan only strings and container boundaries.
// JSON.parse alone collapses duplicate keys. Re-serializing the object would
// also change unrelated whitespace, escapes, numeric literals and key ordering.
function scriptPosition(text, installed) {
  try { JSON.parse(text.replace(/^\uFEFF/, '')); }
  catch { throw new Error('Invalid JSON in package.json.'); }
  const stack = [];
  let found;
  for (const match of text.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?|[\[\]{}]/g)) {
    const [token, colon] = match;
    if (token === '{' || token === '[') {
      stack.push({ seen: new Set() });
    } else if (token === '}' || token === ']') {
      stack.pop();
    } else {
      const value = JSON.parse(colon ? token.slice(0, -colon.length) : token);
      if (colon) {
        const frame = stack.at(-1);
        if (frame.seen.has(value)) throw new Error('Duplicate key in package.json.');
        frame.seen.add(value);
        frame.key = value;
      } else if (stack.length === 2 && stack[0].key === 'scripts' && stack[1].key === 'test') {
        const prefix = command + (installed ? flag : '');
        const suffix = value.slice(prefix.length);
        if (!value.startsWith(prefix) || !selection(suffix)) break;
        const offset = match.index + prefixLength(token);
        if (installed && !text.startsWith(flag, offset)) throw new Error('Reporter flag changed.');
        found = { offset, suffix };
        continue;
      }
      if ([reporter, receipt].some(file => value.toLowerCase().includes(file))) {
        throw new Error('Another reference to a managed reporter file exists in package.json.');
      }
    }
  }
  if (!found) throw new Error(installed ? 'The installed test script changed.' :
    'Expected node --test with supported test options or file selections. See ape reporter --help.');
  return found;
}

function directory(root) {
  for (let dir = root; ; dir = dirname(dir)) {
    if (!fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
      throw new Error('Choose an existing project directory without links.');
    }
    if (dir === dirname(dir)) return;
  }
}

// Node 22.12 on Windows can omit the volume ID from lstat.
const same = (a, b) => a.ino === b.ino &&
  (a.dev === b.dev || process.platform === 'win32' && a.dev === 0n);
function regular(stat, name) {
  if (!stat.isFile() || stat.nlink !== 1n || stat.size > sizeLimit) {
    throw new Error('Expected a regular file without links up to 1 MiB at ' + name);
  }
}

function read(root, name) {
  directory(root);
  const path = join(root, name);
  const before = fs.lstatSync(path, { bigint: true, throwIfNoEntry: false });
  if (!before) return null;
  regular(before, name);
  const fd = fs.openSync(path, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
  try {
    const stat = fs.fstatSync(fd, { bigint: true });
    regular(stat, name);
    if (!same(before, stat)) throw new Error('File changed at ' + name);
    return { stat, data: fs.readFileSync(fd) };
  } finally {
    fs.closeSync(fd);
  }
}

function verify(root, name, expected) {
  const current = read(root, name);
  if (expected ? !current || !same(current.stat, expected.stat) || current.stat.mode !== expected.stat.mode ||
      !current.data.equals(expected.data) : current) {
    throw new Error('File changed during setup at ' + name);
  }
}

function create(root, name, data, mode) {
  directory(root);
  const path = join(root, name);
  const fd = fs.openSync(path, 'wx', 0o600);
  let stat;
  try {
    stat = fs.fstatSync(fd, { bigint: true });
    fs.writeFileSync(fd, data);
    fs.fchmodSync(fd, mode);
    fs.fsyncSync(fd);
    return { stat: fs.fstatSync(fd, { bigint: true }), data };
  } catch (error) {
    // Only remove our own partial write. Leave any intervening edits alone.
    const part = stat && read(root, name);
    if (part && same(part.stat, stat) && part.data.equals(data.subarray(0, part.data.length))) fs.unlinkSync(path);
    throw error;
  } finally {
    fs.closeSync(fd);
  }
}

// Stage package.json beside the original before replacing it. New files and
// files restored during rollback always require an unoccupied destination.
function change(root, name, before, after) {
  verify(root, name, before);
  if (!after) {
    fs.unlinkSync(join(root, name));
    return null;
  }
  const mode = Number((after.stat?.mode ?? before?.stat.mode ?? after.mode ?? 0o600n) & 0o777n);
  if (!before) return create(root, name, after.data, mode);
  const temp = '.ape-reporter-' + randomUUID() + '.tmp';
  const staged = create(root, temp, after.data, mode);
  try {
    verify(root, temp, staged);
    verify(root, name, before);
    fs.renameSync(join(root, temp), join(root, name));
    return staged;
  } catch (error) {
    verify(root, temp, staged);
    fs.unlinkSync(join(root, temp));
    throw error;
  }
}

const sha = data => createHash('sha256').update(data).digest('hex');

export async function setupReporter(args) {
  const { values, tokens } = parseArgs({ args, tokens: true, options: {
    sample: { type: 'boolean' }, regression: { type: 'string' },
    target: { type: 'string' }, 'dry-run': { type: 'boolean' }, check: { type: 'boolean' },
    yes: { type: 'boolean' }, undo: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) return console.log(help);
  if (tokens.some(t => t.kind !== 'option') || new Set(tokens.map(t => t.name)).size !== tokens.length ||
      [values.check, values['dry-run'], values.yes].filter(Boolean).length > 1 ||
      (values.undo && values.check) || !(values.target ?? '.').trim()) throw new Error(help);
  const root = resolve(values.target ?? '.');
  const pkg = read(root, manifest);
  const prior = read(root, receipt);
  const copy = read(root, reporter);
  if (!pkg || !isUtf8(pkg.data)) throw new Error('Expected an existing UTF-8 package.json.');
  if (!prior && (values.undo || values.check)) throw new Error('No recorded reporter setup.');
  if (!prior && copy) throw new Error('Refusing to replace an existing ' + reporter);
  const text = pkg.data.toString('utf8');
  const { offset, suffix } = scriptPosition(text, !!prior);
  const original = prior ? Buffer.from(text.slice(0, offset) + text.slice(offset + flag.length)) : pkg.data;
  const installed = prior ? pkg.data : Buffer.from(text.slice(0, offset) + flag + text.slice(offset));
  if (installed.length > sizeLimit) throw new Error('Updated package.json would exceed 1 MiB.');
  // The installed file may travel with the project. Include the same
  // license as the standalone download, without a dependency on APE.
  const content = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8').trimEnd();
  const licensed = path => Buffer.from(content(path) + '\n\n/*\n' + content('./LICENSE') + '\n*/\n');
  const compact = licensed('./reporter.mjs');
  // Match a known, bundled file before accepting an existing installation.
  // Receipts are data only. No module is ever imported from the project.
  let saved;
  if (prior) {
    try { saved = JSON.parse(prior.data); } catch { /* checked below */ }
    if (![1, 2].includes(saved?.version) || (saved.version === 2 &&
        (!regressionPath(saved.regression) || typeof saved.sample !== 'boolean' ||
         typeof saved.suite !== 'string' || !/^[a-f0-9]{64}$/.test(saved.suite)))) {
      throw new Error('Reporter setup changed. Review local edits and verify the APE version.');
    }
  }
  const extra = prior ? saved.version === 2 ? saved.regression : undefined : values.regression;
  if (values.regression !== undefined && values.regression !== extra) {
    throw new Error('Undo the existing reporter setup before changing its regression suite.');
  }
  const sampled = !!(values.sample || (prior && (extra ? saved.sample : !copy?.data.equals(compact))));
  const mode = sampled ? './profiles/sample-reporter.mjs' : './reporter.mjs';
  let source = sampled ? licensed(mode) : compact;
  let policy;
  if (extra !== undefined) {
    const suite = prior ? saved.suite : regressionHash(root, extra);
    policy = { regression: extra, suite, sample: sampled };
    // Bundle a standalone, reviewable reporter with the exact approved path
    // and digest. The runtime never reads a path from the receipt or argv.
    const render = content(mode).replace('export default async function* report(', 'async function* report(');
    source = Buffer.from(render + '\n\n' + content('./profiles/regression-reporter.mjs') +
      '\n\nexport default regressionReporter(report, ' + JSON.stringify(extra) + ', ' + JSON.stringify(suite) +
      ', ' + JSON.stringify(suffix) + ');\n\n/*\n' + content('./LICENSE') + '\n*/\n');
  }
  const record = Buffer.from(JSON.stringify({
    version: policy ? 2 : 1, original: sha(original), installed: sha(installed), reporter: sha(source), ...policy,
  }, null, 2) + '\n');
  if (prior) {
    if (!copy?.data.equals(source) || !prior.data.equals(record)) {
      throw new Error('Reporter setup changed. Review local edits and verify the APE version.');
    }
    if (!values.undo) {
      if (policy && regressionHash(root, extra) !== policy.suite) {
        throw new Error('Regression file changed. Review it before undoing and setting up again.');
      }
      if (policy) console.log('Verified regression file', extra);
      return console.log('Verified the reporter, receipt and npm test script.',
        sampled ? 'Showing the first 12 ordinary passes.' : 'Hiding ordinary passes.');
    }
  }
  const plan = values.undo ? [
    [manifest, pkg, { data: original }], [reporter, copy, null], [receipt, prior, null],
  ] : [
    [reporter, null, { data: source, mode: 0o600n | (pkg.stat.mode & 0o044n) }],
    [receipt, null, { data: record }], [manifest, pkg, { data: installed }],
  ];
  for (const [name, before] of plan) {
    if (before && !(before.stat.mode & 0o222n)) throw new Error('Read-only file at ' + name);
  }
  console.log('Project', root);
  console.log(values.undo ? 'Remove' : 'Create', reporter, 'and', receipt);
  console.log('Set package.json scripts.test to', command + (values.undo ? '' : flag) + suffix);
  if (!values.undo) console.log(sampled
    ? 'Show the first 12 ordinary passes, then hide additional ones for everyone running npm test here.'
    : 'This hides ordinary passing test lines for everyone running npm test here.');
  if (!values.undo && policy) {
    console.log('After a complete pass, npm test also runs', extra, 'with your permissions.');
    console.log('Review this file and its imports first. Every selected file must register tests.');
    console.log('Empty, skipped, TODO or filtered runs fail. Use npm test without extra arguments or NODE_OPTIONS.');
  }
  if (!values.yes) return console.log('Preview only. Pass --yes to apply.');
  const done = [];
  try {
    for (const [name, before, after] of plan) {
      done.push([name, change(root, name, before, after), before]);
    }
    for (const [name, expected] of done) verify(root, name, expected);
    if (!values.undo && policy && regressionHash(root, extra) !== policy.suite) throw new Error('Regression file changed during setup.');
  } catch (error) {
    for (const step of done.reverse()) {
      try { change(root, ...step); }
      catch { console.error('Review interrupted reporter setup at', step[0]); }
    }
    throw error;
  }
  console.log(values.undo ? 'Restored the original test script.' : 'Reporter ready for npm test.');
}
