import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { build } from '../scripts/export-tool-guide.mjs';
import { protocol, source } from '../eval/agent/tool-guide/run.mjs';
import { summarize } from '../eval/agent/tool-guide/summary.mjs';

const study = await protocol();
const evidence = JSON.parse(await source('evidence.json'));
const { attempts, script, report } = await build();
const published = runInNewContext(script + '\n(options) => comparison(toolGuideStudy, options)');
const clients = { codex: 'Codex', claude: 'Claude Code' };
const setups = { baseline: 'Original', counts: 'Tool guide', optimized: 'Guide + reporter' };
const rows = evidence.blocks.flatMap(b => b.trials.map(t => {
  const item = study.items.find(i => i.id === t.id);
  const tools = t.tools ?? [];
  const needed = !item.file && !item.inline;
  const last = tools.findLastIndex(a => a.tool === 'write_file' && a.ok);
  const sum = key => t.calls.reduce((n, c) => n + c[key], 0);
  const input = sum('input'), output = sum('output'), read = sum('cacheRead'), write = sum('cacheWrite');
  const base = input + 4 * output;
  return {
    agent: b.agent, arm: b.arm, repeat: b.repeat, t, item,
    tokens: input + output + read + write, calls: t.calls.length,
    observed: (base + 0.1 * read + 1.25 * write) / 1e6, full: (base + read + write) / 1e6,
    needsSource: needed, readFirst: needed && tools[0]?.tool === 'read_file' && !!tools[0].source,
    sourceReceived: needed && tools.some(a => a.source && a.received),
    verified: last >= 0 && tools.some((a, i) => i > last && a.tool === 'check' && a.ok && a.received),
  };
}));

test('only anonymized grades and counts go to the public table, CSV and browser', async () => {
  const read = ext => readFile(new URL('../docs/reporter/tool-guide' + ext, import.meta.url), 'utf8');
  assert.equal(await read('-data.js'), script);
  assert.equal(await read('.csv'), attempts);
  assert.equal(await source('results.md'), report);
  for (const text of [script, report, attempts, JSON.stringify(evidence)]) {
    assert.doesNotMatch(text, /\.agent-local|"(?:answer|request|reference|expected|files|path|input_text|content|arguments|rubric)"\s*:/);
    for (const item of study.items) assert.ok(!text.includes(item.request));
  }
  const wrong = structuredClone(evidence);
  wrong.blocks[0].trials[0].calls[0].extraCost = 1;
  assert.throws(() => summarize(study, wrong));
  const missing = structuredClone(evidence);
  missing.blocks[0].trials.pop();
  assert.throws(() => summarize(study, missing));
});

test('each attempted task occurs once in the CSV with its full known charges and receipts', () => {
  const [head, ...lines] = attempts.trimEnd().split('\n');
  const keys = head.split(',');
  const remaining = new Set(rows);
  assert.equal(remaining.size, 180);
  for (const line of lines) {
    const data = line.split(',');
    assert.equal(data.length, keys.length);
    const entry = Object.fromEntries(keys.map((k, i) => [k, data[i]]));
    const row = rows.find(r => clients[r.agent] === entry.agent && setups[r.arm] === entry.setup &&
      r.repeat === +entry.round && r.item.id === entry.task);
    assert.ok(remaining.delete(row));
    assert.equal(entry.language, row.item.language);
    assert.equal(entry.workload, row.item.workload);
    assert.equal(+entry.first_pass, +!!row.t.pass);
    assert.equal(entry.eventual_pass, entry.first_pass);
    assert.equal(+entry.known_calls, row.calls);
    assert.equal(+entry.known_fresh + +entry.known_output + +entry.known_cache_read + +entry.known_cache_write, row.tokens);
    assert.equal(entry.known_usd, row.observed.toFixed(8));
    assert.equal(entry.known_full_price_usd, row.full.toFixed(8));
    assert.equal(+entry.known_extra_usd, 0);
    const gap = row.t.status === 'unmetered';
    assert.equal(+entry.usage_gap, +gap);
    for (const [field, key] of [['needs_source', 'needsSource'], ['read_source_first', 'readFirst'],
      ['source_received', 'sourceReceived'], ['final_pass_received', 'verified']]) {
      assert.equal(entry[field], gap ? '' : String(Number(row[key])));
    }
  }
  assert.equal(remaining.size, 0);
});

function near(actual, expected) {
  if (expected === null) assert.equal(actual, null);
  else assert.ok(typeof actual === 'number' && Math.abs(actual - expected) < 1e-10);
}

