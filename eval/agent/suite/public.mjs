// Run only through render.mjs. score bits come from the isolated function
// grader. This test process never imports generated JavaScript.
import assert from 'node:assert/strict';
import test from 'node:test';

const cases = JSON.parse(process.env.APE_SUITE_PUBLIC);
assert.equal(cases.length, 2);
for (const [index, { pass, example }] of cases.entries()) {
  test('public case ' + (index + 1), () => {
    assert.equal(pass, true, 'Expected behavior for ' + JSON.stringify(example));
  });
}
