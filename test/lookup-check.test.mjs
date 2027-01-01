import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../lookup-check.mjs', import.meta.url));
function run(mode, input = '', ...args) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [cli, mode, ...args], {
    cwd: new URL('.', import.meta.url), input, windowsHide: true, encoding: 'utf8',
  });
  assert.doesNotMatch(stdout + stderr, /SENSITIVE|Ivory|Cedar|XR27|YR92|PRIVATE/i);
  return { status, stdout, stderr };
}

const prefix = 'Keep rules in Français.\n\n';
const first = '## Ivory Hill\nCode XR27.\n';
const second = '## Cedar Lake\nCode YR92.\n';
const suffix = '\nSENSITIVE rules apply.\n';
const reference = first + second;
const guide = prefix + reference + suffix;
const lookup = { request: 'Exact code for Ivory Hill?', keep: 'Ivory Hill' };
const control = { request: 'Compare Cedar Lake and Ivory Hill.', keep: null };
const data = { guide, reference, cases: [lookup, control] };

test('help includes a working JSON example and sample question', () => {
  const help = run('--help');
  assert.equal(help.status, 0);
  assert.match(help.stdout, /stdin/);
  assert.match(help.stdout, /--sample/);
  assert.equal(run('--check', help.stdout.match(/^\{[^]*?^\}/m)[0]).status, 0);
});

test('sample uses the bundled handbook from any directory and prints only the decision and bytes', () => {
  const guide = readFileSync(new URL('../eval/agent/clubs/handbook.md', import.meta.url), 'utf8');
  const elm = guide.slice(guide.indexOf('## Elm Chess Club'), guide.indexOf('## Finch Cycling Club'));
  const question = 'What is the exact junior league registration code for Elm Chess Club?\r\n';
  for (const [request, decision, retained] of [[question, 'One entry', elm], ['Compare SENSITIVE clubs.', 'Full guide', guide]]) {
    const { status, stdout, stderr } = run('--sample', request);
    assert.equal(status, 0);
    assert.equal(stderr, '');
    assert.deepEqual(stdout.trim().split('\n'), [
      decision, `Guide UTF-8 bytes before ${Buffer.byteLength(guide)}, after ${Buffer.byteLength(retained)}`,
      'Offline preview only. Guide bytes do not measure token or cost savings.',
    ]);
  }
});

test('lookup preserves surrounding UTF-8 text, original line endings and full-guide controls', () => {
  for (const nl of ['\n', '\r\n']) {
    const lines = s => s.replaceAll('\n', nl);
    const { status, stdout, stderr } = run('--check', JSON.stringify({
      guide: lines(guide), reference: lines(reference),
      cases: [lookup, control, { request: 'Solo el código de Cedar Lake.', keep: 'Cedar Lake' }],
    }));
    assert.equal(status, 0);
    assert.equal(stderr, '');
    assert.match(stdout, /^Matched 3 of 3\nFull-guide controls 1 \(cases 2\)\nIncorrect selections 0\nMissed lookups 0\n/);
    const before = Buffer.byteLength(lines(guide)) * 3;
    const after = before - Buffer.byteLength(lines(reference));
    assert.ok(stdout.includes(`Guide UTF-8 bytes before ${before}, after ${after}\n`));
  }
});

test('equally long wrong entries, unsafe control selections and misses use one-based case numbers', () => {
  assert.equal(Buffer.byteLength(first), Buffer.byteLength(second));
  const cases = [{ ...lookup, keep: 'Cedar Lake' }, { ...control, keep: 'Ivory Hill' }, { ...lookup, keep: null }, control];
  const { status, stdout, stderr } = run('--check', JSON.stringify({ ...data, cases }));
  assert.equal(status, 1);
  assert.equal(stderr, '');
  assert.match(stdout, /^Matched 1 of 4\nFull-guide controls 2 \(cases 3, 4\)\nIncorrect selections 2 \(cases 1, 3\)\nMissed lookups 1 \(cases 2\)/);
});

function rejected(result) {
  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, 'Could not run the preview. See node lookup-check.mjs --help.\n');
}

test('no input excerpts or paths escape on argument, JSON or encoding errors', () => {
  rejected(run('--sample', 'SENSITIVE\nmore'));
  rejected(run('--check', '', 'PRIVATE.json'));
  rejected(run('--check', '{"PRIVATE":SENSITIVE}'));
  rejected(run('--check', Buffer.from([0xff])));
  rejected(run('--check', JSON.stringify(data).replace('"keep":', '"keep":"PRIVATE","keep":')));
  rejected(run('--check', ' '.repeat(1024 * 1024) + JSON.stringify(data)));
});

test('rejects invalid guides, headings, targets and extra fields', () => {
  const bad = [
    { guide: 'PRIVATE.json' }, { guide: guide + reference }, { guide: guide + 'é'.repeat(16400) },
    { reference: first }, { reference: reference.slice(0, -4) }, { cases: [] }, { cases: Array(101).fill(lookup) },
    { cases: [{ ...lookup, keep: '## Ivory Hill' }] }, { cases: [{ ...lookup, keep: 'ivory hill' }] },
    { cases: [{ ...lookup, request: 'x'.repeat(1201) }] }, { cases: [{ ...lookup, file: 'PRIVATE.json' }] },
    { path: 'PRIVATE.json' },
  ];
  for (const change of bad) rejected(run('--check', JSON.stringify({ ...data, ...change })));
  for (const block of [first + '## Ivory Lane\nData', first + '## Empty Hall\n', first + '### Cedar Lake\nText',
    first + second + 'See Ivory Hill.', first + '## Invalid\nData']) {
    rejected(run('--check', JSON.stringify({ guide: block, reference: block, cases: [lookup] })));
  }
});
