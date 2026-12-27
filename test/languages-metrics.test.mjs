import assert from 'node:assert/strict';
import test from 'node:test';
import { blind } from '../eval/agent/report.mjs';
import { record } from '../eval/agent/grounded/report.mjs';
import { comparisons, csv, perPass, saved, table } from '../eval/agent/languages/metrics.mjs';
import { protocol } from '../eval/agent/languages/run.mjs';

// Use the pinned schedule with synthetic answers, votes and provider calls.
// Each extraction answer is correct, but the second lacks a source receipt.
const study = await protocol('es');
const runs = study.blocks.map(({ arm, schedule }) => ({
  trials: schedule.map(({ id }) => {
    const item = study.items.find(t => t.id === id);
    const answer = item.file ? '' : item.rubric ? 'synthetic prose' :
      typeof item.expected === 'string' ? item.expected : JSON.stringify(item.expected);
    const read = !item.inline && item.workload === 'classification';
    const tools = read ? [{ tool: 'read_file', at: 1, ok: true, bytes: 20,
      source: true, received: true, receivedAt: 2 }] : [];
    const calls = Array.from({ length: read ? 2 : 1 }, () => ({
      input: { baseline: 900, counts: 500, optimized: 300 }[arm],
      output: 10, cacheRead: 20, cacheWrite: 8, extraCost: 0,
    }));
    return { id, answer, status: 'complete', tools, calls };
  }),
}));
const panel = blind(study.items, runs).map(r => ({ ...r, votes: ['1111', '1111', '0000'], checks: '1111' }));
const data = await record(study, runs, panel);
const rows = comparisons(study, data);
const find = (list, workload, repeat = 0, agent = 'codex') =>
  list.find(r => r.agent === agent && r.workload === workload && r.repeat === repeat);
const trial = (copy, arm, repeat, task) => copy.blocks.find(b =>
  b.agent === 'codex' && b.arm === arm && b.repeat === repeat).trials.find(t => t.id === 'suite-' + task);
const csvRow = (list, prefix) => {
  const [header, ...lines] = csv(list).trimEnd().split('\n');
  const values = lines.find(line => line.startsWith(prefix)).split(',');
  return Object.fromEntries(header.split(',').map((key, index) => [key, values[index]]));
};

test('both cache prices include failed attempts and all tool turns, with undefined cost for no passes', () => {
  assert.equal(rows.length, 30);
  const { project, translated, contrasts } = find(rows, 'extraction');
  assert.deepEqual([project.attempts, project.passes, project.calls, project.tokens], [4, 2, 4, 3752]);
  assert.deepEqual([project.discounted, project.full], [0.003808, 0.003872]);
  assert.equal(perPass(project, 'discounted'), 0.001904);
  assert.equal(perPass(translated, 'full'), 0.000736);
  assert.deepEqual(contrasts.map(c => [c.from, c.to, c.threshold, c.stretch]), [
    ['project', 'english', true, false], ['project', 'translated', true, true], ['english', 'translated', true, false],
  ]);
  const labels = find(rows, 'classification', 2, 'claude').project;
  assert.deepEqual([labels.passes, labels.consulted, labels.calls, labels.tokens], [2, 1, 3, 2814]);
  const code = find(rows, 'code');
  assert.equal(perPass(code.project, 'discounted'), null);
  assert.equal(saved(code.project, code.translated, 'full'), null);
  assert.ok(code.contrasts.every(c => !c.threshold && !c.stretch));
  const overall = find(rows, 'all').contrasts[1];
  assert.deepEqual([overall.threshold, overall.stretch, overall.target, overall.stretchTarget], [true, true, false, false]);
  assert.ok(contrasts[1].target && contrasts[1].stretchTarget);
});

test('client exits and exhausted calls stay in the denominator and total spend', () => {
  const copy = structuredClone(data);
  const exit = trial(copy, 'optimized', 1, 'classification-01');
  const limit = trial(copy, 'optimized', 1, 'classification-02');
  Object.assign(exit, { status: 'exit', pass: false });
  Object.assign(limit, { status: 'limit', pass: false });
  while (limit.calls.length < study.plan.limit) limit.calls.push({ ...limit.calls[0] });
  const changed = comparisons(study, copy);
  const { translated, contrasts } = find(changed, 'classification');
  assert.deepEqual([translated.exits, translated.limits, translated.calls, translated.attempts, translated.passes],
    [1, 1, 12, 4, 2]);
  assert.equal(perPass(translated, 'discounted'), 0.002112);
  assert.equal(contrasts[1].lost, 2);
  assert.equal(contrasts[1].threshold, false);
});

test('equal aggregate passes or working files cannot conceal losses on different rounds', () => {
  const copy = structuredClone(data);
  for (const [arm, repeat] of [['counts', 1], ['optimized', 2]]) {
    const label = trial(copy, arm, repeat, 'classification-01');
    label.grade = label.pass = false;
    // A working file without a verified test receipt earns no delivery pass.
    const fix = trial(copy, arm, repeat, 'code-02');
    fix.tools.push({ tool: 'write_file', at: 1, ok: true, bytes: 6 });
    Object.assign(fix, { empty: false, executable: true, publicPassed: true });
  }
  const changed = comparisons(study, copy);
  const labels = find(changed, 'classification');
  const pair = labels.contrasts[2];
  assert.deepEqual([labels.english.passes, labels.translated.passes, pair.lost, pair.gained], [3, 3, 1, 1]);
  assert.equal(pair.threshold, false);
  assert.equal(find(changed, 'classification', 1).contrasts[2].gained, 1);
  assert.equal(find(changed, 'classification', 2).contrasts[2].lost, 1);
  const overall = find(changed, 'all');
  assert.deepEqual([overall.english.working, overall.translated.working, overall.contrasts[2].lostWorking], [1, 1, 1]);
  const first = find(changed, 'all', 1);
  assert.equal(first.contrasts[2].lost, 0);
  assert.ok(saved(first.english, first.translated, 'full') > 0.3);
  assert.equal(first.contrasts[2].threshold, false);
});

