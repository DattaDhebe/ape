// Offline integration check. The wrapper starts the native clients directly.
// Scripted edits and requests are evidence of delivery only, never model usage.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { withNativeRepair } from './check-native-edit.mjs';

const files = {
  'helper.mjs': 'export const examples = [[4, 12], [-10, -2]];\n',
  'distance.test.mjs': `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { examples } from './helper.mjs';
import { distance } from './distance.js';
for (const [input, expected] of examples) {
  test('add eight to ' + input, () => assert.equal(distance(input), expected));
}
`,
};

async function check(agent, passing, strict) {
  return withNativeRepair(agent, passing, strict, async ({ cwd, env, run }) => {
    for (const [path, text] of Object.entries(files)) {
      await writeFile(join(cwd, path), text, { flag: 'wx', mode: 0o600 });
    }
    const entries = await readdir(cwd);
    const { started, code, stderr, count } = await run();
    const skip = strict && passing;
    assert.equal(started, !skip);
    assert.equal(code, skip ? 1 : 0);
    assert.equal(count, skip ? 0 : agent === 'codex' ? 2 : 3);
    if (skip) {
      assert.equal(stderr.trim(), 'No failing assertion in the starting tests. Agent not launched.');
    } else {
      const before = passing ? 'PASS. 2 total, 2 passed, 0 failed' : 'FAIL. 2 total, 0 passed, 2 failed';
      assert.ok(stderr.includes('Host · Project tests (before save) ' + before));
      assert.ok(stderr.includes('Host · Project tests (after save) PASS. 2 total, 2 passed, 0 failed'));
    }
    assert.deepEqual((await readdir(cwd)).sort(), [...entries, 'distance.js'].sort());
    for (const [path, text] of Object.entries(files)) {
      assert.equal(await readFile(join(cwd, path), 'utf8'), text);
    }
    // Recheck the resulting file independently, including refused launches.
    const tap = execFileSync(process.execPath, ['--test', '--test-reporter=tap', '--', 'distance.test.mjs'],
      { cwd, env, windowsHide: true, encoding: 'utf8', timeout: 30000 });
    assert.match(tap.replaceAll('\r\n', '\n'), /\n# tests 2\n# suites 0\n# pass 2\n# fail 0\n/);
    console.log(agent, strict ? '--require-failure --guard helper.mjs' : '--before',
      passing ? 'passing' : 'broken', skip ? 'launch refused' : 'edited', count, 'scripted requests, 2/2 final tests');
    return { started, count };
  });
}

for (const agent of ['codex', 'claude']) {
  for (const strict of [false, true]) {
    const broken = await check(agent, false, strict);
    const passing = await check(agent, true, strict);
    const launches = Number(broken.started) + Number(passing.started);
    console.log(agent, strict ? 'strict' : 'before', launches, launches === 1 ? 'launch,' : 'launches,',
      broken.count + passing.count, 'scripted requests, 2/2 final projects pass');
  }
}
