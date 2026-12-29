import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { arms, languages, protocol, source } from '../eval/agent/cache-repeat/run.mjs';
import { published, verify } from '../eval/agent/cache-repeat/report.mjs';
import { compare } from '../eval/agent/warm-path/report.mjs';
import { build } from '../scripts/export-cache-repeat.mjs';

const study = await protocol();
const { trials, display, rates, full } = await published();
const data = JSON.parse(await source('evidence.json'));
const read = async ext => (await readFile(new URL('../docs/languages/cache-repeat'+ext,import.meta.url),
  'utf8')).replaceAll('\r\n','\n');

test('each setup starts cold once per workload and language, then prices all other requests', () => {
  assert.equal(study.hash,'148148c838ae0fa33c70f65e712aa3d1babc4f8e708b5e79b2a99dca9e9a5dbd');
  assert.equal(trials.length,288);
  assert.equal(trials.filter(t => t.cold).length,72);
  assert.ok(trials.every(t => t.call && t.first === t.success && t.cold === (t.position === 1)));
  for (const agent of Object.keys(study.plan.agents)) for (const arm of arms) {
    const set = trials.filter(t => t.agent === agent && t.arm === arm);
    const ids = round => set.filter(t => t.repeat === round).map(t => t.id);
    assert.equal(new Set(ids(1)).size,24);
    assert.deepEqual(ids(1),ids(2).toReversed());
    for (let i=0;i<set.length;i+=4) {
      const group = set.slice(i,i+4);
      assert.deepEqual(group.map(r => r.position),[1,2,3,4]);
      assert.equal(group[0].call.cacheRead,0);
      assert.equal(new Set(group.map(t => t.workload)).size,4);
      assert.equal(new Set(group.map(t => t.language)).size,3);
    }
    for (const language of languages) for (const work of study.plan.workloads) {
      const rows = set.filter(t => t.language === language && t.workload === work);
      assert.equal(rows.length,4);
      assert.equal(rows.filter(t => t.cold).length,1);
    }
  }
});

test('recompute every pair of arms from the calls including failed deliveries at both prices', () => {
  assert.equal(display.rows.length,360);
  const seen = new Set();
  for (const r of display.rows) {
    const { agent, language, workload, repeat, from, to } = r;
    seen.add([agent,language,workload,repeat,from,to].join('/'));
    const group = trials.filter(t => t.agent === agent && (!repeat || t.repeat === repeat) &&
      (language === 'all' || t.language === language) && (workload === 'all' || t.workload === workload));
    const [before, after] = [from,to].map(arm => group.filter(t => t.arm === arm));
    const lost = before.filter(t => t.first && !after.find(s => s.id===t.id && s.repeat===t.repeat).first).length;
    assert.equal(r.lost,lost);
    for (const [rows,stats] of [[before,r.baseline],[after,r.optimized]]) {
      assert.equal(stats.attempts,rows.length);
      assert.equal(stats.success,rows.filter(t => t.first).length);
      assert.equal(stats.first,stats.success);
      const tokens = ['input','output','cacheRead','cacheWrite'];
      for (const key of tokens) assert.equal(stats[key],rows.reduce((a,t)=>a+t.call[key],0));
      assert.equal(stats.tokens,tokens.reduce((sum,k) => sum+stats[k],0));
    }
    assert.equal(r.gained,r.optimized.first-r.baseline.first+lost);
    for (const price of [rates,full]) {
      const cost = rows => {
        const n = rows.filter(t => t.first).length;
        const spend = rows.reduce((sum,{call:c}) => sum + c.input + 4*c.output +
          c.cacheRead*price.cacheRead + c.cacheWrite*price.cacheWrite + c.extraCost*1e6,0);
        return n ? spend/1e6/n : null;
      };
      const a = cost(before), b = cost(after);
      const verdict = compare(r,price);
      if (a === null || b === null) assert.equal(verdict.savings,null);
      else assert.ok(Math.abs(verdict.savings - (1 - b/a)) < 1e-10);
      assert.equal(verdict.meets, a!==null && b!==null && !lost && b/a <= 0.7 + 1e-12);
    }
  }
  assert.equal(seen.size,360);
  for (const [agent,qualified] of Object.entries(display.qualified)) {
    const checks = display.rows.filter(r => r.agent===agent && r.language==='all' && r.to==='optimized');
    assert.equal(qualified, checks.every(r => compare(r,rates).meets && compare(r,full).meets));
  }
});

test('changes to a cold call, grade, task order or evidence schema are rejected', () => {
  for (const change of [
    d => d.rows[4].call.cacheRead++,
    d => d.rows[0].first = !d.rows[0].first,
    d => d.rows[1].id = d.rows[0].id,
    d => d.rows[0].answer = 'unpublished',
    d => d.reviews[0].votes[0] = 'X',
  ]) {
    const copy = structuredClone(data);
    change(copy);
    assert.throws(() => verify(study, copy));
  }
});

test('published data, CSV, and tables reproduce offline without prompts or private answers', async () => {
  const { script, attempts, report } = await build();
  assert.equal(await read('-data.js'),script);
  assert.equal(await read('.csv'),attempts);
  assert.equal(await source('results.md'),report);
  const all = script + attempts + report + JSON.stringify(data);
  assert.doesNotMatch(all,/\.agent-local|"(?:answer|request|content|expected|reference|rubric|path|home)"\s*:|NaN|Infinity/);
  for (const item of study.items) assert.ok(!all.includes(item.request));
  const [header,...lines] = attempts.trimEnd().split('\n');
  assert.equal(lines.length,trials.length);
  const keys = header.split(',');
  for (const [i,line] of lines.entries()) {
    const fields = line.split(',');
    assert.equal(fields.length,keys.length);
    const r = Object.fromEntries(keys.map((k,j) => [k,fields[j]]));
    const t = trials[i], c = t.call;
    assert.deepEqual([r.id, r.client, +r.round, r.setup, +r.position, +r.cold, +r.first_pass, +r.final_pass],
      [t.id,t.agent,t.repeat,t.arm,t.position,+t.cold,+t.first,+t.success]);
    assert.equal(r.outcome,t.status==='complete' ? t.first?'pass':'fail' : t.status);
    assert.deepEqual([+r.input,+r.cache_read,+r.cache_write,+r.output,+r.extra_usd],
      [c.input,c.cacheRead,c.cacheWrite,c.output,c.extraCost]);
    const cost = p => ((c.input + c.cacheRead*p.cacheRead + c.cacheWrite*p.cacheWrite +
      4*c.output)/1e6 + c.extraCost).toFixed(8);
    assert.equal(r.usd,cost(rates));
    assert.equal(r.full_input_usd,cost(full));
  }
});
