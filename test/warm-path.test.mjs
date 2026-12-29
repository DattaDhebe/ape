import assert from 'node:assert/strict';
import test from 'node:test';
import { source, protocol } from '../eval/agent/warm-path/run.mjs';
import { exact, writing, form } from '../eval/agent/warm-path/grade.mjs';
import { matching } from '../eval/agent/warm-path/transport.mjs';
import { inside } from '../eval/agent/warm-path/diagnose.mjs';
import { compare, verify, readPrices } from '../eval/agent/warm-path/report.mjs';

const study = await protocol();
const { plan, items, blocks } = study;
const code = items.find(t => t.workload === 'code');
const object = items.find(t => t.workload === 'extraction');
const label = items.find(t => t.workload === 'classification');
const prose = items.find(t => t.workload === 'writing');

test('native launcher arguments match the pinned 4B client and every workload occurs twice in each language', async () => {
  const launcher = await source('../route/native.mjs');
  const client = await source('client.mjs');
  const args = launcher.slice(launcher.indexOf('function client('), launcher.indexOf('// Send a single local turn')).trim();
  assert.ok(args && client.includes(args));
  assert.equal(blocks.length, 12);
  for (const [i, b] of blocks.entries()) {
    const rev = blocks.at(-i-1);
    assert.equal(b.agent, rev.agent);
    assert.equal(b.arm, rev.arm);
    assert.notEqual(b.repeat, rev.repeat);
    assert.deepEqual(b.schedule, rev.schedule.toReversed());
    assert.equal(new Set(b.schedule).size, 24);
  }
  for (const lang of ['en','es','fr']) for (const workload of plan.workloads) {
    assert.equal(items.filter(t => t.language === lang && t.workload === workload).length, 2);
  }
});

test('matching rejects changes to the normalized opening, missing partners and stale paths', () => {
  const m = matching('codex', 2);
  for (const id of ['a','b']) {
    m.accept('baseline', id, id, id + '1');
    m.accept('installed', id, id, id + '2');
    m.accept('optimized', id, id, 'shared');
  }
  m.finish();
  assert.throws(() => m.accept('optimized', 'a', 'a', 'shared'));
  assert.throws(() => m.accept('optimized', 'c', 'c', 'other'));
  const n = matching('claude', 1);
  n.accept('baseline', 'a', 'original', 'home');
  assert.throws(() => n.accept('installed', 'a', 'original', 'home'));
  assert.throws(() => n.accept('optimized', 'a', 'different', 'new'));
  assert.throws(() => n.finish());
});

test('grade the unchanged function, JSON and label with the frozen criteria', async () => {
  assert.ok(await exact(code, code.reference));
  assert.ok(!await exact(code, code.request.slice(code.request.lastIndexOf('\nfunction solve('))));
  assert.ok(!await exact(code, 'Here it is.\n' + code.reference));
  const text = JSON.stringify(object.expected);
  assert.ok(await exact(object, text));
  assert.ok(!await exact(object, '{' + text.slice(1,-1) + ',' + text.slice(1)));
  assert.ok(!await exact(object, text + '\nOK'));
  assert.ok(await exact(label, '\t' + label.expected + '\n'));
  assert.ok(!await exact(label, '**' + label.expected + '**'));
});

test('blinded grading merges exact repeats within a task and requires every rubric criterion', () => {
  const { id, lo, hi } = prose;
  const row = { id, answer: 'Draft example', status: 'complete', agent: 'codex', input: 120 };
  const panel = form(study, [row, { ...row, agent: 'claude' }, { ...row, status: 'exit', answer: 'Other' }]);
  assert.equal(panel.length, 1);
  assert.equal(panel[0].checks, '');
  assert.deepEqual(Object.keys(panel[0]).sort(), ['answer','checks','key','request','rubric','words']);
  const votes = ['1110','1101','1111'];
  for (const words of [lo, hi]) assert.ok(writing(prose, { id, votes, words }));
  for (const words of [lo - 1, hi + 1]) assert.ok(!writing(prose, { id, votes, words }));
  assert.ok(!writing(prose, { id, votes: ['1101','1101','1111'], words: hi }));
});

test('the retrospective check considers a single complete wrapper of the expected type', () => {
  const fence = String.fromCharCode(96).repeat(3);
  const value = fence + 'js\n' + code.reference + '\n' + fence;
  assert.equal(inside('code', value), code.reference);
  assert.equal(inside('extraction', value), null);
  assert.equal(inside('code', value + '\n' + value), null);
  assert.equal(inside('code', 'Try this.\n' + value), null);
  assert.equal(inside('extraction', fence + 'json\n{}\n' + fence), '{}');
  assert.equal(inside('classification', '**BETA**'), 'BETA');
  assert.equal(inside('classification', '**BETA** because'), null);
  assert.equal(inside('writing', '**BETA**'), null);
});

