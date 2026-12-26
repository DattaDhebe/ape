import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { withProject } from '../scripts/check-setup.mjs';
import { fieldSession } from '../profiles/field-lookup.mjs';
import { parseFields, copyFields } from '../docs/fields/lookup.mjs';
import { protocol, screen } from '../eval/agent/fields/trial.mjs';

const obj = '{"name":"demo","keys":2,"fields":3,"properties":4,"values":5}';
const teams = '[{"row":2,"name":"A"},{"row":1,"name":"B"}]';
test('an ambiguous list request or positional selector stays with the original agent', () =>
  withProject(async ({cwd}) => {
    await writeFile(join(cwd, 'package.json'), obj);
    await writeFile(join(cwd, 'teams.json'), teams);
    const lookup = await fieldSession(cwd, ['package.json', 'teams.json']);
    for (const request of [
      ...['keys','fields','properties','values'].map(k => 'Return only the ' + k + ' from package.json as JSON.'),
      'From teams.json, return name for row 2 as JSON.',
      'Give me name for item 2 in teams.json as JSON.',
      'In teams.json, return the name for record 2 as JSON.',
    ]) {
      assert.equal(parseFields(request), null, request);
      assert.equal(await lookup(request), null);
    }
    const quoted = 'From package.json return "keys" as JSON.';
    assert.equal(copyFields(quoted, obj), '{"keys":2}');
    assert.deepEqual(await lookup(quoted), {path: 'package.json', text: '{"keys":2}'});
  }));

test('the release guard reproduces the exact frozen decisions on tasks and declines both control panels', async () => {
  const study = await protocol();
  const routed = await screen(study);
  assert.deepEqual([...routed.keys()], ['fields-extraction-03', 'fields-extraction-05', 'fields-extraction-06']);
  for (const item of study.items) {
    const path = parseFields(item.request)?.path;
    const result = copyFields(item.request, item.files[path]);
    assert.equal(result, routed.get(item.id)?.text ?? null, item.id);
    if (result !== null) {
      assert.equal(path, item.source);
      await withProject(async ({ cwd }) => {
        await writeFile(join(cwd, path), item.files[path]);
        const get = await fieldSession(cwd, [path]);
        assert.deepEqual(await get(item.request), routed.get(item.id));
      });
    }
  }
  await withProject(async ({ cwd }) => {
    await writeFile(join(cwd, 'package.json'), '{"name":"mock","version":"1.2.3","private":true,"rank":4,"label":"A","dependencies":{"math":"2"}}');
    await writeFile(join(cwd, 'teams.json'), '[{"id":"T1","name":"Green","size":6,"active":true},{"id":"T2","name":"Blue","size":4,"active":false}]');
    const get = await fieldSession(cwd, ['package.json', 'teams.json']);
    assert.ok(get);
    assert.equal(study.controls.length, 96);
    for (const control of study.controls) assert.equal(await get(control.request), null, control.id);
  });
});