test('pooled savings need both rounds and both prices, including the exact 30% and 50% boundaries', () => {
  const copy = structuredClone(data);
  for (const b of copy.blocks) for (const t of b.trials) for (const c of t.calls) {
    Object.assign(c, { input: { baseline: 960, counts: 660, optimized: 460 }[b.arm], cacheRead: 0, cacheWrite: 0 });
    if (b.arm !== 'optimized') continue;
    if (t.id.includes('extraction') && b.repeat === 2) c.input = 760;
    if (t.id.includes('classification')) c.cacheRead = 600;
  }
  const changed = comparisons(study, copy);
  const { contrasts } = find(changed, 'writing');
  assert.equal(contrasts[0].threshold, true);
  assert.equal(contrasts[1].stretch, true);
  const a = find(changed, 'extraction');
  assert.ok(saved(a.project, a.translated, 'full') > 0.3);
  assert.equal(find(changed, 'extraction', 1).contrasts[1].threshold, true);
  assert.equal(find(changed, 'extraction', 2).contrasts[1].threshold, false);
  assert.equal(a.contrasts[1].threshold, false);
  assert.equal(find(changed, 'extraction', 1).contrasts[1].target, false);
  const rejected = csvRow(changed, 'codex,es,extraction,1,project,translated,discounted,');
  assert.deepEqual([rejected.per_success_savings_pct, rejected.target, rejected.stretch], ['50', '0', '0']);
  const qualified = csvRow(changed, 'codex,es,writing,both,project,translated,full,');
  assert.deepEqual([qualified.per_success_savings_pct, qualified.target, qualified.stretch], ['50', '1', '1']);
  const b = find(changed, 'classification');
  assert.ok(saved(b.project, b.translated, 'discounted') > 0.3);
  assert.ok(saved(b.project, b.translated, 'full') < 0);
  assert.equal(b.contrasts[1].threshold, false);
});

test('a missing charge preserves known tokens, withholds affected bills and disqualifies only that client', () => {
  const copy = structuredClone(data);
  const t = trial(copy, 'counts', 2, 'extraction-02');
  const { id, calls } = t;
  for (const key of Object.keys(t)) delete t[key];
  Object.assign(t, { id, calls, status: 'unmetered', problem: 'no-final' });
  const changed = comparisons(study, copy);
  const { project, english, translated } = find(changed, 'extraction');
  assert.deepEqual([english.missing, english.calls, english.tokens, english.passes], [1, 4, 2152, 2]);
  assert.deepEqual([english.knownDiscounted, english.knownFull], [0.002208, 0.002272]);
  assert.deepEqual([english.discounted, english.full, perPass(english, 'full')], [null, null, null]);
  assert.equal(saved(project, english, 'discounted'), null);
  assert.ok(saved(project, translated, 'discounted') > 0.5);
  assert.ok(changed.filter(r => r.agent === 'codex').every(r => r.interrupted && r.contrasts.every(c => !c.threshold)));
  assert.deepEqual(changed.filter(r => r.agent === 'claude'), rows.filter(r => r.agent === 'claude'));
  assert.match(table(changed), /≥[\d,]+ · —/);
  const line = csvRow(changed, 'codex,es,extraction,both,project,english,full,');
  assert.deepEqual([line.known_usd_before, line.known_usd_after], ['0.003872', '0.002272']);
  assert.equal(csvRow(changed, 'codex,es,extraction,both,project,english,discounted,').known_usd_after, '0.002208');
  assert.deepEqual([line.estimated_usd_after, line.per_success_usd_after, line.per_success_savings_pct], ['', '', '']);
  assert.deepEqual([line.target, line.interrupted, line.missing_after], ['0', '1', '1']);
});

test('exports include all price pairs without answers and reject corrupted evidence before aggregating', () => {
  const text = csv(rows);
  assert.equal(text, csv(comparisons(study, data)));
  const [header, ...lines] = text.trimEnd().split('\n');
  assert.equal(lines.length, 180);
  assert.equal(new Set(lines.map(line => line.split(',').slice(0, 7).join(','))).size, lines.length);
  assert.ok(lines.every(line => line.split(',').length === header.split(',').length));
  const code = csvRow(rows, 'claude,es,code,1,project,translated,full,');
  assert.deepEqual([code.estimated_usd_after, code.per_success_usd_after, code.per_success_savings_pct],
    ['0.000736', '', '']);
  assert.doesNotMatch(text, /synthetic prose|request|answer|suite-/);
  assert.equal(table(rows).split('\n').length, 4);
  const copy = structuredClone(data);
  trial(copy, 'optimized', 1, 'extraction-01').calls[0].input = -1;
  assert.throws(() => comparisons(study, copy), /usage/);
});