function sample() {
  const reviews = items.filter(t => t.workload === 'writing').map(t =>
    ({ id: t.id, words: t.lo, votes: ['1111','1111','1111'] }));
  const rows = blocks.flatMap(({ agent, arm, repeat, schedule }) => schedule.map(id => ({
    agent, arm, repeat, id, status: 'complete', first: true, success: true,
    review: id.startsWith('writing') ? reviews.findIndex(r => r.id === id) : null,
    call: { input: arm === 'optimized' ? 100 : 500, output: 5, cacheRead: 0, cacheWrite: 0, extraCost: 0 },
  })));
  return { hash: study.hash, reviews, rows };
}

test('qualification requires both prices, both comparison groups, every round and no lost first pass', () => {
  const data = sample();
  const inspect = () => verify(study, data).display;
  assert.deepEqual(inspect().qualified, { codex: true, claude: true });
  const trial = data.rows.find(t => t.agent === 'codex' && t.arm === 'optimized' && t.id === label.id);
  trial.first = trial.success = false;
  let result = inspect();
  assert.deepEqual(result.qualified, { codex: false, claude: true });
  const find = list => list.rows.find(r => r.agent === 'codex' && r.workload === 'classification' &&
    r.language === 'all' && !r.repeat && r.from === 'baseline' && r.to === 'optimized');
  assert.equal(find(result).lost, 1);
  assert.ok(find(result).inconsistent);
  trial.first = trial.success = true;
  for (const b of blocks) {
    if (b.arm !== 'optimized') continue;
    data.rows.filter(t => t.agent === b.agent && t.arm === b.arm && t.repeat === b.repeat &&
      t.id !== b.schedule[0]).forEach(t => { t.call.cacheRead = 400; });
  }
  result = inspect();
  assert.ok(compare(find(result), plan.rates).meets);
  assert.ok(!compare(find(result), { ...plan.rates, cacheRead: 1 }).meets);
  assert.deepEqual(result.qualified, { codex: false, claude: false });
});

test('missing charges, failures, impossible first passes and private fields cannot earn savings', () => {
  for (const change of [t => { t.status = 'exit'; }, t => { t.first = false; }, t => { t.answer = 'hidden'; },
    t => { t.call.cacheRead = 5; }, t => { t.call.output = 513; }, t => { t.call.trace = 'hidden'; },
    t => { t.id = 'unplanned'; }, t => { t.review = 0; }]) {
    const data = sample();
    change(data.rows[0]);
    assert.throws(() => verify(study, data));
  }
  const data = sample();
  const first = data.rows[0];
  Object.assign(first, { first: false, success: false, call: null, status: 'unmetered' });
  const result = verify(study, data).display;
  for (const r of result.rows.filter(r => r.agent === first.agent && r.from === first.arm && r.repeat === 1)) {
    assert.ok(r.interrupted);
    assert.equal(compare(r, plan.rates).savings, null);
    if (r.baseline.unknown) assert.equal(compare(r, plan.rates).a.perSuccess, null);
  }
  assert.equal(result.qualified.codex, false);
  const none = sample();
  for (const t of none.rows.filter(t => t.id.startsWith('code'))) t.first = t.success = false;
  const row = verify(study, none).display.rows.find(r => r.workload === 'code');
  const { a, savings } = compare(row, plan.rates);
  assert.equal(a.perSuccess, null);
  assert.equal(savings, null);
  assert.ok(a.spend > 0);
  const pooled = sample();
  for (const t of pooled.rows.filter(t => t.repeat === 1 && t.id.startsWith('code'))) t.first = t.success = false;
  const byTask = verify(study, pooled).display.rows.find(r => r.workload === 'code' && !r.repeat);
  assert.ok(byTask.undefinedRound);
  assert.ok(compare(byTask, plan.rates).savings !== null);
  assert.deepEqual(byTask.prices, { reason: 'unknown' });
});

test('read-rate ranges account for the worst round, losses and undefined costs', () => {
  const stats = { input: 100, output: 0, cacheRead: 0, cacheWrite: 0, extraCost: 0, success: 2, first: 2 };
  const row = { baseline: stats, optimized: { ...stats, input: 10, cacheRead: 100 } };
  const harder = { baseline: stats, optimized: { ...stats, input: 25, cacheRead: 100 } };
  const prices = rows => readPrices(rows, plan.rates);
  assert.deepEqual(prices([row]), { target: [0,60], stretch: [0,40] });
  assert.deepEqual(prices([row, harder]), { target: [0,45], stretch: [0,25] });
  assert.deepEqual(prices([{ ...row, lost: 1 }]), { reason: 'loss' });
  assert.deepEqual(prices([{ ...row, interrupted: true }]), { reason: 'unknown' });
  assert.deepEqual(prices([{ ...row, optimized: { ...stats, success: 0 } }]), { reason: 'unknown' });
  assert.deepEqual(prices([{ baseline: stats, optimized: stats }]), { target: null, stretch: null });
});
