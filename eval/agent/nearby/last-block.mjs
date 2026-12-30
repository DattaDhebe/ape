// A cold-server timeout occurred before the final block had any starts.
// This invocation cannot touch an existing ledger or run any other block.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { executable } from '../runtime.mjs';
import { withProjects } from './client.mjs';
import { probe } from './probe.mjs';
import { protocol } from './run.mjs';
import { readBlock, collect } from './follow-up.mjs';

const previous = {
  'claude-1-nearby': 'd446532d81416a305a36d83634405f7180e2b9066f60cf458b652450c9b16ffc',
  'claude-1-baseline': 'af384d487b79d9c0715a146ac4de9dd5c3b4c3ed4ef8ae1f331a14c2cf62cfab',
  'claude-2-baseline': '56aca3b3af706db0296b768928dcae488fa394867d5bfdf03155946a764a27e0',
  'claude-2-nearby': '25b0a68f56518070e9d260b7d27fd77b3369db6d5ab507088d46c7b221b0e73b',
  'codex-2-nearby': 'bce5b7231137898c4af86342e8008f5b856570e406b27828e7848d016c9cc857',
};
const path = key => join(local, 'nearby-followup-' + key + '.jsonl');
const study = await protocol();
const last = study.blocks.at(-1);
assert.ok(last.agent === 'codex' && last.arm === 'baseline' && last.repeat === 2);
for (const [key, digest] of Object.entries(previous)) {
  assert.equal(sha256(await readFile(path(key), 'utf8')), digest);
}
for (const block of study.blocks.slice(0, -1)) assert.equal((await readBlock(study, block)).length, 8);
for (const block of study.blocks.slice(3)) {
  const key = [block.agent, block.repeat, block.arm].join('-');
  await assert.rejects(stat(join(local, 'nearby-' + key + '.jsonl')), { code: 'ENOENT' });
}
const untouched = () => assert.rejects(stat(path('codex-2-baseline')), { code: 'ENOENT' });
await untouched();
if (process.argv[2] === '--verify') console.log('56 retained, last eight unstarted.');
else if (process.argv[2] === '--collect') {
  assert.equal(process.version, study.plan.node);
  assert.equal(execFileSync(executable('codex'), ['--version'], {
    windowsHide: true, stdio: 'pipe', encoding: 'utf8',
  }).trim(), study.plan.agents.codex);
  await withProjects(async open => {
    assert.equal(await probe(open, 'codex'), study.plan.tools.codex);
    for (let i = 0; i < 3; i++) {
      await untouched();
      const openings = new Map();
      try {
        await collect(study, open, last, openings);
        assert.equal(openings.size, 8);
        break;
      } catch (err) {
        if (i >= 2 || openings.size ||
            !/^Timed out waiting for http:\/\/127\.0\.0\.1:\d+\/api\/(?:version|ps)$/.test(err.message)) throw err;
        await untouched();
        console.log('No attempt started. Retrying cold server startup.');
      }
    }
  });
} else throw Error('Use --verify or --collect.');
