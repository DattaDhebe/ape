import assert from 'node:assert/strict';
import test from 'node:test';
import { files, headlineTable } from '../eval/agent/reply-contract/report.mjs';
import { protocol, source } from '../eval/agent/reply-contract/panel.mjs';
import { validate } from '../eval/agent/reply-contract/review.mjs';
import { analyze } from '../docs/scope/contract-summary.mjs';
import rows from '../docs/scope/contract-data.mjs';

test('published report, chart and download reproduce all 512 public rows', async () => {
  const study = await protocol();
  const evidence = validate(study, JSON.parse(await source('evidence.json')));
  assert.deepEqual(rows, evidence.rows);
  const outputs = await files();
  for (const [file, text] of Object.entries(outputs)) assert.ok(await source(file) === text, file);
  const csv = outputs['../../../docs/scope/contract.csv'].trim().split('\n');
  assert.equal(csv.length, 513);
  assert.equal(csv[0], 'agent,arm,round,id,workload,language,matched,status,kind,working,passed,input,cacheRead,cacheWrite,output,extraCost,review');
  for (const [i, line] of csv.slice(1).entries()) {
    const r = rows[i];
    const values = { ...r, ...r.calls[0], review: evidence.reviews[i] };
    assert.equal(line, csv[0].split(',').map(k => values[k] ?? '').join(','));
  }
  assert.ok((await source('README.md')).includes(headlineTable(analyze(rows))));
});

test('recompute both cost schedules directly from the published calls', async () => {
  const { pricing } = JSON.parse(await source('plan.json'));
  const { totals, differences } = analyze(rows);
  assert.equal(totals.length, 200);
  for (const t of totals) {
    const panel = rows.filter(r => t.agent === r.agent && t.arm === r.arm &&
      (t.workload === 'all' || r.workload === t.workload) && (!t.round || r.round === t.round));
    const calls = panel.flatMap(r => r.calls);
    const passed = panel.filter(r => r.passed).length;
    assert.equal(passed, t.passed);
    assert.equal(panel.length, t.attempts);
    assert.equal(panel.length - calls.length, t.missing);
    for (const [read, spend, unit] of [[pricing.cacheRead, 'spend', 'unit'], [pricing.alternateRead, 'fullSpend', 'fullUnit']]) {
      const amount = calls.reduce((total, c) => total + c.extraCost +
        (c.input * pricing.input + c.cacheRead * read + c.cacheWrite * pricing.cacheWrite + c.output * pricing.output) / 1e6, 0);
      if (t.missing) assert.equal(t[spend], null);
      else assert.ok(Math.abs(amount - t[spend]) < 1e-12);
      if (!passed || t.missing) assert.equal(t[unit], null);
      else assert.ok(Math.abs(amount / passed - t[unit]) < 1e-12);
    }
    if (!t.missing) assert.equal(t.tokens, calls.reduce((sum, c) => sum + c.input + c.output + c.cacheRead + c.cacheWrite, 0));
  }
  for (const d of differences) {
    const find = arm => totals.find(r => r.agent === d.agent && r.arm === arm &&
      r.workload === d.workload && r.round === d.round);
    assert.equal(find(d.optimized).passed - find(d.baseline).passed, d.gained - d.lost);
  }
});

test('the demo uses the actual reporting instruction and the frozen conditional replacement', async () => {
  const study = await protocol();
  const html = (await source('../../../docs/scope/contract.html')).replaceAll(/<[^>]+>/g, '');
  const start = study.rules.current.lastIndexOf('. ') + 2;
  for (const text of Object.values(study.rules)) assert.ok(html.includes(text.slice(start)));
});
