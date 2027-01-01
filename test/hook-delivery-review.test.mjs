import assert from 'node:assert/strict';
import test from 'node:test';
import { compare, summarize } from '../docs/row-hook/score.mjs';
import { blind } from '../eval/agent/catalog/review.mjs';
import { categories } from '../eval/agent/checked/diagnose.mjs';
import { protocol } from '../eval/agent/hook-delivery/run.mjs';
import { grade, verify, view } from '../eval/agent/hook-delivery/review.mjs';
import { screen } from '../eval/agent/row-hook/run.mjs';

const study = await protocol();
const { selected } = screen(study);
const adapter = rows => rows.find(r => r.arm === 'adapter' && r.id === 'en-1');
const call = () => ({ input: 500, cacheRead: 50, cacheWrite: 0, output: 40, extraCost: 0 });

function fixture() {
  const trials = study.blocks.flatMap(({ agent, round, arm, schedule }) => schedule.map(t => {
    const edit = t.workload === 'code';
    return {
      agent, round, arm, id: t.id, language: t.language, workload: t.workload,
      active: arm !== 'baseline' && selected.includes(t.id), matched: true,
      status: 'complete', failure: null, edited: edit, working: edit, verified: edit,
      calls: Array.from({ length: edit ? 3 : 1 }, call),
      tools: edit ? ['write_file', 'check'].map(tool => ({ tool, ok: true })) : [],
      answer: edit ? 'done' : t.workload === 'writing' ? 'private example' : t.expected,
    };
  }));
  const { items } = blind(trials, study.tasks);
  const ballots = ['0111', '1011', '1101'].map(bits => Object.fromEntries(items.map(i => [i.id, bits])));
  return { trials, ballots };
}

test('native and adapted Codex views differ only in the 36 delivery attempts', () => {
  const { trials, ballots } = fixture();
  const changed = adapter(trials);
  changed.answer = trials.find(r => r.id === 'en-2').answer;
  changed.calls.push(call());
  const { rows } = grade(study, trials, ballots);
  assert.equal(rows.length, 180);
  assert.equal(rows.filter(r => r.active).length, 18);
  assert.equal(rows.filter(r => r.arm === 'adapter').length, 36);
  assert.equal(adapter(rows).passed, false);
  const native = view(rows), adapted = view(rows, true);
  const shared = r => r.agent === 'claude' || r.arm === 'baseline';
  assert.equal(native.filter(shared).length, 108);
  assert.deepEqual(native.filter(shared), adapted.filter(shared));
  for (const group of [native, adapted]) {
    assert.equal(group.length, 144);
    assert.ok(group.every(r => !('failure' in r) && r.arm !== 'adapter'));
    const lookup = r => r.agent === 'codex' && r.workload === 'extraction' && !r.round;
    const costs = summarize(group).filter(lookup);
    assert.deepEqual(costs.map(r => r.attempts), [24, 24]);
    assert.deepEqual(costs.map(r => r.nCalls), [24, group === native ? 24 : 25]);
    assert.equal(compare(group).find(lookup).lost, group === native ? 0 : 1);
  }
});

test('one blind ballot spans all agents, including a writing reply unique to the adapter', () => {
  const { trials } = fixture();
  const index = trials.findIndex(r => r.id === 'writing-en' && r.arm === 'adapter');
  trials[index].answer = 'private adapter example';
  const { items, lookup } = blind(trials, study.tasks);
  assert.equal(items.length, 3);
  for (const item of items) assert.deepEqual(Object.keys(item).sort(), ['answer', 'id', 'request', 'rubric']);
  const ballots = ['0111', '1011', '1101'].map(bits => Object.fromEntries(items.map(i => [i.id, bits])));
  const special = lookup(trials[index]);
  ballots[1][special] = '0011';
  const data = grade(study, trials, ballots);
  assert.equal(data.reviews[index], special);
  assert.equal(data.rows.filter(r => r.workload === 'writing' && r.passed).length, 19);
  assert.ok(!data.rows[index].passed);
  assert.doesNotMatch(JSON.stringify(data), /private|answer/);
  const english = data.rows.flatMap((r, i) => r.id === 'writing-en' && i !== index ? [data.reviews[i]] : []);
  assert.equal(new Set(english).size, 1);
  const swapped = structuredClone(data);
  swapped.reviews[trials.findIndex(t => t.id === 'writing-es')] = english[0];
  assert.throws(() => verify(swapped, study));
  assert.throws(() => grade(study, trials, ballots.slice(1)));
  delete ballots[0][special];
  assert.throws(() => grade(study, trials, ballots));
});

