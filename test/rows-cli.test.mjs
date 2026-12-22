import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { compactRows, maxBytes } from '../rows.mjs';

const cli = fileURLToPath(new URL('../ape.mjs', import.meta.url));
const run = (input, ...args) => {
  const proc = spawnSync(process.execPath, [cli, 'rows', ...args], { input, windowsHide: true });
  assert.ifError(proc.error);
  return { status: proc.status, out: proc.stdout, err: proc.stderr.toString() };
};
const source = JSON.stringify(Array.from({ length: 16 }, (_, i) => ({
  place: 'नाशिक', displayId: '00' + i, seatsRemaining: i, reserved: false,
})), null, 2).replaceAll('\n', '\r\n') + '\r\n';
const empty = Buffer.alloc(0);
const declined = { status: 1, out: empty, err: '' };
const success = bytes => ({ status: 0, out: Buffer.from(bytes), err: '' });

test('rows accepts one data source and restores Unicode, CRLF and the final newline exactly', () => {
  const output = compactRows(source);
  assert.ok(output.length < source.length);
  assert.deepEqual(run(source), success(output));
  assert.deepEqual(run(source, '--strict'), success(output));
  assert.deepEqual(run(output, '--restore'), success(source));
  assert.deepEqual(run(output, '--strict'), declined);
  assert.deepEqual(run(source, '--restore'), declined);
});

test('rows keeps invalid, unsupported and over-limit bytes intact, or declines without partial output', () => {
  const large = Buffer.concat([Buffer.from(source), Buffer.alloc(maxBytes * 2, 255)]);
  for (const input of [empty, Buffer.from('\ufeff' + source), Buffer.from('private note'), large, Buffer.from([0xc0, 0x80])]) {
    assert.deepEqual(run(input), success(input));
    assert.deepEqual(run(input, '--strict'), declined);
    assert.deepEqual(run(input, '--restore'), declined);
  }
});

test('usage errors do not echo any input or unknown arguments', () => {
  for (const args of [['--strict', '--restore'], ['--private-argument']]) {
    const result = run('private-input', ...args);
    assert.equal(result.status, 2);
    assert.deepEqual(result.out, empty);
    assert.match(result.err, /Usage: ape rows/);
    assert.doesNotMatch(result.err, /private-/);
  }
  assert.match(run(empty, '--help').out.toString(), /--strict/);
});
