import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { readText } from '../eval/run.mjs';
import { protocol, source } from '../eval/agent/after-edit/run.mjs';
import { summarize } from '../eval/agent/after-edit/summary.mjs';
import { build } from '../scripts/export-after-edit.mjs';

const study = await protocol();
const evidence = JSON.parse(await source('evidence.json'));
const { attempts, script, report } = await build();
const compare = vm.runInNewContext(script + '\noptions => comparison(afterEditStudy, options)');
const clients = { codex: 'Codex', claude: 'Claude Code' };
const labels = { baseline: 'Original', counts: 'Reminder', optimized: 'Reminder + reporter' };
const rows = evidence.blocks.flatMap(({ agent, arm, repeat, trials }) => trials.map(t => {
  const { language, workload } = study.items.find(item => item.id === t.id);
  return { agent, arm, repeat, language, workload, t, notes: t.tools.filter(a => a.noteAt != null).length };
}));
const read = name => readText(new URL('../' + name, import.meta.url));

test('study outputs reproduce without prompts, replies, diffs, file paths or local forms', async () => {
  assert.equal(await read('docs/reporter/after-edit-data.js'), script);
  assert.equal(await read('docs/reporter/after-edit.csv'), attempts);
  assert.equal(await source('results.md'), report);
  for (const publicFile of [JSON.stringify(evidence), script, attempts, report]) {
    assert.doesNotMatch(publicFile, /\.agent-local|"(?:answer|request|reference|expected|files|path|input_text|content|arguments|rubric)"\s*:/);
    for (const item of study.items) assert.ok(!publicFile.includes(item.request));
  }
  const data = summarize(study, evidence);
  assert.ok(data.reminder === false && data.combined === false && data.release === false);
  const forged = structuredClone(evidence);
  const first = forged.blocks[0].trials.find(t => t.tools.some(a => a.noteAt === null));
  first.tools.find(a => a.noteAt === null).noteAt = 2;
  assert.throws(() => summarize(study, forged));
});

test('the export reconciles every charge, failure and reminder with a single anonymous attempt', () => {
  const [header, ...lines] = attempts.trim().split('\n');
  const fields = header.split(',');
  const remaining = new Set(rows);
  assert.equal(rows.length, 180);
  assert.equal(rows.filter(r => r.t.status === 'limit').length, 4);
  assert.equal(rows.reduce((n, r) => n + r.t.calls.length, 0), 516);
  let saves = 0, delivered = 0;
  for (const line of lines) {
    const values = line.split(',');
    assert.equal(values.length, fields.length);
    const row = Object.fromEntries(fields.map((f, i) => [f, values[i]]));
    const entry = rows.find(r => clients[r.agent] === row.agent && labels[r.arm] === row.setup &&
      r.repeat === Number(row.round) && r.t.id === row.task);
    assert.ok(remaining.delete(entry));
    const { t, arm, notes, language, workload } = entry;
    assert.equal(row.language, language);
    assert.equal(row.workload, workload);
    assert.equal(Number(row.first_pass), Number(t.pass));
    assert.equal(row.first_pass, row.eventual_pass);
    assert.equal(Number(row.hit_limit), Number(t.status === 'limit'));
    assert.equal(row.usage_gap, '0');
    assert.equal(Number(row.reminders_received), notes);
    if (arm === 'baseline' || workload !== 'code') assert.equal(notes, 0);
    else {
      for (const a of t.tools.filter(a => a.tool === 'write_file' && a.ok)) {
        saves++;
        if (a.noteAt === null) {
          assert.equal(t.status, 'limit');
          assert.equal(a.at, study.plan.limit);
        } else assert.equal(a.noteAt, a.at + 1);
      }
      delivered += notes;
    }
    const sum = k => t.calls.reduce((n, c) => n + c[k], 0);
    const base = sum('input') + 4 * sum('output');
    assert.equal(sum('extraCost'), 0);
    assert.equal(row.known_usd, ((base + sum('cacheRead') / 10 + 1.25 * sum('cacheWrite')) / 1e6).toFixed(8));
    assert.equal(row.known_full_price_usd, ((base + sum('cacheRead') + sum('cacheWrite')) / 1e6).toFixed(8));
  }
  assert.deepEqual([remaining.size, saves, delivered], [0, 55, 54]);
});

test('all 720 interactive filters reconcile to the original calls and receipts', () => {
  let views = 0;
  for (const agent of Object.keys(clients))
    for (const [before, after] of [['baseline', 'counts'], ['baseline', 'optimized'], ['counts', 'optimized']])
      for (const workload of [undefined, ...study.plan.workloads])
        for (const language of [undefined, 'en', 'fr', 'es'])
          for (const repeat of [undefined, 1, 2])
            for (const price of ['observed', 'full']) {
              const view = compare({ agent, before, after, workload, language, repeat, price });
              for (const [arm, side] of [[before, view.before], [after, view.after]]) {
                const group = rows.filter(r => r.agent === agent && r.arm === arm && (!repeat || r.repeat === repeat) &&
                  (!language || r.language === language) && (!workload || r.workload === workload));
                const calls = group.flatMap(r => r.t.calls);
                const spend = calls.reduce((n, c) => n + c.input + 4 * c.output + (price === 'full' ?
                  c.cacheRead + c.cacheWrite : c.cacheRead / 10 + 1.25 * c.cacheWrite), 0) / 1e6;
                const passes = group.filter(r => r.t.pass).length;
                assert.equal(side.first, passes);
                assert.equal(side.success, passes);
                assert.equal(side.attempts, group.length);
                assert.equal(side.reminders, group.reduce((n, r) => n + r.notes, 0));
                assert.equal(side.reminded, group.filter(r => r.notes > 0).length);
                assert.equal(side.tokens, calls.reduce((n, c) => n + c.input + c.output + c.cacheRead + c.cacheWrite, 0));
                assert.ok(Math.abs(side.knownCost - spend) < 1e-12);
                if (passes) assert.ok(Math.abs(side.costPerSuccess - spend / passes) < 1e-12);
                else assert.equal(side.costPerSuccess, null);
              }
              assert.equal(view.after.first - view.before.first, view.gained - view.lost);
              views++;
            }
  assert.equal(views, 720);
});

test('README includes both client results with the correct direction and scale', async () => {
  const readme = await read('README.md');
  const delta = rate => (Math.abs(rate) * 100).toFixed(1) + '% ' + (rate > 0 ? 'lower' : 'higher');
  for (const [agent, name] of Object.entries(clients)) {
    const { before, after, savings } = compare({ agent });
    const pair = fn => [before, after].map(fn).join(' → ');
    const line = [name, pair(r => r.first + '/' + r.attempts), pair(r => r.tokens.toLocaleString('en-US')),
      delta(1 - after.knownCost / before.knownCost), pair(r => '$' + r.costPerSuccess.toFixed(6)), '**' + delta(savings) + '**'];
    assert.ok(readme.includes(line.join(' | ')));
  }
});
