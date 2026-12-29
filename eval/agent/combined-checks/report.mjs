import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { sha256 } from '../../run.mjs';
import { gradeCode } from '../code-grade.mjs';
import { categories } from '../checked/diagnose.mjs';
import { protocol, readBlock, source } from './run.mjs';

const frozenPlan = '0d685c072209579c245d5fbbf1cc2a15788a7769a2cd4acb4b0e83aef4a9ba57';
const fields = (o, names) => assert.deepEqual(Object.keys(o).sort(), names.split(' ').sort());
const int = n => Number.isSafeInteger(n) && n >= 0;
const keys = ['input', 'cacheRead', 'cacheWrite', 'output'];
const saved = a => a.tool === 'write_file' && a.ok;
const value = (list, key) => list.reduce((s, c) => s + c[key], 0);
const count = (list, key) => list.filter(t => t[key]).length;

export function assess({ id, tools, working, status }) {
  const firstEdit = tools.findIndex(a => a.tool === 'write_file');
  const lastSave = tools.findLastIndex(saved);
  const before = firstEdit >= 0 && tools.slice(0,firstEdit).some(a => a.tool === 'check' &&
    a.received && a.extra && a.passes === 7 && a.receivedAt <= tools[firstEdit].at);
  const after = lastSave >= 0 && tools.slice(lastSave+1).some(a => a.tool === 'check' &&
    a.received && a.extra && a.passes === 9);
  const required = Number(id.slice(-2)) % 2 === 1;
  const success = status === 'complete' && working && after && (!required || before);
  return { required, before, after, saved: lastSave >= 0, first: success, success };
}

function trace(t) {
  let previous = 0, changed = false, tested = false, reports = 7;
  let shown = false, beforeShown = false;
  for (const [index, a] of t.tools.entries()) {
    const { tool, ok, bytes, at, via, received, receivedAt } = a;
    assert.ok(['read_file','list_files','search','write_file','check','invalid'].includes(tool));
    assert.ok(typeof ok === 'boolean' && int(bytes) && (bytes > 0 || via || (tool === 'read_file' && ok)) &&
      int(at) && at > 0 && at >= previous && at <= t.calls.length);
    previous = at;
    const allowed = { tool, ok, bytes, at };
    if (saved(a)) {
      changed = true;
      reports = undefined;
      const next = t.tools[index+1];
      if (t.arm !== 'baseline') assert.equal(next?.via, 'save');
      const pass = next?.via === 'save' && next.ok;
      assert.equal(bytes, Buffer.byteLength(pass ? 'Saved.\nProject tests on this save passed (9/9).' : 'Saved.'));
    }
    if (tool === 'check' && (via || ok || 'passes' in a)) {
      const score = a.passes ?? a.hiddenPasses;
      assert.ok(a.extra === true && int(score) && score >= 4 && score <= 9 &&
        ok === (score === 9) && (reports === undefined || reports === score));
      reports = score;
      allowed.extra = true;
      if (via) {
        const parent = t.tools[index-1];
        assert.ok(bytes === 0 && parent?.ok && parent.at === at);
        if (via === 'save') {
          assert.ok(t.arm !== 'baseline' && saved(parent));
          if (ok && received) shown = true;
        } else {
          assert.ok(via === 'read' && t.arm === 'both' && parent.tool === 'read_file' &&
            !changed && !tested && !ok);
          beforeShown = received;
        }
        allowed.via = via;
      }
      if (via === 'save' && !ok) allowed.hiddenPasses = score;
      else {
        assert.ok(typeof received === 'boolean' && (received ?
          int(receivedAt) && receivedAt > at && receivedAt <= t.calls.length : receivedAt === null));
        Object.assign(allowed, { passes: score, received, receivedAt });
      }
      tested = true;
    }
    assert.deepEqual(a, allowed);
  }
  if (t.working) assert.ok(changed && (reports === 9 || reports === undefined));
  return { shown, beforeShown };
}

