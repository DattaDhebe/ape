import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { sha256 } from '../../run.mjs';
import { gradeCode } from '../code-grade.mjs';
import { categories } from '../checked/diagnose.mjs';
import { assess, compare } from '../combined-checks/report.mjs';
import { protocol, readBlock, source } from './run.mjs';

const frozenPlan = '8dc14b04f308250f97141d4cb7b8122b562a185e5d531060061e2726447f34fa';
const fields = (o, names) => assert.deepEqual(Object.keys(o).sort(), names.split(' ').sort());
const int = n => Number.isSafeInteger(n) && n >= 0;
const keys = ['input', 'cacheRead', 'cacheWrite', 'output'];
const saved = a => a.tool === 'write_file' && a.ok;
const count = (list, key) => list.filter(t => t[key]).length;

// The old receipt method grouped matching tool responses across turns.
// Keep its score separate, with identical code grades and identical spend.
export function grouped(t) {
  const tools = t.tools.map(a => a.passes ?
    { ...a, received:a.groupedAt !== null, receivedAt:a.groupedAt } : a);
  return assess({ ...t, tools });
}

function trace(t) {
  let previous = 0, changed = false, reports = 7, shown = false;
  const score = assess(t);
  const enabled = score.before && t.arm === 'observed';
  for (const [index,a] of t.tools.entries()) {
    const { tool,ok,bytes,at,via,received,receivedAt,groupedAt } = a;
    assert.ok(['read_file','list_files','search','write_file','check','invalid'].includes(tool));
    assert.ok(typeof ok === 'boolean' && int(bytes) && (bytes > 0 || via || (tool === 'read_file' && ok)) &&
      int(at) && at > 0 && at >= previous && at <= t.calls.length);
    previous = at;
    const allowed = { tool,ok,bytes,at };
    if (saved(a)) {
      changed = true;
      reports = undefined;
      const next = t.tools[index+1];
      assert.equal(next?.via === 'save',enabled);
      const pass = enabled && next.ok;
      assert.equal(bytes, Buffer.byteLength(pass ? 'Saved.\nProject tests on this save passed (9/9).' : 'Saved.'));
    }
    if (tool === 'check' && (via || ok || 'passes' in a)) {
      const n = a.passes ?? a.hiddenPasses;
      assert.ok(a.extra === true && int(n) && n >= 4 && n <= 9 &&
        ok === (n === 9) && (reports === undefined || reports === n));
      reports = n;
      allowed.extra = true;
      if (via) {
        const parent = t.tools[index-1];
        assert.ok(enabled && via === 'save' && bytes === 0 && parent && saved(parent) && parent.at === at);
        if (ok && received) shown = true;
        allowed.via = via;
      }
      if (via === 'save' && !ok) allowed.hiddenPasses = n;
      else {
        assert.ok(typeof received === 'boolean' && (received ?
          receivedAt === at+1 && receivedAt <= t.calls.length : receivedAt === null));
        assert.ok(groupedAt === null || (int(groupedAt) && groupedAt > at && groupedAt <= t.calls.length));
        Object.assign(allowed,{ passes:n,received,receivedAt,groupedAt });
      }
    }
    assert.deepEqual(a,allowed);
  }
  if (t.working) assert.ok(changed && (reports === 9 || reports === undefined));
  return { ...score, enabled, shown, grouped:grouped(t).first };
}

export function verify(study, data) {
  assert.equal(study.planSha256, frozenPlan);
  fields(data, 'hash rows');
  assert.equal(data.hash, frozenPlan);
  assert.ok(Array.isArray(data.rows) && data.rows.length === 96);
  const { plan, items, blocks } = study;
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
      attempts.push({ ...t, ...trace(t), missing, language: item.language });
    }
  }
  return attempts;
}

export async function record(study) {
  const rows = [];
  for (const block of study.blocks) {
    const { agent, arm, repeat } = block;
    const { trials } = await readBlock(study, block);
    for (const { id, calls, tools = [], answer, status, problem = null } of trials) {
      const item = study.items.find(t => t.id === id);
      const edited = tools.some(saved) && typeof answer === 'string' && answer !== item.files[item.file];
      const working = edited && await gradeCode(answer, [...item.publicTests, ...item.extraTests, ...item.tests]);
      rows.push({ id, agent, arm, repeat, status, problem, calls, tools, working });
    }
  }
  const data = { hash: study.planSha256, rows };
  verify(study, data);
  return data;
}

export function report(plan, attempts) {
  const rows = [];
  const full = { ...plan.rates, cacheRead: plan.rates.input, cacheWrite: plan.rates.input };
  const left = 'baseline', right = 'observed';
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
          arms[arm] = { enabled:count(selected,'enabled'), grouped:count(selected,'grouped'),
            revisions:selected.filter(t => t.grouped !== t.first).length,
            absent:selected.flatMap(t => t.tools.filter(a => a.passes && !a.received && a.groupedAt)).length };
        }
        const row = { agent, left, right, filter, repeat, interrupted, primary, standard, arms };
        row.qualified = primary.meets && standard.meets;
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

async function main(action) {
  if (action !== 'verify') {
    assert.ok(['record','replay'].includes(action));
    const study = await protocol();
    const data = await record(study);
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
  main(process.argv[2]).catch(e => {
    console.error('Check trial records.', e.code ?? e.name,
      e.stack?.split('\n').filter(t => t.includes('observed-failure/')).slice(0,3));
    process.exitCode = 1;
  });
}