test('a missing adapter charge invalidates only that comparison and retains the counted dispatch', () => {
  const { trials, ballots } = fixture();
  Object.assign(adapter(trials), { status: 'unmetered', failure: 'tool-json', answer: '' });
  const data = grade(study, trials, ballots);
  const lookup = r => r.agent === 'codex' && r.workload === 'extraction' && !r.round;
  const native = view(data.rows), adapted = view(data.rows, true);
  assert.equal(compare(native).find(lookup).saved, 0);
  assert.equal(compare(adapted).find(lookup).saved, null);
  const after = summarize(adapted).find(r => lookup(r) && r.arm === 'optimized');
  assert.equal(after.nCalls, 25);
  assert.equal(after.passed, 23);
  assert.equal(after.spend, null);
  for (const failure of [...categories, 'timeout', 'http', 'transport']) {
    adapter(data.rows).failure = failure;
    assert.equal(verify(data, study), data);
  }
  for (const failure of [null, undefined, 'private detail', { message: 'private' }]) {
    adapter(data.rows).failure = failure;
    assert.throws(() => verify(data, study));
  }
});

test('an opening mismatch affects all three setups for the same Codex task and round', () => {
  const { trials, ballots } = fixture();
  const first = adapter(trials);
  first.matched = false;
  assert.throws(() => grade(study, trials, ballots));
  const pair = r => r.agent === first.agent && r.id === first.id && r.round === first.round;
  for (const row of trials.filter(pair)) row.matched = false;
  const { rows } = grade(study, trials, ballots);
  for (const choice of [false, true]) {
    const changes = compare(view(rows, choice));
    assert.equal(changes.find(r => r.agent === 'codex' && r.workload === 'all' && !r.round).saved, null);
    assert.equal(changes.find(r => r.agent === 'claude' && r.workload === 'all' && !r.round).saved, 0);
  }
});

test('the verifier rejects unsafe fields, altered order, wrong limits, activations and invented checks', () => {
  const { trials, ballots } = fixture();
  const data = grade(study, trials, ballots);
  for (const mutate of [
    d => { d.planHash = 'changed'; },
    d => { d.rows.reverse(); },
    d => { d.rows.pop(); },
    d => { d.reply = 'private'; },
    d => { d.rows[0].opening = 'private'; },
    d => { adapter(d.rows).answer = 'private'; },
    d => { adapter(d.rows).calls[0].path = 'private'; },
    d => { adapter(d.rows).calls[0].extraCost = 1; },
    d => { adapter(d.rows).calls[0].output = study.plan.output; },
    d => { adapter(d.rows).calls[0].input = study.plan.context; },
    d => { adapter(d.rows).active = false; },
    d => { adapter(d.rows).failure = 'timeout'; },
    d => { delete adapter(d.rows).failure; },
    d => { d.rows.find(r => r.workload === 'writing').passed = false; },
    d => { d.reviews[0] = 'W01'; },
    d => { d.ballots[0].W01 = '1001 comment'; },
    d => { d.rows.find(r => r.workload === 'code').tools.reverse(); },
    d => { Object.assign(d.rows.find(r => r.workload === 'code'), { passed: false, verified: false }); },
  ]) {
    const copy = structuredClone(data);
    mutate(copy);
    assert.throws(() => verify(copy, study));
  }
});
