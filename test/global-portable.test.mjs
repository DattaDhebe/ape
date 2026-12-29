import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { display, grade, pack } from '../eval/global/portable.mjs';
import { fixture, schedule } from '../eval/global/run.mjs';
import { results } from '../eval/global/report.mjs';

const { groups, fixture: digest } = await fixture();
const prompts = await pack();
const order = [1, 2].flatMap(round => schedule(groups, round).flatMap(row =>
  (round === 1 ? ['baseline', 'candidate'] : ['candidate', 'baseline']).map(side => ({ ...row, side }))));
const marker = 'never-print-this-reply';
const responses = () => ({
  ...structuredClone(prompts), unsupported: [],
  trials: prompts.trials.map(({ id }, i) => ({
    id, model: 'example/chat-v1', input: order[i].side === 'baseline' ? 50 : 20,
    output: 2, reason: 'stop', response: ' ' + order[i].item.expected + '\n',
  })),
});
const assess = r => grade(JSON.stringify(r));
const overall = ({ rows }) => rows.find(r => !r.round && r.task === 'all');

test('the blind pack contains only the two roles per request in reproducible order', async () => {
  assert.deepEqual(prompts, await pack());
  assert.deepEqual(Object.keys(prompts).sort(), ['fixture', 'format', 'settings', 'trials']);
  assert.equal(prompts.fixture, digest);
  assert.deepEqual(prompts.settings, {
    temperature: 0, seed: 42, thinking: false, contextTokens: 4096, maxOutputTokens: 128,
  });
  assert.equal(prompts.trials.length, 128);
  assert.equal(new Set(prompts.trials.map(t => t.id)).size, 128);
  for (const [i, { id }] of prompts.trials.entries()) {
    const { side, item, ...row } = order[i];
    assert.match(id, /^[a-f0-9]{64}$/);
    assert.deepEqual(prompts.trials[i], { id, messages: [
      { role: 'system', content: row[side] }, { role: 'user', content: item.request },
    ] });
    assert.deepEqual(prompts.trials[i].messages, prompts.trials[127 - i].messages);
  }
});

test('exact scoring charges truncated and wrong answers and discloses paired reversals', async () => {
  const run = responses();
  run.unsupported = ['seed'];
  run.trials[1].response = run.trials[1].response.toUpperCase();
  run.trials[2].response += marker + ' "field": 0.3';
  Object.assign(run.trials[126], { reason: 'length', output: 128 });
  const report = await assess(run);
  assert.equal(report.rows.length, 33);
  const { baseline, candidate, lost, gained, saved } = overall(report);
  assert.deepEqual([lost, gained], [2, 1]);
  assert.deepEqual([baseline.accuracy, candidate.accuracy], [63 / 64, 62 / 64]);
  assert.equal(candidate.truncated, 1);
  assert.equal(candidate.output, 2 * 63 + 128);
  assert.equal(candidate.spend, (64 * 20 + 4 * candidate.output) / 1e6);
  assert.equal(candidate.perSuccess, candidate.spend / 62);
  assert.equal(saved, 1 - candidate.perSuccess / baseline.perSuccess);
  const byTask = report.rows.filter(r => r.language === 'all' && r.task === 'classification');
  assert.deepEqual(byTask.map(r => [r.round, r.lost, r.gained]), [[0, 2, 1], [1, 1, 1], [2, 1, 0]]);
  assert.ok(display(report).includes('seed'));
  for (const view of [display(report), JSON.stringify(report)]) {
    assert.ok(!view.includes(marker) && !view.includes(run.trials[0].id));
  }
});

test('no success means undefined cost per success and savings on either side', async () => {
  for (const side of ['baseline', 'candidate']) {
    const run = responses();
    for (const [i, t] of run.trials.entries()) if (order[i].side === side) t.response = '';
    const summary = overall(await assess(run));
    assert.equal(summary[side].perSuccess, null);
    assert.ok(summary[side].spend > 0);
    assert.equal(summary.saved, null);
  }
});

test('synthetic replies with the public Qwen pass flags and usage reproduce all original rows', async () => {
  for (const name of ['qwen3', 'coder']) {
    const recorded = JSON.parse(await readFile(new URL('../eval/global/' + name + '.json', import.meta.url)));
    const run = responses();
    const pairs = recorded.rounds.flat();
    for (const [i, trial] of run.trials.entries()) {
      const { correct, ...usage } = pairs[Math.floor(i / 2)][order[i].side];
      Object.assign(trial, usage, { model: recorded.model });
      if (!correct) trial.response = marker;
    }
    const { rows, rates } = await assess(run);
    const [original] = results(await fixture(), [recorded], rates);
    assert.deepEqual(rows.filter(r => r.language !== 'all' || r.task === 'all'), original.rows);
  }
});

test('incomplete, mixed, malformed or selectively reordered runs cannot be scored', async () => {
  for (const mutate of [
    run => { run.format = 'other'; }, run => { run.fixture = 'other'; },
    run => { run.settings.temperature = 1; }, run => { run.unsupported = ['seed', 'seed']; },
    run => { run.unsupported = ['maxOutputTokens']; }, run => run.trials.pop(),
    run => run.trials.reverse(), run => { run.trials[127] = run.trials[0]; },
    ...[{ model: 'other' }, { reason: 'error' }, { output: 0 }, { input: 4095 }, { output: 129 },
      { input: 1.5 }, { output: '4' }, { input: undefined }, { response: null }, { response: '\ud800' },
      { correct: true }].map(patch => run => Object.assign(run.trials[3], patch)),
  ]) {
    const run = responses();
    mutate(run);
    await assert.rejects(assess(run));
  }
  const raw = JSON.stringify(responses());
  await assert.rejects(grade(raw.replace('"input":', '"\\u0069nput":1,"input":')), /unique keys/);
  await assert.rejects(grade(raw.replace('"output":2', '"output":1.99999999999999999')), /integer/);
});

test('CLI confines exchange to .local.json, avoids overwrites and keeps replies out of errors', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'ape-portable-'));
  const file = join(dir, 'test.local.json');
  t.after(async () => {
    await unlink(file).catch(err => { if (err.code !== 'ENOENT') throw err; });
    await rmdir(dir);
  });
  const script = fileURLToPath(new URL('../eval/global/portable.mjs', import.meta.url));
  function cli(...args) {
    const proc = spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: 'utf8' });
    assert.ok(![proc.stdout, proc.stderr].join('').includes(marker));
    return proc;
  }
  assert.equal(cli('export', 'unsafe.json').status, 1);
  assert.equal(cli('export', file).status, 0);
  assert.equal(cli('export', file).status, 1);
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), prompts);
  const run = responses();
  run.trials[0].response = marker;
  await writeFile(file, JSON.stringify(run));
  assert.equal(cli('grade', file).stdout.trim(), display(await assess(run)).trim());
  assert.deepEqual(JSON.parse(cli('grade', file, '--json').stdout), await assess(run));
  for (const bad of [marker, Buffer.from([0xff]), JSON.stringify({ ...run, unsupported: [marker] })]) {
    await writeFile(file, bad);
    assert.equal(cli('grade', file).status, 1);
  }
});
