import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readText } from '../eval/run.mjs';
import { protocol, source } from '../eval/agent/suite-feedback/run.mjs';
import { summarize } from '../eval/agent/suite-feedback/summary.mjs';
import { build } from '../scripts/export-suite-feedback.mjs';

const study = await protocol();
const evidence = JSON.parse(await source('evidence.json'));
const data = summarize(study, evidence);
const generated = await build();
const clients = { codex: 'Codex', claude: 'Claude Code' };
const labels = { baseline: 'Original', counts: 'Guide only', optimized: 'Guide + reporter' };
const records = evidence.blocks.flatMap(({ agent, arm, repeat, trials }) =>
  trials.map(t => ({ agent, arm, repeat, ...study.items.find(item => item.id === t.id), t })));

test('public artifacts regenerate from the anonymized evidence, with no model or project text', async () => {
  const asset = path => readText(new URL('../docs/reporter/' + path, import.meta.url));
  assert.equal(await asset('feedback-data.js'), generated.script);
  assert.equal(await asset('feedback.csv'), generated.attempts);
  assert.equal(await source('results.md'), generated.report);
  assert.equal(await readText(new URL('../assets/agent-savings.svg', import.meta.url)), generated.chart);
  assert.doesNotMatch(generated.chart, /<script|href=|NaN|Infinity|undefined/);
  assert.equal(records.length, 180);
  assert.equal(data.uses, 200);
  for (const content of [generated.script, generated.attempts, generated.report, JSON.stringify(evidence)]) {
    assert.doesNotMatch(content, /\.agent-local|"(?:request|answer|files|reference|rubric|expected)"\s*:/);
    for (const item of study.items) assert.ok(!content.includes(item.request));
  }
});

test('the CSV counts each attempt once, including failed and incomplete calls', () => {
  const [head, ...lines] = generated.attempts.trimEnd().split('\n');
  const fields = head.split(',');
  assert.equal(lines.length, 180);
  const remaining = new Set(records);
  for (const line of lines) {
    const values = line.split(',');
    assert.equal(values.length, fields.length);
    const row = Object.fromEntries(fields.map((name, i) => [name, values[i]]));
    const match = records.find(p => clients[p.agent] === row.agent && labels[p.arm] === row.setup &&
      p.repeat === Number(row.round) && p.id === row.task);
    assert.ok(remaining.delete(match));
    const { language, workload, t } = match;
    assert.equal(row.language, language);
    assert.equal(row.workload, workload);
    assert.equal(row.first_pass, t.pass ? '1' : '0');
    assert.equal(row.eventual_pass, row.first_pass);
    assert.equal(row.hit_limit, t.status === 'limit' ? '1' : '0');
    assert.equal(row.usage_gap, t.status === 'unmetered' ? '1' : '0');
    assert.equal(Number(row.known_calls), t.calls.length);
    const sum = key => t.calls.reduce((total, call) => total + call[key], 0);
    assert.equal(Number(row.known_fresh), sum('input'));
    assert.equal(Number(row.known_cache_read), sum('cacheRead'));
    assert.equal(Number(row.known_cache_write), sum('cacheWrite'));
    assert.equal(Number(row.known_output), sum('output'));
    assert.equal(sum('extraCost'), 0);
    const base = sum('input') + 4 * sum('output');
    assert.equal(row.known_usd, ((base + sum('cacheRead') / 10 + 1.25 * sum('cacheWrite')) / 1e6).toFixed(8));
    assert.equal(row.known_full_price_usd, ((base + sum('cacheRead') + sum('cacheWrite')) / 1e6).toFixed(8));
    if (t.tools) {
      const checks = t.tools.filter(a => a.passes != null);
      assert.equal(Number(row.test_runs), checks.length);
      assert.equal(Number(row.test_bytes), checks.reduce((s, a) => s + a.bytes, 0));
      assert.equal(Number(row.reports_received), checks.filter(a => a.received).length);
    }
  }
  assert.equal(remaining.size, 0);
});

test('all 720 dashboard comparisons agree with the recorded calls and first passes', () => {
  const calc = vm.runInNewContext(generated.script + '\noptions => comparison(suiteFeedback, options)');
  let combinations = 0;
  for (const agent of Object.keys(clients))
    for (const [before, after] of [['baseline', 'optimized'], ['counts', 'optimized'], ['baseline', 'counts']])
      for (const workload of [undefined, ...study.plan.workloads])
        for (const language of [undefined, 'en', 'fr', 'es'])
          for (const repeat of [undefined, 1, 2])
            for (const price of ['observed', 'full']) {
              const view = calc({ agent, before, after, workload, language, repeat, price });
              for (const [arm, result] of [[before, view.before], [after, view.after]]) {
                const rows = records.filter(p => p.arm === arm && p.agent === agent &&
                  (!repeat || p.repeat === repeat) && (!workload || p.workload === workload) &&
                  (!language || p.language === language)).map(p => p.t);
                const calls = rows.flatMap(t => t.calls);
                const passed = rows.filter(t => t.pass).length;
                const gaps = rows.some(t => t.status === 'unmetered');
                const spend = calls.reduce((total, c) => total + c.input + 4 * c.output +
                  (price === 'full' ? c.cacheRead + c.cacheWrite : c.cacheRead / 10 + c.cacheWrite * 1.25), 0) / 1e6;
                assert.equal(result.attempts, rows.length);
                assert.equal(result.first, passed);
                assert.equal(result.success, passed);
                assert.equal(result.calls, calls.length);
                assert.equal(result.tokens, calls.reduce((n, c) => n + c.input + c.output + c.cacheRead + c.cacheWrite, 0));
                assert.ok(Math.abs(result.knownCost - spend) < 1e-12);
                if (gaps || !passed) assert.equal(result.costPerSuccess, null);
                else assert.ok(Math.abs(result.costPerSuccess - spend / passed) < 1e-12);
              }
              assert.equal(view.after.first - view.before.first, view.gained - view.lost);
              const a = view.before.costPerSuccess, b = view.after.costPerSuccess;
              if (!a || b == null) assert.equal(view.savings, null);
              else assert.ok(Math.abs(view.savings - (1 - b / a)) < 1e-12);
              combinations++;
            }
  assert.equal(combinations, 720);
});

test('stripping losses or altering blinded grades invalidates the study', () => {
  const missing = structuredClone(evidence);
  missing.blocks[0].trials.splice(0, 1);
  assert.throws(() => summarize(study, missing));
  const changed = structuredClone(evidence);
  const graded = changed.blocks.flatMap(b => b.trials).find(t => t.review != null);
  graded.grade = !graded.grade;
  assert.throws(() => summarize(study, changed));
});
