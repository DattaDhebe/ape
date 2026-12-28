import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { readText } from '../eval/run.mjs';
import { build } from '../scripts/export-opening-results.mjs';
import { protocol, source } from '../eval/agent/opening-read/run.mjs';
import { summarize } from '../eval/agent/opening-read/summary.mjs';
import { comparison } from '../eval/agent/opening-read/views.mjs';

const study = await protocol();
const evidence = JSON.parse(await source('evidence.json'));
const read = path => readText(new URL('../docs/opening-read/' + path, import.meta.url));

test('anonymous results, before and after tables and attempt CSV reproduce all 144 records', async () => {
  const { script, report, attempts } = await build();
  assert.equal(script, await read('results.js'));
  assert.equal(attempts, await read('attempts.csv'));
  assert.equal(report, await source('results.md'));
  assert.doesNotMatch(script, /"(?:answer|prompt|request|files|tools|reviews|path|rubric)"\s*:/);
  const [header, ...lines] = attempts.trimEnd().split('\n');
  const names = header.split(',');
  assert.equal(lines.length, 144);
  const rows = lines.map(line => {
    const items = line.split(',');
    assert.equal(items.length, names.length);
    return Object.fromEntries(names.map((n, i) => [n, items[i]]));
  });
  const identity = r => [r.agent, r.round, r.workload, r.language, r.setup].join('/');
  assert.equal(new Set(rows.map(identity)).size, 144);
  assert.equal(rows.filter(r => r.usage_gap === '1').length, 1);
  const stopped = rows.find(r => r.usage_gap === '1');
  assert.equal(identity(stopped), 'Codex/2/code/en/First read');
  assert.equal(stopped.first_pass, '0');
  assert.equal(stopped.known_calls, '3');
  assert.equal(stopped.executable_repair, '');
  const code = rows.filter(r => r.workload === 'code');
  assert.equal(code.length, 36);
  assert.equal(code.filter(r => r.saved_repair === '1').length, 32);
  assert.equal(code.filter(r => r.visible_tests_passed === '1').length, 21);
  assert.equal(code.filter(r => r.executable_repair === '1').length, 5);
  assert.equal(code.filter(r => r.first_pass === '1').length, 3);
  for (const r of rows) {
    if (r.workload !== 'code' || r.usage_gap === '1') {
      assert.equal(r.saved_repair + r.visible_tests_passed + r.executable_repair, '');
    }
    if (r.saved_repair !== '1') assert.equal(r.visible_tests_passed, '');
    if (r.executable_repair === '1') assert.equal(r.visible_tests_passed, '1');
  }
  const all = evidence.blocks.flatMap(b => b.trials);
  const charges = all.flatMap(t => t.calls);
  assert.equal(rows.reduce((n, r) => n + Number(r.known_calls), 0), charges.length);
  assert.equal(rows.reduce((n, r) => n + Number(r.first_pass), 0), all.filter(t => t.pass).length);
  assert.ok(rows.every(r => r.first_pass === r.eventual_pass));
  for (const [field, column] of [['input','known_fresh'], ['output','known_output'],
    ['cacheRead','known_cache_read'], ['cacheWrite','known_cache_write']]) {
    assert.equal(rows.reduce((n, r) => n + Number(r[column]), 0), charges.reduce((n, c) => n + c[field], 0));
  }
  for (const row of rows) {
    const fresh = Number(row.known_fresh), cached = Number(row.known_cache_read);
    const writes = Number(row.known_cache_write), output = Number(row.known_output);
    assert.equal(row.known_usd, ((fresh + cached / 10 + writes * 1.25 + output * 4) / 1e6).toFixed(8));
    assert.equal(row.known_full_price_usd, ((fresh + cached + writes + output * 4) / 1e6).toFixed(8));
  }
});

