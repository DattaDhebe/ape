import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { sha256 } from '../../run.mjs';
import { gradeTrial } from '../observed-failure/report.mjs';
import { categories } from '../checked/diagnose.mjs';
import { assess, compare } from '../combined-checks/report.mjs';
import { protocol, ledger, source } from './run.mjs';
import { readFollowup } from './followup.mjs';

const frozenPlan = '64421df426b020adce91803de5a785dd39cb32fa4dee96c1b2c5d566f118c45f';
const fields = (o, names) => assert.deepEqual(Object.keys(o).sort(), names.split(' ').sort());
const int = n => Number.isSafeInteger(n) && n >= 0;
const keys = ['input', 'cacheRead', 'cacheWrite', 'output'];
const saved = a => a.tool === 'write_file' && a.ok;
const count = (list, key) => list.filter(t => t[key]).length;

// The public observer validates event order, saved writes and the separate
// manual test receipts. A pair is never a substitute for a check.
function trace(t,item,pair) {
  let previous = 0, changed = false, known = 7, pairAt = null, pairedCalls = 0;
  for (const [i,a] of t.tools.entries()) {
    const {tool,ok,bytes,at} = a;
    assert.ok(['read_file','list_files','search','write_file','check','invalid'].includes(tool));
    assert.ok(typeof ok === 'boolean' && int(bytes) && (bytes > 0 || (tool === 'read_file' && ok)) &&
      int(at) && at > 0 && at >= previous && at <= t.calls.length);
    previous = at;
    const base = {tool,ok,bytes,at};
    if (saved(a)) {
      changed = true;
      known = undefined;
      assert.equal(bytes,6);
    }
    if (tool === 'check' && (ok || 'passes' in a)) {
      const {passes,extra,received,receivedAt} = a;
      assert.ok(extra === true && int(passes) && passes >= 4 && passes <= 9 &&
        ok === (passes === 9) && (known === undefined || known === passes));
      known = passes;
      assert.ok(typeof received === 'boolean' && (received ?
        receivedAt === at+1 && receivedAt <= t.calls.length : receivedAt === null));
      Object.assign(base,{passes,extra,received,receivedAt});
    }
    if ('pairAt' in a) {
      assert.ok(pair && t.arm === 'pair' && !pairAt && tool === 'read_file' && ok);
      assert.ok(t.tools.slice(0,i).every(t => ['list_files','search'].includes(t.tool)));
      assert.equal(t.tools.filter(t => t.at === at).length,1);
      assert.ok(a.pairAt === at+1 && int(a.until) && a.until >= a.pairAt && a.until <= t.calls.length);
      assert.equal(a.added,pair.bytes);
      assert.equal(bytes,Buffer.byteLength(item.files[item.file]));
      pairAt = a.pairAt;
      pairedCalls = a.until - pairAt + 1;
      Object.assign(base,{pairAt,until:a.until,added:a.added});
    }
    assert.deepEqual(a,base);
  }
  if (t.working) assert.ok(changed && (known === 9 || known === undefined));
  const firstWrite = t.tools.find(a => a.tool === 'write_file');
  return { ...assess(t),authorized:!!pair,pairAt,pairedCalls,shown:!!pairAt,
    beforeWrite:!!pairAt && !!firstWrite && pairAt <= firstWrite.at };
}

export function verify(study,data) {
  assert.equal(study.planSha256,frozenPlan);
  fields(data,'hash rows');
  assert.equal(data.hash,frozenPlan);
  assert.ok(Array.isArray(data.rows) && data.rows.length === 96);
  const {plan,items,blocks,registered} = study;
  let cursor = 0;
  const attempts = [];
  for (const { schedule, agent, arm, repeat } of blocks) {
    let cold = true;
    for (const { id } of schedule) {
      const t = data.rows[cursor++];
      fields(t, 'id agent arm repeat status problem calls tools working');
      assert.deepEqual([t.id,t.agent,t.arm,t.repeat], [id,agent,arm,repeat]);
      const missing = t.status === 'unmetered';
      assert.ok(Array.isArray(t.calls) && Array.isArray(t.tools));
      assert.ok(typeof t.working === 'boolean');
      if (missing) {
        assert.ok(categories.includes(t.problem) && !t.tools.length && !t.working &&
          t.calls.length < plan.limit);
      } else {
        assert.ok(t.problem === null && ['complete','limit','exit'].includes(t.status) &&
          t.calls.length >= 1 && t.calls.length <= plan.limit);
      }
      for (const c of t.calls) {
        fields(c, 'input cacheRead cacheWrite output extraCost');
        assert.ok(keys.every(k => int(c[k])) && c.input + c.cacheRead > 0 && c.extraCost === 0 &&
          !c.cacheWrite && c.output > 0 && c.output <= plan.output &&
          c.input + c.cacheRead + c.output < plan.context);
        if (cold) assert.equal(c.cacheRead, 0);
        cold = false;
      }
      if (missing) cold = true;
      const item = items.find(i => i.id === id);
      attempts.push({ ...t, ...trace(t,item,registered.get(id)), missing, language: item.language });
    }
  }
  assert.equal(cursor,96);
  return attempts;
}

