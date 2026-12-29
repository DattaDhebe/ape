import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { published } from '../eval/agent/patch-search/report.mjs';
import { source } from '../eval/agent/patch-search/screen.mjs';
import { build } from '../scripts/export-patch-search.mjs';

const bundle = await published();
const { rows, attempts } = bundle;
const read = ext => readFile(new URL('../docs/reporter/patch-search' + ext,import.meta.url),'utf8');
const raw = await read('.csv');
const [head, ...lines] = raw.trimEnd().split('\n');
const keys = head.split(',');
const csv = lines.map(line => {
  const values = line.split(',');
  assert.equal(values.length,keys.length);
  return Object.fromEntries(keys.map((k,i) => [k, values[i]]));
});

test('all three exports reproduce exactly from the fixed public measurements', async () => {
  const expected = await build(bundle);
  assert.equal(raw,expected.csv);
  assert.equal(await read('-data.js'),expected.script);
  assert.equal(await source('results.md'),expected.markdown.trimEnd() + '\n');
  assert.equal(csv.length,144);
  assert.equal(rows.length,72);
  assert.doesNotMatch(expected.script + raw,/NaN|Infinity|undefined|\.jsonl|\.agent-local|function solve|[A-Z]:\\\\/);
  assert.doesNotMatch(await source('evidence.json'),/"(?:request|answer|prompt|path|digest|text|content|result)"\s*:/);
  assert.ok((await read('.html')).includes('href="patch-search.csv"'));
  assert.ok((await read('.js')).includes('patchStudy.qualified'));
});

test('all known calls count once including failed work at both input rates', () => {
  for (const [i,r] of csv.entries()) {
    const task = attempts[i];
    assert.deepEqual([r.id, r.client, r.setup, Number(r.round)], [task.id, task.agent, task.arm, task.repeat]);
    assert.equal(+r.known_calls,task.calls.length);
    const sum = name => task.calls.reduce((n,c) => n+c[name],0);
    assert.deepEqual([+r.fresh,+r.cache_read,+r.cache_write,+r.output],
      ['input','cacheRead','cacheWrite','output'].map(sum));
    const input = +r.fresh + +r.cache_read + +r.cache_write;
    assert.equal(+r.tokens,input + +r.output);
    const spend = (+r.fresh + .1*r.cache_read + 1.25*r.cache_write + 4*r.output)/1e6;
    assert.equal(r.known_usd,spend.toFixed(8));
    assert.equal(r.first_pass,r.final_pass);
    if (task.missing) {
      assert.ok(r.problem && !r.usd && !r.full_usd && !r.search && !r.hint_received);
      assert.equal(r.first_pass,'0');
    } else {
      assert.equal(r.problem,'');
      assert.equal(r.usd,r.known_usd);
      assert.equal(r.full_usd,((input + 4*r.output)/1e6).toFixed(8));
    }
  }
});

test('every dashboard filter has a matched denominator, counts losses and handles missing charges', () => {
  for (const row of rows) {
    const group = csv.filter(t => t.client === row.agent && (!row.repeat || row.repeat === +t.round));
    const selected = group.filter(t => (row.language === 'all' || t.language === row.language) &&
      (row.filter === 'all' || +t.eligible === Number(row.filter === 'eligible')));
    const original = selected.filter(t => t.setup === 'baseline');
    const pairs = original.map(t => [t, selected.find(u => u.setup === 'optimized' && u.round === t.round && u.id === t.id)]);
    assert.equal(pairs.length*2,selected.length);
    assert.equal(row.interrupted,group.some(t => t.missing === '1'));
    for (const [price,column] of [['primary','usd'],['standard','full_usd']]) {
      const c = row[price];
      assert.equal(c.lost,pairs.filter(([a,b]) => +a.first_pass && !+b.first_pass).length);
      assert.equal(c.lostWorking,pairs.filter(([a,b]) => +a.working && !+b.working).length);
      assert.equal(c.gained,pairs.filter(([a,b]) => !+a.first_pass && +b.first_pass).length);
      assert.equal(c.gainedWorking,pairs.filter(([a,b]) => !+a.working && +b.working).length);
      for (const [i,side] of [c.a,c.b].entries()) {
        const sum = key => pairs.reduce((n,p) => n + +p[i][key],0);
        assert.equal(side.attempts,pairs.length);
        assert.equal(side.tokens,sum('tokens'));
        assert.equal(side.first,sum('first_pass'));
        assert.equal(side.shown,sum('hint_received'));
        if (sum('missing') || !side.first) assert.equal(side.perSuccess,null);
        else assert.ok(Math.abs(sum(column)/side.first-side.perSuccess)<1e-10);
      }
      if (row.interrupted || !c.a.first || !c.b.first) assert.equal(c.savings,null);
      else assert.ok(Math.abs(c.savings-(1-c.b.perSuccess/c.a.perSuccess))<1e-10);
      if (c.lost || c.lostWorking || row.interrupted || !c.b.shown) assert.equal(c.meets,false);
    }
  }
});
