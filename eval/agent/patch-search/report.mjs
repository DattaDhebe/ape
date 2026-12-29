import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { sha256 } from '../../run.mjs';
import { gradeCode } from '../code-grade.mjs';
import { categories } from '../checked/diagnose.mjs';
import { findPatch } from '../../../integrations/patch-search/review.mjs';
import { checkCopy, source } from './screen.mjs';
import { protocol, readBlock } from './run.mjs';

const frozenPlan = 'e348bcc92a4a99c40baa34ed8bfdad645c4c6e93e7959b9dc2bc14fb4d20b36b';
const digest = '181ce35e297d1cb71d5521902552eb790df2f09f28b60f312bf15c3c4e84fd7a';
const fields = (o, names) => assert.deepEqual(Object.keys(o).sort(), names.split(' ').sort());
const int = n => Number.isSafeInteger(n) && n >= 0;
const keys = ['input', 'cacheRead', 'cacheWrite', 'output'];
const saved = a => a.tool === 'write_file' && a.ok;
const value = (list, key) => list.reduce((s, c) => s + c[key], 0);
const count = (list, key) => list.filter(t => t[key]).length;

export function assess({ id, tools, working, status }) {
  const first = tools.findIndex(saved);
  const last = tools.findLastIndex(saved);
  const before = first >= 0 && tools.slice(0, first).some(a => a.tool === 'check' &&
    a.received && a.extra && a.passes === 7 && a.receivedAt <= tools[first].at);
  const after = last >= 0 && tools.slice(last + 1).some(a => a.tool === 'check' &&
    a.received && a.extra && a.passes === 9);
  const required = Number(id.slice(-2)) % 2 === 1;
  const delivered = status === 'complete' && working && after && (!required || before);
  return { required, before, after, saved: first >= 0, first: delivered, success: delivered };
}

function toolTrace(t, item, screening) {
  let previous = 0, changed = false, reports = 7, trial;
  for (const a of t.tools) {
    const { tool, ok, bytes, at } = a;
    assert.ok(['read_file','list_files','search','write_file','check','invalid'].includes(tool));
    // A successful range read may cover only a blank line.
    assert.ok(typeof ok === 'boolean' && int(bytes) && (bytes > 0 || (tool === 'read_file' && ok && !a.trial)) &&
      int(at) && at > 0 && at >= previous && at <= t.calls.length);
    previous = at;
    const allowed = { tool, ok, bytes, at };
    if (saved(a)) {
      assert.equal(bytes, 6);
      changed = true;
      reports = undefined;
    }
    if (a.source === true) {
      assert.ok(ok && (tool === 'read_file' || tool === 'search'));
      allowed.source = true;
    }
    if (a.trial) {
      assert.ok(!changed && !trial && t.arm === 'optimized' && a.source && tool === 'read_file');
      const { probes, hint, ms } = a.trial;
      assert.ok(int(ms) && probes === screening.probes && hint === (screening.reason === 'review'));
      const length = Buffer.byteLength(item.files[item.file]);
      assert.ok(hint ? bytes > length : bytes === length);
      allowed.trial = { probes, hint, ms };
      trial = a;
    }
    if (tool === 'check' && (ok || Object.hasOwn(a,'passes'))) {
      assert.ok(a.extra === true && int(a.passes) && a.passes >= 4 && a.passes <= 9 &&
        ok === (a.passes === 9) && (reports === undefined || reports === a.passes));
      reports = a.passes;
      Object.assign(allowed, { passes: reports, extra: true });
    }
    if (a.source || allowed.passes) {
      assert.ok(typeof a.received === 'boolean' && (a.received ?
        int(a.receivedAt) && a.receivedAt > at && a.receivedAt <= t.calls.length : a.receivedAt === null));
      Object.assign(allowed, { received: a.received, receivedAt: a.receivedAt });
    }
    assert.deepEqual(a, allowed);
  }
  if (t.working) assert.ok(changed && (reports === 9 || reports === undefined));
  if (t.exact) assert.ok(changed && screening.both === true && t.working);
  return { searched: !!trial, probes: trial?.trial.probes ?? 0, ms: trial?.trial.ms ?? 0,
    shown: !!(trial?.trial.hint && trial.received), offered: !!trial?.trial.hint };
}

