import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
function run(args, input = '') {
  const result = spawnSync(process.execPath, [cli, ...args], { input, windowsHide: true });
  assert.ifError(result.error);
  return result;
}
const accept = input => run(['accept', '--json', 'name:string,count:integer,open:boolean'], input);
const record = ' { "open":false, "name":"Éire 🚲", "count":17 } ';

test('the shipped command checks exact time and label constraints on the original and unwrapped reply', () => {
  const args = ['accept', '--json', 'start:time,queue:enum/billing/login/other'];
  const plain = ' { "queue": "bill\\u0069ng", "start": "09:15" } ';
  for (const fence of [false, true]) {
    const wrap = text => fence ? '\x60\x60\x60json\r\n' + text + '\r\n\x60\x60\x60' : text;
    const pass = run(args, wrap(plain));
    assert.equal(pass.status, 0);
    assert.equal(pass.stdout.toString(), plain);
    assert.equal(pass.stderr.length, 0);
    for (const text of [plain.replace('09:15', '24:15'), plain.replace('bill\\u0069ng', 'privateLabel'),
      plain.replace('09:15', '09:15 UTC'), plain.replace('"queue":', '"queue":"login","que\\u0075e":')]) {
      const failed = run(args, wrap(text));
      assert.equal(failed.status, 1);
      assert.equal(failed.stdout.length, 0);
      assert.doesNotMatch(failed.stderr.toString(), /bill|privateLabel|09:15|24:15/);
    }
  }
  const invalid = run(['accept', '--json', 'secretSpec:enum/A/A'], plain);
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout.length, 0);
  assert.doesNotMatch(invalid.stderr.toString(), /secretSpec|09:15/);
});

test('the command writes only the exact UTF-8 text accepted by the schema', () => {
  for (const [input, expected] of [[record + '\r\n', record + '\r\n'],
    ['```json\r\n' + record + '\r\n```\r\n', record]]) {
    const { status, stdout, stderr } = accept(input);
    assert.equal(status, 0);
    assert.deepEqual(stdout, Buffer.from(expected));
    assert.equal(stderr.length, 0);
  }
});

test('invalid UTF-8, BOM, wrong fields and prose decline without exposing the reply', () => {
  for (const input of ['', '\ufeff' + record, '{"name":"Éire"}', 'Éire\n' + record,
    Buffer.concat([Buffer.from('{"name":"Éire'), Buffer.from([255]), Buffer.from('","open":true,"count":3}')])]) {
    const { status, stdout, stderr } = accept(input);
    assert.equal(status, 1);
    assert.equal(stdout.length, 0);
    assert.match(stderr.toString(), /declined/);
    assert.doesNotMatch(stderr.toString(), /Éire/);
  }
});

test('the reply limit is exactly 64 KiB measured in bytes, including any fence', () => {
  const limit = record + ' '.repeat(65536 - Buffer.byteLength(record));
  const { status, stdout } = accept(limit);
  assert.equal(status, 0);
  assert.deepEqual(stdout, Buffer.from(limit));
  for (const input of [limit + ' ', '```json\n' + limit + '\n```']) {
    const result = accept(input);
    assert.equal(result.status, 1);
    assert.equal(result.stdout.length, 0);
  }
});

test('accept requires a declared schema and keeps usage errors separate from declines', () => {
  const help = run(['accept', '--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout.toString(), /ape accept --json/);
  for (const args of [[], ['--json'], ['--json', 'privateField:unsupported'], ['--json', 'name:string', 'extra']]) {
    const { status, stdout, stderr } = run(['accept', ...args], record);
    assert.equal(status, 2);
    assert.equal(stdout.length, 0);
    assert.deepEqual(stderr, help.stdout);
  }
});

test('the dispatcher preserves existing setup, ask and installer commands', async () => {
  const rule = await readFile(new URL('../profiles/coding.md', import.meta.url), 'utf8');
  assert.equal(run(['setup', '--print']).stdout.toString().trim(), rule.trim());
  assert.match(run(['ask', '--help']).stdout.toString(), /ask codex\|claude/);
  const help = run(['--help']).stdout.toString();
  assert.match(help, /--target DIR/);
  assert.match(help, /ape accept --json/);
});
