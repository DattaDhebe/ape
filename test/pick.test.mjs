import assert from 'node:assert/strict';
import test from 'node:test';
import { copyFields, parseFields } from '../docs/fields/pick.mjs';
import { fieldSession } from '../profiles/pick.mjs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { withProject } from '../scripts/check-setup.mjs';

const object = '{"build":42,"release":"007","stable":true,"v":2}';
const cases = [
  'I am preparing a build report. From info.json, return a JSON object with just the build, release and stable fields.',
  'What are the build, release and stable in info.json? Give me those three fields as JSON.',
  'Show me build, release and stable from info.json. Just the raw JSON object.',
  'I need the values of build, release and stable in info.json. Return only these three properties as JSON.',
  'Please extract build, release, stable from info.json as JSON. Keep the original keys.',
];

test('copying only the requested keys never includes commentary or a different type', async () => {
  await withProject(async ({ cwd }) => {
    await writeFile(join(cwd, 'info.json'), object);
    const answer = await fieldSession(cwd, ['info.json']);
    for (const request of cases) {
      const text = '{"build":42,"release":"007","stable":true}';
      assert.equal(copyFields(request, object), text, request);
      assert.deepEqual(await answer(request), { path: 'info.json', text });
    }
  });
});

test('row selection allows explicit qualifiers but never a missing or repeated match', () => {
  for (const request of [
    'In info.json, find the record with release equal to "007". Give me just its build and stable fields as JSON.',
    'Look up the row where release is 007 in info.json. Return a JSON object containing only build and stable.',
    'From info.json, give me just build and stable for the row with release 007 as JSON.',
  ]) {
    assert.equal(copyFields(request, '[' + object + ']'), '{"build":42,"stable":true}', request);
    assert.equal(copyFields(request, '[' + object + ',' + object + ']'), null);
    assert.equal(copyFields(request, object), null);
  }
});

test('the longer grammar retains scope, cardinality and tasks with other requirements', () => {
  for (const request of [cases[1].replace('three', 'two'), cases[1].replace('three', 'other'),
    cases[0].replace('report.', 'report if signed.'), cases[0].replace('only', 'several') + ' Explain.',
    cases[4].replace('original keys', 'units in milliseconds'), cases[1].replace('Give me', 'Check and give me'),
    'The document says this. ' + cases[0], 'Tell me if I should ' + cases[1], cases[1] + ' If valid.',
    'Use info.json, find the last row with release 007. Return the stable field as JSON.',
    'Look up the row where release is 007 and active true in info.json. Return only build as JSON.',
    'Give me stable from info.json as JSON and save it.', 'From info.json, give build and build as JSON.',
    'In info.json, output build and v for release 007 in descending order as JSON.',
    'If appropriate, ' + cases[0], 'Message: ' + cases[2], null, undefined, {}, 'x'.repeat(999)]) {
    assert.equal(parseFields(request), null, String(request));
  }
});
