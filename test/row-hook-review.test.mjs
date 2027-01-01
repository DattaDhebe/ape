import test from 'node:test';
import assert from 'node:assert/strict';
import { blind } from '../eval/agent/catalog/review.mjs';
import { protocol, screen } from '../eval/agent/row-hook/run.mjs';
import { grade, verify } from '../eval/agent/row-hook/review.mjs';
import { fact } from '../eval/agent/row-hook/client.mjs';
import examples from '../docs/row-hook/examples.mjs';

const study = await protocol();
const selection = screen(study);

test('each demo question replays the actual hook on the frozen public project', () => {
  for (const { id, language, question, addition } of examples) {
    const source = id ? study.tasks.find(t => t.id === id) : study.controls.find(t => t.request === question);
    assert.equal(source.request, question);
    assert.equal(source.language, language);
    assert.equal(fact({ request: question, files: study.tasks[0].files }), addition);
  }
});

function example() {
  const trials = study.blocks.flatMap(({ agent, round, arm, schedule }) => schedule.map(t => ({
    id: t.id, language: t.language, workload: t.workload, agent, round, arm,
    active: arm === 'optimized' && selection.selected.includes(t.id), matched: true,
    answer: t.workload === 'writing' ? 'anonymous reply' : t.workload === 'code' ? 'done' : t.expected,
    calls: [{ input: 500, cacheRead: 40, cacheWrite: 0, output: 20, extraCost: 0 }],
    tools: [], status: 'complete', edited: false, verified: false, working: false,
  })));
  const { items } = blind(trials, study.tasks);
  const ballots = ['0111', '1011', '1101'].map(bits => Object.fromEntries(items.map(i => [i.id, bits])));
  return { trials, items, ballots };
}

test('the diagnostic cohort includes every fallback and fails general multilingual coverage', () => {
  assert.deepEqual(selection, { selected: ['en-1', 'en-3', 'fr-1'], wrong: [], controls: [] });
  assert.equal(study.earlier.length + study.controls.length, 72);
  const { trials, ballots } = example();
  const { rows } = grade(study, trials, ballots);
  assert.equal(rows.filter(r => r.active).length, 12);
  assert.equal(rows.filter(r => r.workload === 'extraction' && !r.active && r.arm === 'optimized').length, 36);
});

test('grade the exact task even when language and workload coincide, and exclude failed attempts from passes', () => {
  const { trials, ballots } = example();
  const good = trials.find(r => r.id === 'en-1');
  const wrong = trials.find(r => r.id === 'en-2');
  wrong.answer = good.answer;
  trials.find(r => r.id === 'fr-1').status = 'limit';
  const { rows } = grade(study, trials, ballots);
  assert.equal(rows.find(r => r.id === good.id).passed, true);
  assert.equal(rows.find(r => r.id === wrong.id).passed, false);
  assert.equal(rows.find(r => r.id === 'fr-1').passed, false);
  assert.equal(rows.filter(r => r.workload === 'extraction' && r.passed).length, 94);
  assert.equal(rows.some(r => r.workload === 'code' && r.passed), false);
});

test('blind within language and require a majority on each criterion, even when replies are repeated', () => {
  const { trials, items, ballots } = example();
  assert.equal(items.length, 2);
  assert.deepEqual(Object.keys(items[0]).sort(), ['answer', 'id', 'request', 'rubric']);
  const original = grade(study, trials, ballots);
  assert.equal(original.rows.filter(r => r.workload === 'writing' && r.passed).length, 16);
  assert.ok(!JSON.stringify(original).includes('anonymous reply'));
  ballots[1].W01 = '0011';
  const revised = grade(study, trials, ballots);
  assert.equal(revised.rows.filter(r => r.workload === 'writing' && r.passed).length, 8);
  assert.deepEqual(original.reviews, revised.reviews);
  assert.throws(() => grade(study, trials, ballots.slice(1)));
  ballots[1].W01 = '1011 comment';
  assert.throws(() => grade(study, trials, ballots));
});

test('public grading rejects private fields, reordered tasks, unearned activations, invalid votes and uncounted limits', () => {
  const { trials, ballots } = example();
  const good = grade(study, trials, ballots);
  for (const mutate of [
    d => { d.log = 'private'; },
    d => { d.rows[0].answer = 'private'; },
    d => { d.rows[0].calls[0].path = 'private'; },
    d => { d.rows[0].calls[0].output = study.plan.output; },
    d => { d.rows[0].calls[0].extraCost = 1; },
    d => { d.reviews[0] = 'W01'; },
    d => { d.rows.reverse(); },
    d => { for (const r of d.rows) r.active = false; },
    d => { d.rows.find(r => r.workload === 'writing').passed = false; },
    d => { d.planHash = 'different'; },
  ]) {
    const copy = structuredClone(good);
    mutate(copy);
    assert.throws(() => verify(copy, study));
  }
});
