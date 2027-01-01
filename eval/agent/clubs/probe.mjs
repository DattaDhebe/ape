import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { readText } from '../../run.mjs';
import { executable } from '../runtime.mjs';
import { withProjects } from './client.mjs';
import { paths, headings, supplied, original, pin } from './layout.mjs';
import { execute } from './transport.mjs';

// Check both root and nested openings, blocking all inference.
export async function probe(open, plan) {
  assert.equal(process.version, plan.node);
  for (const agent of ['codex', 'claude']) {
    const version = execFileSync(executable(agent), ['--version'],
      { windowsHide: true, stdio: 'pipe', encoding: 'utf8' }).trim();
    assert.equal(version, plan.agents[agent]);
    let hash;
    for (const [cwd, request, expected] of [
      ['', 'Return only the ID of ' + headings[0] + '.', false],
      ['', 'At ' + headings[0] + ', return just the date.', true],
      [paths[1], 'What kinds of project files are available?', false],
    ]) {
      assert.equal(supplied('optimized', request) !== original, expected, 'Practice routing error.');
      let first;
      const item = { request, files: {}, cwd };
      for (const arm of ['baseline', 'optimized']) {
        const attempt = await execute({ open, agent, arm, item, plan, approval: pin, probe: true });
        first ??= attempt.opening;
        hash ??= attempt.hash;
        assert.equal(attempt.active, arm === 'optimized' && expected);
        assert.equal(attempt.opening, first, 'Unmatched client opening.');
        assert.equal(attempt.hash, hash);
      }
    }
    if (plan.toolHashes) assert.equal(hash, plan.toolHashes[agent]);
    console.log(agent, 'selection and fallback matched in both setups.', hash);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const plan = JSON.parse(await readText(new URL('plan.json', import.meta.url)));
  await withProjects(open => probe(open, plan));
}