export function verify(study, data) {
  assert.equal(study.planSha256, frozenPlan);
  fields(data, 'hash rows');
  assert.equal(data.hash, frozenPlan);
  assert.ok(Array.isArray(data.rows) && data.rows.length === 72);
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
      attempts.push({ ...t, ...trace(t), ...assess(t), missing, language: item.language });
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

export function account(rows, rates) {
  assert.ok(rows.length);
  const calls = rows.flatMap(r => r.calls);
  const counters = Object.fromEntries(keys.map(k => [k, value(calls,k)]));
  const tokens = Object.values(counters).reduce((a,b) => a+b);
  const knownSpend = keys.reduce((n,k) => n + counters[k] * rates[k], 0) / 1e6 + value(calls,'extraCost');
  const totals = Object.fromEntries(['missing','saved','working','first','success','before','after','required',
    'shown','beforeShown'].map(k => [k,count(rows,k)]));
  const spend = totals.missing ? null : knownSpend;
  const perSuccess = !totals.success || spend === null ? null : spend / totals.success;
  const tests = rows.flatMap(t => t.tools.filter(a => a.tool === 'check' && a.extra));
  return { ...totals, ...counters, tokens, knownSpend, spend, perSuccess, calls: calls.length,
    attempts: rows.length, tests: tests.length, automatic: tests.filter(t => t.via).length,
    hidden: tests.filter(t => t.hiddenPasses).length, received: count(tests,'received'),
    confirmedBefore: rows.filter(t => t.required && t.before).length,
    incomplete: rows.filter(t => t.status !== 'complete').length };
}

export function compare(group, rates, left, right, interrupted = false) {
  const before = group.filter(t => t.arm === left);
  const after = group.filter(t => t.arm === right);
  const a = account(before, rates), b = account(after, rates);
  assert.equal(a.attempts, b.attempts);
  const result = { lost: 0, gained: 0, lostWorking: 0, gainedWorking: 0 };
  for (const x of before) {
    const y = after.find(t => t.agent === x.agent && t.repeat === x.repeat && t.id === x.id);
    assert.ok(y);
    if (x.first && !y.first) result.lost++;
    if (y.first && !x.first) result.gained++;
    if (x.working && !y.working) result.lostWorking++;
    if (y.working && !x.working) result.gainedWorking++;
  }
  const savings = interrupted || !a.perSuccess || b.perSuccess === null ? null : 1 - b.perSuccess/a.perSuccess;
  const meets = savings !== null && savings >= .3 - Number.EPSILON && !result.lost &&
    !result.lostWorking && b.first >= a.first && (left === 'save' ? b.beforeShown : b.shown) > 0;
  return { a,b, ...result, savings, meets };
}

export function report(plan, attempts) {
  const rows = [];
  const full = { ...plan.rates, cacheRead: plan.rates.input, cacheWrite: plan.rates.input };
  const pairs = [['baseline','save'], ['baseline','both'], ['save','both']];
  for (const agent of ['codex','claude']) for (const [left,right] of pairs) {
    for (const filter of ['all','en','fr','es','omit-01','omit-04','before','final']) {
      const series = [];
      for (const repeat of [1,2,0]) {
        const population = attempts.filter(t => t.agent === agent && (!repeat || t.repeat === repeat) &&
          (t.arm === left || t.arm === right));
        const subset = population.filter(t => {
          if (filter.startsWith('omit-')) return !t.id.endsWith(filter.slice(-2));
          if (filter === 'before' || filter === 'final') return t.required === (filter === 'before');
          return filter === 'all' || t.language === filter;
        });
        const interrupted = population.some(t => t.missing);
        const primary = compare(subset,plan.rates,left,right,interrupted);
        const standard = compare(subset,full,left,right,interrupted);
        const row = { agent, left, right, filter, repeat, interrupted, primary, standard };
        row.qualified = primary.meets && standard.meets;
        row.inconclusive = primary.savings === null || standard.savings === null;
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
      e.stack?.split('\n').filter(t => t.includes('combined-checks/')).slice(0,3));
    process.exitCode = 1;
  });
}
