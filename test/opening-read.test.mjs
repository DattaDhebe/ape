import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sha256 } from '../eval/run.mjs';
import { select } from '../eval/agent/opening-read/dispatch.mjs';
import { select as previous } from '../eval/agent/first-read/dispatch.mjs';
import { targetFor } from '../eval/agent/listing/policy.mjs';
import { openingRead } from '../profiles/opening-read.mjs';

test('reproduce the first screen, then use it for development only', async () => {
  const read = async path => (await readFile(new URL('../eval/agent/first-read/' + path, import.meta.url), 'utf8'))
    .replaceAll('\r\n', '\n');
  const plan = JSON.parse(await read('plan.json'));
  for (const path of ['repairs.json', 'tasks.json', 'controls.json', 'dispatch.mjs', '../../../profiles/first-read.mjs']) {
    assert.equal(sha256(await read(path)), plan.sources[path]);
  }
  const items = [...JSON.parse(await read('repairs.json')), ...JSON.parse(await read('tasks.json'))];
  const controls = JSON.parse(await read('controls.json'));
  assert.equal(items.length, 12);
  assert.equal(controls.length, 30);
  assert.equal(items.filter(t => previous(t.request, t.files)).length, 1);
  const files = t => Object.fromEntries(t.allowed.map(name => [name, 'data']));
  assert.equal(controls.filter(t => previous(t.request, files(t))).length, 1);
  for (const t of items) assert.deepEqual(select(t.request, t.files), t.inline ? null : { path: targetFor(t) });
  for (const t of controls) assert.equal(select(t.request, files(t)), null);
});

test('output exceptions, explicit deferral and bounded project permissions', () => {
  const path = 'public/info.txt';
  const file = { path, bytes: 80, whole: true };
  const host = { approved: true, files: [file] };
  const plain = 'Use public/info.txt to check shipping. Return RED if it is too late.';
  const localized = 'Dans public/info.txt, retrouve la date de fermeture.';
  for (const request of [plain, localized]) {
    assert.deepEqual(openingRead(request, host), { path });
    for (const config of [{ ...host, approved: false }, { ...host, files: [file, file] },
      { ...host, files: [{ ...file, bytes: 4097 }] }, { ...host, files: [{ ...file, whole: false }] }]) {
      assert.equal(openingRead(request, config), null);
    }
    for (const extra of [' Hold off until I say go.', ' Do not read it.', ' No abras el archivo.',
      ' Attends mon accord.', ' Only if permitted.', ' Compare other.txt.']) {
      assert.equal(openingRead(request + extra, host), null);
    }
  }
});
