import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createHash } from 'node:crypto';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const data = read('docs/reporter/nearby-data.js');
const rows = data.split('\n').filter(s => s.startsWith('  [')).map(s => JSON.parse(s.trim().slice(0, -1)));

test('the demo exposes each measured native case once and only shows hints on the last request', () => {
  assert.equal(rows.length, 22);
  for (const agent of ['codex', 'claude']) {
    const group = rows.filter(row => row[0] === agent);
    const codex = agent === 'codex';
    const one = ['en', 'es', 'fr', 'ja'].map(lang => 'nearby/one/' + lang);
    const cases = [...one, 'baseline/one/en', 'installed/one/en', 'undo/one/en',
      'nearby/none/en', 'nearby/ambiguous/en', 'nearby/document/en',
      codex ? 'unreviewed/one/en' : 'nearby/write/en'];
    assert.deepEqual(group.map(row => row.slice(1, 4).join('/')).sort(), cases.sort());
    for (const [, mode, kind, , tool, counts] of group) {
      assert.equal(tool, codex ? 'apply_patch' : kind === 'write' ? 'Write' : 'Edit');
      const hint = mode === 'nearby' && ['one', 'write'].includes(kind);
      assert.equal(counts, (codex ? '0/' : '0/0/') + Number(hint));
    }
  }
});

test('the recorded hint matches the verified hook and the demo quotes it verbatim', () => {
  const probe = read('scripts/check-nearby.mjs');
  const digest = createHash('sha256').update(read('profiles/sibling-hint.mjs')).digest('hex');
  assert.ok(probe.includes("const pinned = '" + digest + "'"));
  const note = probe.match(/^const note = '([^']+)';$/m)[1];
  assert.ok(read('docs/reporter/nearby.js').includes('“' + note + '”'));
  assert.equal(Buffer.byteLength(note), 109);
  assert.equal(Buffer.byteLength(read('profiles/coding.md').trim()), 431);
});
