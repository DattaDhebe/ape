import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { gradeRepair } from '../nearby/grade.mjs';

export { gradeRepair };

// The frozen nearby grader keeps its test renderer private. Recreate the same
// file byte for byte so only the three public cases reach the project.
function visibleTest({ file, publicTests }) {
  const rows = publicTests.map(({ input, expected }) => '  ' + JSON.stringify([input, expected]) + ',');
  return `import assert from 'node:assert/strict';
import { solve } from './${file}';

const cases = [
${rows.join('\n')}
];
for (const [input, expected] of cases) {
  const before = structuredClone(input);
  assert.deepStrictEqual(solve(input), expected);
  assert.deepStrictEqual(input, before);
}
`;
}

export async function verifyRepairs() {
  const tasks = JSON.parse(await readFile(new URL('repairs.json', import.meta.url), 'utf8'));
  assert.equal(tasks.length, 4);
  assert.equal(new Set(tasks.map(t => t.file)).size, tasks.length);
  assert.equal(new Set(tasks.map(t => t.request)).size, tasks.length);
  for (const [index, task] of tasks.entries()) {
    const { id, file, files, publicTests, tests, reference, request } = task;
    assert.deepEqual(Object.keys(task).sort(),
      ['file', 'files', 'id', 'language', 'publicTests', 'reference', 'request', 'tests', 'workload']);
    assert.equal(id, 'save-code-0' + (index + 1));
    assert.equal(task.workload, 'code');
    assert.equal(task.language, ['en', 'es', 'fr', 'ja'][index]);
    assert.match(file, /^[a-z]+\.js$/);
    const sibling = file.replace(/\.js$/, '.test.js');
    assert.deepEqual(request.match(/[a-z.]+\.js\b/g), [file]);
    assert.equal(request.includes(sibling), false);
    assert.deepEqual(Object.keys(files).sort(), [file, sibling].sort());
    assert.equal(files[sibling], visibleTest(task));
    assert.equal(publicTests.length, 3);
    assert.equal(tests.length, 8);
    const cases = [...publicTests, ...tests];
    assert.equal(new Set(cases.map(c => JSON.stringify(c.input))).size, cases.length);
    for (const item of cases) {
      assert.deepEqual(Object.keys(item).sort(), ['expected', 'input', 'preserveInput']);
      assert.equal(item.preserveInput, true);
    }
    assert.match(files[file], /^export function solve\(/);
    assert.equal(await gradeRepair(task, files[file], 'public'), false, id + ' needs a visible failure');
    assert.equal(await gradeRepair(task, files[file], 'hidden'), false, id + ' needs an independent failure');
    assert.equal(await gradeRepair(task, reference), true, id + ' reference failed');
    assert.equal(await gradeRepair(task, reference.replace(/^export /, '')), false);
  }
  return tasks.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const count = await verifyRepairs();
  console.log('Verified', count, 'broken sources and references across', 3 * count, 'visible and',
    8 * count, 'held-out cases.');
}
