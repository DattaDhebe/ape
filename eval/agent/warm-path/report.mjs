import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sha256 } from '../../run.mjs';
import { majority } from '../prefix/report.mjs';
import { create, dir, languages, protocol, readBlock, source } from './run.mjs';
import { form, record, writing } from './grade.mjs';

const frozen = '3d462056495ce73c1974cc6b5cc3c3f6dd80a2152a2086926ac1e591cb6d3387';
export const comparisons = [['baseline','optimized'], ['baseline','installed'], ['installed','optimized']];
const counts = ['input','output','cacheRead','cacheWrite'];
const int = n => Number.isSafeInteger(n) && n >= 0;
const fields = (r, names) => assert.deepEqual(Object.keys(r).sort(), names.split(' ').sort());
const dense = rows => assert.ok(Array.isArray(rows) && Object.keys(rows).length === rows.length &&
  Object.keys(rows).every((k,i) => k === String(i)));

function validate({ plan, items, blocks, hash }, data) {
  assert.equal(hash, frozen);
  fields(data, 'hash rows reviews');
  assert.equal(data.hash, hash);
  dense(data.reviews);
  dense(data.rows);
  assert.equal(data.rows.length, 288);
  const used = new Set();
  for (const review of data.reviews) {
    fields(review, 'id words votes');
    assert.ok(int(review.words) && items.some(t => t.id === review.id && t.workload === 'writing'));
    dense(review.votes);
    majority(review.votes);
  }
  let cursor = 0;
  const trials = blocks.flatMap(({ agent, arm, repeat, schedule }) => {
    let cold = true;
    return schedule.map(id => {
      const trial = data.rows[cursor++];
      fields(trial, 'agent arm repeat id first success call status review');
      const { status, first, success, call, review } = trial;
      assert.deepEqual([trial.agent, trial.arm, trial.repeat, trial.id], [agent, arm, repeat, id]);
      assert.ok(['complete','exit','unmetered'].includes(status));
      assert.equal(typeof first, 'boolean');
      assert.ok(first === success && (!first || status === 'complete'));
      assert.equal(call === null, status === 'unmetered');
      if (call) {
        fields(call, 'input output cacheRead cacheWrite extraCost');
        assert.ok(counts.every(k => int(call[k])) && call.extraCost === 0 && !call.cacheWrite &&
          call.input + call.cacheRead > 0 && call.output > 0 && call.output <= plan.output &&
          call.input + call.output + call.cacheRead < plan.context);
        if (cold) assert.equal(call.cacheRead, 0);
      }
      cold = !call;
      const item = items.find(t => t.id === id);
      if (item.workload === 'writing' && status === 'complete') {
        if (review !== null) {
          assert.ok(int(review) && data.reviews[review]?.id === id);
          used.add(review);
        }
        assert.equal(first, writing(item, data.reviews[review]));
      } else assert.equal(review, null);
      return { ...trial, workload: item.workload, language: item.language };
    });
  });
  assert.equal(used.size, data.reviews.length);
  return trials;
}

function armStats(trials) {
  const attempts = trials.length;
  assert.ok(attempts);
  const sum = key => trials.reduce((n, t) => n + (t.call?.[key] ?? 0), 0);
  const tokens = Object.fromEntries(counts.map(k => [k, sum(k)]));
  const first = trials.filter(t => t.first).length;
  const success = trials.filter(t => t.success).length;
  const unknown = trials.filter(t => !t.call).length;
  return { attempts, first, success, ...tokens, calls: attempts - unknown, tokens: counts.reduce((n,k) => n + tokens[k], 0),
    extraCost: sum('extraCost'), unknown, exits: trials.filter(t => t.status === 'exit').length };
}

export function cost(stats, rates) {
  const known = counts.reduce((n, key) => n + stats[key] * rates[key], 0) / 1e6 + stats.extraCost;
  const spend = stats.unknown ? null : known;
  const perSuccess = spend === null || !stats.success ? null : spend / stats.success;
  return { known, spend, perSuccess };
}

export function compare(row, rates) {
  const a = cost(row.baseline, rates), b = cost(row.optimized, rates);
  const savings = !a.perSuccess || b.perSuccess === null || row.interrupted ? null : 1 - b.perSuccess / a.perSuccess;
  const meets = savings !== null && savings >= 0.3 - Number.EPSILON &&
    !row.lost && row.optimized.first >= row.baseline.first;
  return { a, b, savings, meets };
}

// Exploratory price sensitivity. Reprice the same observed calls, holding
// failures and the actual cache history fixed. Require every selected
// round and the pooled result to clear each bar. Never offset a lost
// correct delivery by a gain on a different task.
export function readPrices(rows, rates) {
  assert.ok(rows.length);
  if (rows.some(r => r.interrupted || !r.baseline.success || !r.optimized.success)) return { reason: 'unknown' };
  if (rows.some(r => r.lost)) return { reason: 'loss' };
  const target = [], stretch = [];
  for (let pct = 0; pct <= 100; pct++) {
    const price = { ...rates, cacheRead: rates.input * pct / 100 };
    const checks = rows.map(r => compare(r, price));
    if (checks.every(c => c.meets)) {
      target.push(pct);
      if (checks.every(c => c.savings >= 0.5 - Number.EPSILON)) stretch.push(pct);
    }
  }
  const span = xs => {
    if (!xs.length) return null;
    assert.equal(xs.length, xs.at(-1) - xs[0] + 1);
    return [xs[0], xs.at(-1)];
  };
  return { target: span(target), stretch: span(stretch) };
}