test('all 720 combinations of client, setup, workload, language, round and price reconcile to recorded attempts', () => {
  let n = 0;
  for (const agent of Object.keys(clients)) for (const [before, after] of
    [['baseline', 'counts'], ['baseline', 'optimized'], ['counts', 'optimized']]) {
    for (const workload of [null, ...study.plan.workloads]) for (const language of [null, 'en', 'es', 'fr']) {
      for (const repeat of [null, 1, 2]) for (const price of ['observed', 'full']) {
        n++;
        const view = published({ agent, before, after, workload, language, repeat, price });
        const pick = arm => rows.filter(r => r.agent === agent && r.arm === arm &&
          (!language || language === r.item.language) && (!workload || workload === r.item.workload) &&
          (!repeat || repeat === r.repeat)).sort((a, b) => a.repeat - b.repeat);
        const a = pick(before), b = pick(after);
        const interrupted = rows.some(r => r.agent === agent && (r.arm === before || r.arm === after) &&
          (!repeat || r.repeat === repeat) && r.t.status === 'unmetered');
        assert.equal(view.interrupted, interrupted);
        assert.deepEqual(a.map(r => r.t.id), b.map(r => r.t.id));
        assert.equal(view.lost, a.filter((r, i) => r.t.pass && !b[i].t.pass).length);
        assert.equal(view.gained, b.filter((r, i) => r.t.pass && !a[i].t.pass).length);
        assert.equal(view.lostWorking, a.filter((r, i) => r.t.executable &&
          b[i].t.status !== 'unmetered' && !b[i].t.executable).length);
        for (const [set, actual] of [[a, view.before], [b, view.after]]) {
          const passes = set.filter(r => r.t.pass).length;
          const unknown = set.filter(r => r.t.status === 'unmetered').length;
          assert.equal(actual.attempts, set.length);
          assert.equal(actual.first, passes);
          assert.equal(actual.success, passes);
          assert.equal(actual.unknown, unknown);
          assert.equal(actual.unknownRepairs, set.filter(r => r.item.file && r.t.status === 'unmetered').length);
          assert.equal(actual.unknownSources, set.filter(r => r.needsSource && r.t.status === 'unmetered').length);
          assert.equal(actual.documentPasses, set.filter(r => r.needsSource && r.t.pass && r.sourceReceived).length);
          for (const key of ['tokens', 'calls', 'verified', 'needsSource', 'readFirst', 'sourceReceived']) {
            assert.equal(actual[key], set.reduce((sum, r) => sum + Number(r[key]), 0));
          }
          const spend = set.reduce((sum, r) => sum + r[price], 0);
          near(actual.knownCost, spend);
          near(actual.costPerSuccess, passes && !unknown ? spend / passes : null);
        }
        const x = view.before.costPerSuccess, y = view.after.costPerSuccess;
        near(view.savings, x && y !== null ? 1 - y / x : null);
        if (x === null || y === null || view.interrupted) assert.equal(view.inconclusive, true);
      }
    }
  }
  assert.equal(n, 720);
});

test('any interrupted setup prevents a full-trial endorsement of a comparison that relies on it', () => {
  const { guide, release } = runInNewContext(script + '\ntoolGuideStudy');
  const gaps = rows.filter(r => r.t.status === 'unmetered');
  if (gaps.some(r => r.arm !== 'optimized')) assert.equal(guide, false);
  if (gaps.length) assert.equal(release, false);
});

test('README shows both clients and retains lower bounds on interrupted totals', async () => {
  const text = await readFile(new URL('../README.md', import.meta.url), 'utf8');
  const section = text.split('### Does naming project tools help?')[1].split('### ')[0];
  for (const [agent, name] of Object.entries(clients)) {
    const { before, after, savings, inconclusive } = published({ agent });
    const pair = fn => [before, after].map(fn).join(' → ');
    const total = (r, n) => (r.unknown ? '≥' : '') + n;
    const change = inconclusive ? 'Inconclusive' :
      (Math.abs(savings) * 100).toFixed(1) + (savings > 0 ? '% lower' : '% higher');
    const line = [name, pair(r => r.first + '/' + r.attempts), pair(r => total(r, r.tokens.toLocaleString('en-US'))),
      pair(r => total(r, '$' + r.knownCost.toFixed(7))),
      pair(r => r.costPerSuccess === null ? 'Undefined' : '$' + r.costPerSuccess.toFixed(6)), '**' + change + '**'];
    assert.ok(section.includes(line.join(' | ')));
    assert.ok(section.includes('tool-guide.html#' + agent + '-combined'));
    assert.ok(section.includes(name + ' passed ' + after.documentPasses + ' of ' + after.needsSource));
  }
});