test('each browser filter preserves paired losses, usage gaps and undefined costs at both prices', async () => {
  const window = {};
  runInNewContext(await read('results.js'), { window });
  const { data, comparison } = window.apeOpeningResults;
  assert.equal(data.release, false);
  assert.equal(data.qualifies.codex || data.qualifies.claude, false);
  let cases = 0;
  for (const agent of ['codex', 'claude']) {
    for (const [before, after] of [['baseline', 'counts'], ['baseline', 'optimized'], ['counts', 'optimized']]) {
      for (const workload of [undefined, ...study.plan.workloads]) {
        for (const language of [undefined, 'en', 'es', 'fr']) {
          for (const repeat of [undefined, 1, 2]) {
            for (const price of ['observed', 'full']) {
              const options = { agent, before, after, workload, language, repeat, price };
              const result = comparison(data, options);
              const a = result.before, b = result.after;
              assert.equal(a.attempts, (repeat ? 1 : 2) * (language ? 1 : 3) * (workload ? 1 : 4));
              assert.equal(a.attempts, b.attempts);
              assert.equal(a.first - result.lost + result.gained, b.first);
              const interrupted = agent === 'codex' && after === 'optimized' && repeat !== 1;
              assert.equal(result.interrupted, interrupted);
              const gap = interrupted && (!language || language === 'en') && (!workload || workload === 'code');
              assert.equal(b.unknown, Number(gap));
              for (const r of [a, b]) {
                assert.equal(r.success, r.first);
                assert.equal(r.repairs, workload && workload !== 'code' ? 0 : (repeat ? 1 : 2) * (language ? 1 : 3));
                assert.ok(r.repairs >= r.saved && r.saved >= r.visible &&
                  r.visible >= r.executable && r.executable >= r.delivered);
                if (workload === 'code') assert.equal(r.delivered, r.first);
                assert.equal(r.costPerSuccess, r.unknown || !r.first ? null : r.knownCost / r.first);
              }
              assert.equal(result.savings, gap || !a.first || !b.first ? null : 1 - b.costPerSuccess / a.costPerSuccess);
              cases++;
            }
          }
        }
      }
    }
  }
  assert.equal(cases, 720);
});

test('the README shows matched results and leaves interrupted cost per success unknown', async () => {
  const data = summarize(study, evidence);
  const readme = await readText(new URL('../README.md', import.meta.url));
  const value = n => n === null ? 'unknown' : '$' + (Math.round(n * 1e6) / 1e6).toFixed(6);
  const fields = [r => r.first + '/' + r.attempts,
    r => (r.unknown ? '≥' : '') + r.tokens.toLocaleString('en-US'),
    r => (r.unknown ? '≥' : '') + value(r.knownCost), r => value(r.costPerSuccess)];
  for (const [agent, name] of [['codex', 'Codex'], ['claude', 'Claude Code']]) {
    const { before, after } = comparison(data, { agent });
    const values = fields.map(f => [before, after].map(f).join(' → '));
    assert.ok(readme.includes('| ' + [name, ...values].join(' | ') + ' |'));
  }
  const percent = v => Math.abs(v.savings * 100).toFixed(1) + '%';
  const overall = comparison(data, { agent: 'claude' });
  const writing = comparison(data, { agent: 'claude', workload: 'writing' });
  assert.ok(overall.savings > 0 && writing.savings < 0);
  assert.ok(readme.includes('fell ' + percent(overall) + ' overall but rose ' + percent(writing) + ' for writing'));
  assert.ok(readme.includes('Automatic reads stay off.'));
});

test('the reduction in calls came from repairs, while the extra passes were one-call Spanish answers', () => {
  const data = summarize(study, evidence);
  const view = workload => comparison(data, { agent: 'claude', workload });
  const all = view(), repairs = view('code');
  for (const row of [all, repairs]) assert.equal(row.before.calls - row.after.calls, 12);
  assert.equal(repairs.before.executable - repairs.after.executable, 1);
  assert.equal(repairs.before.tokens - repairs.after.tokens, 56603);
  assert.equal(all.before.tokens - all.after.tokens, 54574);
  const changes = data.pairs.filter(t => t.baseline.pass !== t.optimized.pass);
  assert.equal(changes.length, 6);
  for (const row of changes) {
    assert.equal(row.language, 'es');
    assert.ok(['classification', 'extraction'].includes(row.workload));
    assert.equal(row.optimized.pass, true);
    assert.equal(row.optimized.firstReceipts, 1);
    for (const arm of ['baseline', 'counts', 'optimized']) {
      assert.equal(row[arm].calls, 1);
      const block = evidence.blocks.find(b => b.agent === row.agent && b.repeat === row.repeat && b.arm === arm);
      const item = study.items.find(t => t.language === row.language && t.workload === row.workload);
      const trial = block.trials.find(t => t.id === item.id);
      assert.equal(trial.grade, arm === 'optimized');
      assert.equal(trial.tools.some(t => t.source && t.received), arm === 'optimized');
    }
  }
});

test('the anonymous verifier rejects a dropped charge class, extra answer or manufactured result', () => {
  const block = evidence.blocks.find(b => b.agent === 'codex' && b.repeat === 2 && b.arm === 'optimized');
  const bad = patch => {
    const data = structuredClone(evidence);
    const t = data.blocks[evidence.blocks.indexOf(block)].trials.find(t => t.status === 'unmetered');
    patch(t);
    assert.throws(() => summarize(study, data));
  };
  bad(t => { delete t.calls[0].cacheWrite; });
  bad(t => { t.pass = true; });
  bad(t => { t.answer = 'placeholder'; });
});