export function verify(study, screening, data) {
  assert.equal(study.planSha256, frozenPlan);
  fields(data, 'hash rows');
  assert.equal(data.hash, frozenPlan);
  assert.ok(Array.isArray(data.rows) && data.rows.length === 144);
  const { plan, items, blocks } = study;
  let cursor = 0;
  const attempts = [];
  for (const { schedule, agent, arm, repeat } of blocks) {
    let cold = true;
    for (const { id } of schedule) {
      const t = data.rows[cursor++];
      fields(t, 'id agent arm repeat status problem calls tools working exact');
      assert.deepEqual([t.id,t.agent,t.arm,t.repeat], [id,agent,arm,repeat]);
      const missing = t.status === 'unmetered';
      assert.ok(Array.isArray(t.calls) && Array.isArray(t.tools));
      assert.ok(typeof t.working === 'boolean' && typeof t.exact === 'boolean');
      if (missing) {
        assert.ok(categories.includes(t.problem) && !t.tools.length && !t.working &&
          !t.exact && t.calls.length < plan.limit);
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
      const screen = screening.find(r => r.id === id);
      const audit = toolTrace(t, item, screen);
      attempts.push({ ...t, ...audit, ...assess(t), missing, language: item.language,
        eligible: screen.reason === 'review' });
    }
  }
  return attempts;
}

export async function record(study, screening) {
  const candidates = new Map();
  for (const t of study.items) {
    const found = await findPatch({ source: t.files[t.file], approved: true,
      check: copy => checkCopy(copy, t.publicTests, t.extraTests) });
    const screen = screening.find(r => r.id === t.id);
    assert.deepEqual([found.reason,found.probes],[screen.reason,screen.probes]);
    if (found.edit) candidates.set(t.id, found.edit.candidate);
  }
  const rows = [];
  for (const block of study.blocks) {
    const { agent, arm, repeat } = block;
    const { trials } = await readBlock(study, block);
    for (const { id, calls, tools = [], answer, status, problem = null } of trials) {
      const item = study.items.find(t => t.id === id);
      const edited = tools.some(saved) && typeof answer === 'string' && answer !== item.files[item.file];
      const working = edited && await gradeCode(answer, [...item.publicTests, ...item.extraTests, ...item.tests]);
      const exact = edited && answer === candidates.get(id);
      rows.push({ id, agent, arm, repeat, status, problem, calls, tools, working, exact });
    }
  }
  const data = { hash: study.planSha256, rows };
  verify(study, screening, data);
  return data;
}

export function account(rows, rates) {
  assert.ok(rows.length);
  const calls = rows.flatMap(r => r.calls);
  const counters = Object.fromEntries(keys.map(k => [k, value(calls,k)]));
  const tokens = Object.values(counters).reduce((a,b) => a+b);
  const knownSpend = keys.reduce((n,k) => n + counters[k] * rates[k], 0) / 1e6 + value(calls,'extraCost');
  const totals = Object.fromEntries(['missing','saved','working','first','success','before','after','required',
    'shown','offered','searched','exact'].map(k => [k,count(rows,k)]));
  const spend = totals.missing ? null : knownSpend;
  const perSuccess = !totals.success || spend === null ? null : spend / totals.success;
  return { ...totals, ...counters, tokens, knownSpend, spend, perSuccess, calls: calls.length,
    attempts: rows.length, probes: value(rows,'probes'), ms: value(rows,'ms'),
    confirmedBefore: rows.filter(t => t.required && t.before).length,
    changedAsSuggested: rows.filter(t => t.shown && t.exact).length,
    incomplete: rows.filter(t => t.status !== 'complete').length };
}

export function compare(group, rates, interrupted = false) {
  const before = group.filter(t => t.arm === 'baseline');
  const after = group.filter(t => t.arm === 'optimized');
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
  // If the original is fully priced, unknown nonnegative search charges
  // can only move the total farther above the budget for a 30% reduction.
  // This is a budget check only. It cannot turn a missing price into a pass.
  const budget = a.perSuccess && b.success && b.missing ? .7 * a.perSuccess * b.success : null;
  const overBudget = budget !== null && b.knownSpend - budget > 1e-12;
  const meets = savings !== null && savings >= .3 - Number.EPSILON && b.shown > 0 &&
    !result.lost && !result.lostWorking && b.first >= a.first;
  return { a,b, ...result, savings, budget, overBudget, meets };
}

export function report(plan, attempts) {
  const rows = [];
  const full = { ...plan.rates, cacheRead: plan.rates.input, cacheWrite: plan.rates.input };
  const qualified = {};
  for (const agent of ['codex','claude']) {
    for (const language of ['all','en','es','fr']) for (const filter of ['all','eligible','other']) {
      const series = [];
      for (const repeat of [1,2,0]) {
        const population = attempts.filter(t => t.agent === agent && (!repeat || t.repeat === repeat));
        const subset = population.filter(t => (language === 'all' || t.language === language) &&
          (filter === 'all' || t.eligible === (filter === 'eligible')));
        const interrupted = population.some(t => t.missing);
        const primary = compare(subset,plan.rates,interrupted);
        const standard = compare(subset,full,interrupted);
        const row = { agent, language, filter, repeat, interrupted, primary, standard };
        if (!repeat) {
          for (const key of ['primary','standard']) {
            const results = [...series.map(r => r[key]), row[key]];
            // A tie is neutral. Flag reversals even when both rounds fail the target.
            const reverses = measure => {
              const values = results.map(measure).filter(v => v !== null);
              return values.some(v => v < -1e-12) && values.some(v => v > 1e-12);
            };
            row[key].inconclusive = results.some(c => c.savings === null || c.meets !== row[key].meets) ||
              reverses(c => c.savings) || reverses(c => c.gained - c.lost) ||
              reverses(c => c.gainedWorking - c.lostWorking);
          }
        }
        series.push(row);
        rows.push(row);
      }
    }
    qualified[agent] = rows.filter(r => r.agent === agent && r.language === 'all' && r.filter === 'all')
      .every(r => r.primary.meets && r.standard.meets);
  }
  return { qualified, rows };
}

export async function published() {
  const study = await protocol();
  const text = await source('evidence.json');
  assert.equal(sha256(text), digest);
  const screening = JSON.parse(await source('fresh-screen.json'));
  const attempts = verify(study, screening, JSON.parse(text));
  return { study, attempts, ...report(study.plan, attempts) };
}

async function main(action) {
  if (action !== 'verify') {
    assert.ok(['record','replay'].includes(action));
    const study = await protocol();
    const data = await record(study, JSON.parse(await source('fresh-screen.json')));
    if (action === 'record') {
      const rows = data.rows.map(t => JSON.stringify(t)).join(',\n    ');
      const text = '{\n  "hash": "' + data.hash + '",\n  "rows": [\n    ' + rows + '\n  ]\n}\n';
      await writeFile(new URL('evidence.json', import.meta.url), text, { flag: 'wx' });
      console.log('Recorded public grades and usage', sha256(text));
    } else assert.deepEqual(JSON.parse(await source('evidence.json')),data);
    return;
  }
  const { attempts, rows, qualified } = await published();
  console.log(attempts.length, 'attempts,', count(attempts,'missing'), 'unknown charges', qualified);
  for (const r of rows.filter(r => r.language === 'all' && r.filter === 'all')) {
    const { a,b,savings,lost,gained,lostWorking,gainedWorking } = r.primary;
    console.log(r.agent, r.repeat, a.first, b.first, lost, gained, lostWorking, gainedWorking,
      savings, r.standard.savings, 'hints received', b.shown);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2]).catch(e => {
    console.error('Check trial records.', e.code ?? e.name,
      e.stack?.split('\n').filter(t => t.includes('patch-search/')).slice(0,3));
    process.exitCode = 1;
  });
}
