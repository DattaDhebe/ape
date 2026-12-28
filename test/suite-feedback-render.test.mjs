import assert from 'node:assert/strict';
import test from 'node:test';
import { render } from '../eval/agent/suite-feedback/render.mjs';

const example = input => ({ input, expected: input, preserveInput: true });
const focused = [1, 2].map(example);
const extra = [3, 4, 5].map(example);
const identity = 'function solve(x) { return x; }';

function verify(result, ok, passes, ranExtra) {
  assert.deepEqual(result, { text: result.text, ok, passes, extra: ranExtra });
  assert.doesNotMatch(result.text, /file:\/\/\/|ape-suite-|[A-Za-z]:[\\/]|\(\d+(?:\.\d+)?ms\)|duration_ms \d/);
}

test('non-code checks run nine JSON assertions with matching full reports for baseline and counts', async () => {
  const full = await render('baseline');
  verify(full, true, 9, true);
  assert.deepEqual(await render('counts'), full);
  assert.equal(full.text.match(/^✔ /gm).length, 9);
  assert.match(full.text, /ℹ tests 9\nℹ suites 0\nℹ pass 9\nℹ fail 0/);
  const installed = await render('optimized');
  verify(installed, true, 9, true);
  assert.equal(installed.text, 'ℹ 4/4 passed\nAPE regression · extra.mjs\nℹ 5/5 passed\n');
});

test('full reports count all failures, preserve public diagnostics and omit candidate output', async () => {
  const broken = 'function solve(x) { throw Error("PRIVATE CANDIDATE"); }';
  const full = await render('baseline', broken, focused, extra);
  verify(full, false, 4, true);
  assert.deepEqual(await render('counts', broken, focused, extra), full);
  assert.match(full.text, /ℹ pass 4\nℹ fail 5/);
  assert.doesNotMatch(full.text, /PRIVATE CANDIDATE/);
  for (const item of [...focused, ...extra]) assert.ok(full.text.includes(JSON.stringify(item)));
});

test('failed focus skips regression execution and does not grade or serialize extra inputs', async () => {
  let reads = 0;
  const unvisited = extra.map(({ input, expected }) => ({ get input() { reads++; return input; }, expected }));
  const failed = await render('optimized', 'function solve() { return 0; }', focused, unvisited);
  verify(failed, false, 2, false);
  assert.equal(reads, 0);
  assert.match(failed.text, /ℹ tests 4[\s\S]*ℹ pass 2\nℹ fail 2[\s\S]*APE regression skipped\./);
  assert.doesNotMatch(failed.text, /extra\.mjs|regression case|✔ /);
  assert.ok(failed.text.includes(JSON.stringify(focused[1])));
});

test('installed feedback retains the failed regression and accepts a complete repair', async () => {
  const regression = [example([3]), ...extra.slice(1)];
  const mutate = 'function solve(x) { if (Array.isArray(x)) { x.pop(); return [3]; } return x; }';
  const failed = await render('optimized', mutate, focused, regression);
  verify(failed, false, 8, true);
  assert.match(failed.text, /4\/4 passed\nAPE regression · extra\.mjs\n✖ regression case 1 \(time\)/);
  assert.match(failed.text, /ℹ tests 5[\s\S]*ℹ pass 4\nℹ fail 1/);
  assert.ok(failed.text.includes(JSON.stringify(regression[0])));
  assert.match(failed.text, /ERR_ASSERTION[\s\S]*\.\/extra\.mjs:\d+:\d+[\s\S]*APE regression failed/);
  const fixed = await render('optimized', identity, focused, regression);
  verify(fixed, true, 9, true);
  assert.match(fixed.text, /4\/4 passed[\s\S]*5\/5 passed/);
});

test('rejects unknown arms, incomplete inputs and unexpected example fields', async () => {
  await assert.rejects(render('other'), /Invalid suite/);
  await assert.rejects(render('counts', undefined, focused, extra), /Invalid suite/);
  await assert.rejects(render('optimized', identity, focused), /Invalid suite/);
  await assert.rejects(render('baseline', identity, [], extra), /Invalid suite/);
  await assert.rejects(render('optimized', identity, focused, Array(3)), /Invalid suite/);
  const bad = [{ ...focused[0], hidden: 'private' }, focused[1]];
  await assert.rejects(render('baseline', identity, bad, extra), /Invalid suite/);
});
