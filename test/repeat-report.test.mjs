import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { readText } from '../eval/run.mjs';
import { files } from '../scripts/export-repeat.mjs';
import { published } from '../eval/agent/repeat/evidence.mjs';
import { estimate } from '../profiles/tracker.mjs';

const script = 'docs/repeat/data.js';
const body = name => readText(new URL('../' + name, import.meta.url));
const results = await published();
const sandbox = { window: {} };
runInNewContext(await body(script), sandbox);
runInNewContext(await body('docs/repeat/math.js'), sandbox);
const { apeRepeat } = sandbox.window;
const { compare } = sandbox.RepeatMath;

test('the static report and demo reproduce exactly without private input or votes in the demo', async () => {
  for (const [path, content] of await files()) assert.equal(await body(path), content, path);
  assert.deepEqual(Object.keys(apeRepeat).sort(), ['blocks', 'rates', 'workloads']);
  const b = JSON.parse(JSON.stringify(apeRepeat.blocks));
  assert.deepEqual(b, results.blocks.map(({ trials, ...keys }) => ({ ...keys,
    trials: trials.map(({ id, pass, status, usage }) => ({ id, pass, status, usage })),
  })));
  assert.equal(b.reduce((n, block) => n + block.trials.length, 0), 320);
});

function close(actual, expected) {
  if (expected === null) assert.equal(actual, null);
  else assert.ok(actual !== null && Math.abs(actual - expected) < 1e-12);
}

function check(row, trials, full) {
  const metered = trials.filter(t => t.status === 'generated');
  const replays = trials.filter(t => t.status === 'reused');
  const unknown = trials.length - metered.length - replays.length;
  const passed = trials.filter(t => t.pass).length;
  assert.equal(row.passed, passed);
  assert.equal(row.attempts, trials.length);
  assert.equal(row.unmetered, unknown);
  assert.equal(row.calls, metered.length + unknown);
  assert.equal(row.replayed, replays.length);
  assert.equal(row.wrongReplays, replays.filter(t => !t.pass).length);
  for (const name of ['input', 'output', 'cacheRead', 'cacheWrite']) {
    assert.equal(row[name], metered.reduce((sum, t) => sum + t.usage[name], 0));
  }
  const cost = unknown ? null : metered.reduce((sum, { usage: u }) => sum + (full ?
    (u.input + u.cacheRead + u.cacheWrite + 4 * u.output) / 1e6 + u.extraCost : estimate(u)), 0);
  close(row.cost, cost);
  close(row.perSuccess, cost === null || !passed ? null : cost / passed);
}

test('all 720 browser selections reconcile against the original schedule, token meter and paired grades', () => {
  let count = 0;
  for (const agent of ['codex', 'claude']) for (const repeat of [0, 1, 2]) {
    for (const [base, arm] of [['original', 'reuse'], ['installed', 'reuse'], ['installed', 'stable'], ['stable', 'reuse']]) {
      for (const workload of ['all', 'code', 'classification', 'extraction', 'writing']) {
        for (const part of ['first', 'duplicates', 'all']) for (const price of ['discount', 'full']) {
          const pair = compare(apeRepeat, { agent, repeat, base, arm, workload, part, price });
          const [a, b] = [base, arm].map(name => results.blocks
            .filter(row => row.agent === agent && (!repeat || row.repeat === repeat) && row.arm === name)
            .flatMap(row => row.trials.filter((t, i) =>
              (workload === 'all' || t.id.split('-')[1] === workload) &&
              (part === 'all' || (part === 'first' ? i < 12 : i >= 12)))));
          check(pair.base, a, price === 'full');
          check(pair.arm, b, price === 'full');
          assert.equal(pair.gained, a.filter((t, i) => !t.pass && b[i].pass).length);
          assert.equal(pair.lost, a.filter((t, i) => t.pass && !b[i].pass).length);
          close(pair.savings, pair.base.perSuccess && pair.arm.perSuccess !== null ?
            1 - pair.arm.perSuccess / pair.base.perSuccess : null);
          count++;
        }
      }
    }
  }
  assert.equal(count, 720);
});