export async function record(study,read = ledger) {
  const rows = [];
  for (const block of study.blocks) {
    const { trials } = await read(study,block);
    for (const t of trials) rows.push(await gradeTrial(study,block,t));
  }
  const data = { hash: study.planSha256, rows };
  verify(study,data);
  return data;
}

export function report(plan, attempts) {
  const rows = [];
  const full = { ...plan.rates, cacheRead: plan.rates.input, cacheWrite: plan.rates.input };
  const left = 'baseline', right = 'pair';
  for (const agent of ['codex','claude']) {
    for (const filter of ['all','en','fr','es','before','final']) {
      const series = [];
      for (const repeat of [1,2,0]) {
        const population = attempts.filter(t => t.agent === agent && (!repeat || t.repeat === repeat) &&
          (t.arm === left || t.arm === right));
        const subset = population.filter(t => {
          if (filter === 'before' || filter === 'final') return t.required === (filter === 'before');
          return filter === 'all' || t.language === filter;
        });
        const interrupted = population.some(t => t.missing);
        const primary = compare(subset,plan.rates,left,right,interrupted);
        const standard = compare(subset,full,left,right,interrupted);
        const arms = {};
        for (const arm of [left,right]) {
          const selected = subset.filter(t => t.arm === arm);
          arms[arm] = { authorized:count(selected,'authorized'), beforeWrite:count(selected,'beforeWrite'),
            pairedCalls:selected.reduce((total,t) => total+t.pairedCalls,0) };
        }
        const row = { agent, left, right, filter, repeat, interrupted, primary, standard, arms };
        row.qualified = primary.meets && standard.meets && arms.pair.beforeWrite > 0;
        const prices = [primary.savings, standard.savings];
        row.inconclusive = prices.includes(null) ||
          (Math.min(...prices) < -1e-12 && Math.max(...prices) > 1e-12);
        if (!repeat) {
          const all = [...series,row];
          const reverses = fn => all.some(r => fn(r) > 1e-12) && all.some(r => fn(r) < -1e-12);
          row.inconclusive = all.some(r => r.inconclusive || r.qualified !== row.qualified) ||
            reverses(r => r.primary.savings) || reverses(r => r.standard.savings) ||
            reverses(r => r.primary.gained - r.primary.lost) ||
            reverses(r => r.primary.gainedWorking - r.primary.lostWorking);
          row.qualified = all.every(r => r.qualified) && !row.inconclusive;
        }
        series.push(row);
        rows.push(row);
      }
    }
  }
  return { rows };
}

export async function published() {
  const study = await protocol();
  const text = await source('evidence.json');
  assert.equal(sha256(text), (await source('evidence.sha256')).trim());
  const attempts = verify(study, JSON.parse(text));
  return { study, attempts, ...report(study.plan, attempts) };
}

async function main(action,mode) {
  assert.ok(mode === undefined || mode === 'followup');
  if (action !== 'verify') {
    assert.ok(['record','replay'].includes(action));
    const study = await protocol();
    const data = await record(study,mode === 'followup' ? readFollowup : ledger);
    if (action === 'record') {
      const rows = data.rows.map(t => JSON.stringify(t)).join(',\n    ');
      const text = '{\n  "hash": "' + data.hash + '",\n  "rows": [\n    ' + rows + '\n  ]\n}\n';
      await writeFile(new URL('evidence.json', import.meta.url), text, { flag: 'wx' });
      await writeFile(new URL('evidence.sha256', import.meta.url), sha256(text)+'\n', { flag: 'wx' });
      console.log('Recorded public grades and usage', sha256(text));
    } else assert.deepEqual(JSON.parse(await source('evidence.json')),data);
    return;
  }
  const { attempts, rows } = await published();
  console.log(attempts.length, 'attempts,', count(attempts,'missing'), 'unknown charges');
  for (const r of rows.filter(r => r.filter === 'all')) {
    const { a,b,savings,lost,gained,lostWorking,gainedWorking } = r.primary;
    console.log(r.agent, r.left, r.right, r.repeat, a.first, b.first, lost, gained, lostWorking, gainedWorking,
      savings, r.standard.savings, r.qualified, r.inconclusive);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2],process.argv[3]).catch(e => {
    console.error('Check trial records.', e.code ?? e.name,
      e.stack?.split('\n').filter(t => t.includes('public-pair/')).slice(0,3));
    process.exitCode = 1;
  });
}
