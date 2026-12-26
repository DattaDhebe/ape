import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { parseDecision as originalParser } from '../docs/fields/decision.mjs';
import { parseDecision as freshParser } from '../docs/fields/branch.mjs';
import * as original from '../eval/agent/verdict/screen.mjs';
import * as fresh from '../eval/agent/verdict/fresh.mjs';
import { validInventory } from '../profiles/approved-files.mjs';
import { approveFields } from '../profiles/field-source.mjs';
import { withProject } from '../scripts/check-setup.mjs';

// Check the same inventory independently of whether the request parsed.
async function checkSource({ id, files, source }) {
  const paths = Object.keys(files).filter(path => path.endsWith('.json'));
  assert.ok(validInventory(paths) && paths.includes(source), id);
  await withProject(async ({ cwd }) => {
    for (const name of paths) {
      const path = join(cwd, name);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, files[name], { flag: 'wx' });
    }
    const read = await approveFields(cwd, paths);
    assert.equal(typeof read, 'function', id);
    assert.ok(await read(source) === files[source], id);
  });
}

for (const [name, study, parse] of [
  ['Original', original, originalParser],
  ['Fresh', fresh, freshParser],
]) {
  test(name + ' preflight recognizes 0 of 12 despite readable sources and stops before inference', async t => {
    const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected model request'));
    const { tasks, decline, mixed, routed, errors, unwanted, ready } = await study.screen();
    assert.equal(tasks.length, 12);
    assert.equal(tasks.filter(task => parse(task.request) !== null).length, 0);
    assert.equal(routed.size, 0);
    assert.deepEqual(errors, []);
    assert.equal(decline.length, 80);
    assert.deepEqual(unwanted, []);
    assert.equal(ready, false);
    if (study === fresh) {
      const extra = JSON.parse(await fresh.source('challenges.json'));
      assert.equal(extra.length, 64);
      assert.equal(new Set([...decline, ...extra]).size, 144);
      assert.equal(mixed.length, 16);
      for (const group of ['code', 'extraction', 'classification', 'writing']) {
        assert.equal(mixed.filter(task => task.workload === group).length, 4);
      }
      const first = JSON.parse(await original.source('decisions.json'));
      assert.equal(new Set([...first, ...tasks].map(task => task.request)).size, 24);
    }
    for (const task of tasks) await checkSource(task);
    assert.equal(fetch.mock.callCount(), 0);
  });
}

test('both readers can select the named file and label on a separate example', async () => {
  const files = { 'old.json': '{"tickets":8}', 'desk.json': '{"tickets":2}' };
  const request = 'Read desk.json. Return LIGHT if tickets is at most 2, otherwise BUSY.';
  for (const study of [original, fresh]) {
    assert.deepEqual(await study.decide({ files, request }), { path: 'desk.json', text: 'LIGHT' });
  }
});