export function verify(study, data) {
  const trials = validate(study, data);
  const { rates, workloads, agents } = study.plan;
  const full = { ...rates, cacheRead: rates.input, cacheWrite: rates.input };
  const rows = [];
  for (const agent of Object.keys(agents)) for (const [from, to] of comparisons) {
    const group = trials.filter(t => t.agent === agent && [from, to].includes(t.arm));
    for (const workload of ['all', ...workloads]) for (const language of ['all', ...languages]) {
      const decisions = [], subset = [];
      for (const repeat of [1, 2, 0]) {
        const population = group.filter(t => (!repeat || t.repeat === repeat));
        const selected = population.filter(t => (language === 'all' || language === t.language) &&
          (workload === 'all' || workload === t.workload));
        const before = selected.filter(t => t.arm === from);
        const after = selected.filter(t => t.arm === to);
        const baseline = armStats(before), optimized = armStats(after);
        assert.equal(baseline.attempts, optimized.attempts);
        let lost = 0, gained = 0;
        for (const original of before) {
          const changed = after.find(t => t.id === original.id && t.repeat === original.repeat);
          assert.ok(changed);
          if (original.first && !changed.first) lost++;
          if (!original.first && changed.first) gained++;
        }
        const row = { agent, from, to, workload, language, repeat, baseline, optimized, lost, gained,
          interrupted: population.some(t => !t.call) };
        const verdict = compare(row, rates), atFull = compare(row, full);
        decisions.push({ verdict, atFull });
        const inconsistent = k => !repeat && decisions.some(d => d[k].meets !== decisions[2][k].meets);
        subset.push(row);
        const prices = readPrices(repeat ? [row] : subset, rates);
        const undefinedRound = !repeat && decisions.slice(0, 2).some(d => d.verdict.savings === null);
        rows.push({ ...row, inconsistent: inconsistent('verdict'), fullInconsistent: inconsistent('atFull'),
          undefinedRound, prices });
      }
    }
  }
  const qualified = Object.fromEntries(Object.keys(agents).map(agent => [agent,
    rows.filter(r => r.agent === agent && r.to === 'optimized' && r.language === 'all')
      .every(r => compare(r, rates).meets && compare(r, full).meets)]));
  return { trials, display: { qualified, rows }, rates, full };
}

export async function published() {
  const raw = await source('evidence.json');
  if (sha256(raw) !== '7a70af644059e71b647a4526e47af1027759097291386a6eb6230673f8f639b0') throw Error('Unexpected public evidence.');
  return verify(await protocol(), JSON.parse(raw));
}

async function local(study, action) {
  const trials = [];
  for (const b of study.blocks) {
    const { agent, arm, repeat } = b;
    for (const t of await readBlock(study, b)) trials.push({ agent, arm, repeat, ...t });
  }
  const paths = [1,2,3].map(i => join(dir, 'review-' + i + '.local.json'));
  if (action === 'blind') {
    const panel = form(study, trials);
    for (const path of paths) await writeFile(path, JSON.stringify(panel, null, 2) + '\n', create);
    console.log(panel.length, 'distinct writing submissions.');
    return;
  }
  const forms = await Promise.all(paths.map(async path => JSON.parse(await readFile(path, 'utf8'))));
  const data = await record(study, trials, forms);
  verify(study, data);
  if (action === 'replay') {
    assert.deepEqual(data, JSON.parse(await source('evidence.json')));
    console.log('All private calls and reviews matched.');
  } else {
    const array = rows => '[\n    ' + rows.map(r => JSON.stringify(r)).join(',\n    ') + '\n  ]';
    const json = '{\n  "hash": "' + study.hash + '",\n  "rows": ' + array(data.rows) +
      ',\n  "reviews": ' + array(data.reviews) + '\n}\n';
    await writeFile(new URL('evidence.json', import.meta.url), json, create);
  }
}

async function main(action) {
  assert.ok(['blind','record','replay','verify'].includes(action));
  const study = await protocol();
  assert.equal(study.hash, frozen);
  if (action !== 'verify') await local(study, action);
  if (action !== 'verify') return;
  const { trials, display, rates, full } = await published();
  console.log(trials.length, 'attempts.', trials.filter(t => !t.call).length, 'missing charges.', display.qualified);
  for (const r of display.rows.filter(r => r.language === 'all' && !r.repeat)) {
    const pct = n => n === null ? 'undefined' : (100 * n).toFixed(2) + '%';
    console.log(r.agent, r.from, r.to, r.workload, r.baseline.first, '→', r.optimized.first,
      'lost', r.lost, 'gained', r.gained, pct(compare(r, rates).savings), pct(compare(r, full).savings));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2]).catch(e => {
    console.error('Report unavailable. Check the study files and private review state.', e.code ?? e.name,
      e.stack?.split('\n').filter(t => t.includes('warm-path/')).slice(0, 3));
    process.exitCode = 1;
  });
}
