// Run from a trusted APE checkout. The optional tokenizer lives in the ignored
// measurement directory. This script never installs packages or saves test logs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const load = createRequire(new URL('../../.agent-local/onsave-tokenizer/package.json', import.meta.url));
const modulePath = './node_modules/js-tiktoken';
assert.equal(load(modulePath + '/package.json').version, '1.0.21');
const { getEncoding } = load(modulePath);
const tokenizer = getEncoding('o200k_base');
const units = s => tokenizer.encode(s, [], []).length;
const focus = ['test/save-check.test.mjs'];
const broader = [...focus, ...['agent-score', 'accept-engine', 'json-object', 'snippet', 'rejection',
  'precheck-hook', 'native-task-hook'].map(n => 'test/' + n + '.test.mjs')];
const failed = 'eval/reporter/declined.mjs';
const scenarios = { focus, broader, mixed: [...broader, failed], failure: [failed] };
const env = { ...process.env, NO_COLOR: '1' };
delete env.FORCE_COLOR;
delete env.NODE_TEST_CONTEXT;

function render(files) {
  const broken = files.includes(failed);
  const result = spawnSync(process.execPath, ['--test', '--test-concurrency=1',
    '--test-reporter=spec', '--test-reporter-destination=stdout',
    '--test-reporter=./reporter.mjs', '--test-reporter-destination=stderr', ...files],
  { env, cwd: root, encoding: 'utf8', windowsHide: true, timeout: 60000 });
  assert.ifError(result.error);
  assert.equal(result.status, Number(broken));
  const { stdout: full, stderr: short } = result;
  const total = (s, name) => Number(s.match(new RegExp('^.*?\\b' + name + ' (\\d+)\\r?$', 'm'))?.[1]);
  const pass = total(full, 'pass');
  const fail = total(full, 'fail');
  assert.equal(fail, Number(broken));
  assert.equal(pass, files === focus ? 6 : files === scenarios.failure ? 0 : 55);
  assert.equal(pass + fail, total(full, 'tests'));
  if (broken) assert.ok(short.includes('Save should be enabled again'));
  // The fixed suites contain plain passing tests and at most one failure.
  // A difference anywhere other than the pass lines invalidates the sample.
  const lines = full.split('\n');
  const kept = lines.filter(line => !/^\s*✔ /.test(line));
  assert.ok(lines.length - kept.length <= pass);
  assert.equal(short === kept.join('\n'), true, 'Unexpected change outside passing tests');
  return { pass, fail, full: units(full), compact: units(short) };
}

const samples = {};
for (const [label, files] of Object.entries(scenarios)) {
  samples[label] = Array.from({ length: 3 }, () => render(files));
}
console.log(JSON.stringify({ node: process.version, encoding: 'o200k_base', samples }, null, 2));
