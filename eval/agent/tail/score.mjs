import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import tail from '../../../docs/tail/check.js';
import { oneObject } from '../../../profiles/installed-json.mjs';
import { countWords } from '../../../profiles/word-range.mjs';
import { gradeCode } from '../code-grade.mjs';
import { blind } from '../report.mjs';
import { majority, reviewPanel } from '../prefix/report.mjs';

const agents = ['codex', 'claude'];
const workloads = ['code', 'extraction', 'classification', 'writing'];
const tokens = ['input', 'output', 'cacheRead', 'cacheWrite'];
const count = n => Number.isSafeInteger(n) && n >= 0;
const amount = n => Number.isFinite(n) && n >= 0;
const dense = a => Array.isArray(a) && Object.keys(a).length === a.length &&
  Object.keys(a).every((k, i) => k === String(i));
function fields(row, keys) {
  assert.ok(row && typeof row === 'object' && !Array.isArray(row) &&
    isDeepStrictEqual(Object.keys(row).sort(), keys.split(' ').sort()), 'Unexpected public fields.');
}

// One untouched answer per trial. Deduplicate identical drafts within a task.
export function form(study, ledger) {
  const trials = ledger.map(({ id, calls }) => {
    assert.ok(dense(calls) && calls.length === 1);
    const { answer, delivered } = calls[0];
    assert.ok(typeof answer === 'string' && delivered === answer, 'Unexpected delivery edit.');
    return { id, answer };
  }).filter(t => t.answer.trim());
  return blind(study.items, [{ trials }]).map(r => ({ ...r, words: countWords(r.answer) }));
}

function writing(item, index, reviews) {
  if (index === null) return false;
  assert.ok(count(index) && reviews[index]?.id === item.id);
  const { words, votes } = reviews[index];
  return words >= item.lo && words <= item.hi && majority(votes) === '1111';
}

async function exact(item, text) {
  switch (item.workload) {
    case 'code': return /^\s*function\s+solve\s*\(/.test(text) && gradeCode(text, item.tests);
    case 'extraction': return oneObject(text) && isDeepStrictEqual(JSON.parse(text), item.expected);
    case 'classification': return text.trim() === item.expected;
    default: throw Error('Unexpected workload.');
  }
}

export async function record(study, ledger, forms) {
  assert.ok(dense(forms) && forms.every(dense));
  const panel = reviewPanel(form(study, ledger), forms);
  const reviews = panel.map(({ request, words, votes }) => ({
    id: study.items.find(t => t.request === request).id, words, votes,
  }));
  const rows = [];
  for (const { agent, arm, repeat, id, selected, calls: [call] } of ledger) {
    const item = study.items.find(t => t.id === id);
    const { answer, input, output, cacheRead, cacheWrite, extraCost } = call;
    const draft = item.workload === 'writing';
    const review = draft && answer.trim() ? panel.findIndex(p => p.request === item.request && p.answer === answer) : null;
    const pass = draft ? writing(item, review, reviews) : await exact(item, answer);
    const calls = [{ input, output, cacheRead, cacheWrite, extraCost, pass, review }];
    rows.push({ agent, arm, repeat, id, selected, first: pass, success: pass, changed: false, calls });
  }
  const data = { hash: study.hash, rows, reviews };
  verify(study, data);
  return data;
}

// Rebuild pair identities and selections from the frozen tasks. Exact grades
// can be checked against the original text only in private replay.
function pairs({ plan, hash, items }, data) {
  fields(data, 'hash rows reviews');
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.ok(data.hash === hash && plan.uses === 200 && plan.repeats === 2 &&
    tokens.every(k => amount(plan.rates[k])) && dense(data.rows) && data.rows.length === 128 &&
    dense(data.reviews) && dense(items) && items.length === 16 && new Set(items.map(t => t.request)).size === 16);
  const expected = new Map();
  for (const item of items) {
    const { workload, id, request, lo, hi, rubric } = item;
    assert.ok(workloads.includes(workload) && id.startsWith(workload + '-') &&
      /^0[1-4]$/.test(id.slice(workload.length + 1)) && typeof request === 'string' && request.trim());
    if (workload === 'writing') assert.ok(count(lo) && lo > 0 && count(hi) && hi >= lo &&
      dense(rubric) && rubric.length === 4);
    const topic = tail.select(request);
    assert.ok(topic === null || workloads.includes(topic));
    for (const agent of agents) for (const repeat of [1, 2]) {
      expected.set(JSON.stringify([agent, repeat, id]), { item, topic, agent, repeat, workload });
    }
  }
  assert.equal(expected.size, 64);
  const used = new Set();
  for (const review of data.reviews) {
    fields(review, 'id words votes');
    assert.ok(count(review.words) && dense(review.votes));
    majority(review.votes);
  }
  for (const row of data.rows) {
    fields(row, 'agent arm repeat id selected first success changed calls');
    const { agent, arm, repeat, id, selected, first, success, changed, calls } = row;
    const pair = expected.get(JSON.stringify([agent, repeat, id]));
    assert.ok(pair && ['baseline', 'optimized'].includes(arm) && !Object.hasOwn(pair, arm), 'Missing or duplicate pair.');
    assert.equal(selected, arm === 'optimized' ? pair.topic : null);
    assert.ok(changed === false && dense(calls) && calls.length === 1);
    const [call] = calls;
    fields(call, 'input output cacheRead cacheWrite extraCost pass review');
    assert.ok(tokens.every(k => count(call[k])) && call.extraCost === 0 && call.cacheWrite === 0 &&
      call.input + call.cacheRead > 0 && call.output > 0 && call.input + call.output + call.cacheRead < plan.context &&
      typeof call.pass === 'boolean' && first === call.pass && success === first);
    if (pair.workload === 'writing') {
      assert.equal(first, writing(pair.item, call.review, data.reviews));
      if (call.review !== null) used.add(call.review);
    } else assert.equal(call.review, null);
    pair[arm] = row;
  }
  assert.equal(used.size, data.reviews.length, 'Unused writing review.');
  return [...expected.values()];
}

function summarize(group, arm, rates) {
  const rows = group.map(p => p[arm]);
  const success = rows.filter(r => r.first).length;
  const totals = Object.fromEntries(tokens.map(k => [k, rows.reduce((n, r) => n + r.calls[0][k], 0)]));
  const total = tokens.reduce((n, k) => n + totals[k], 0);
  const price = r => tokens.reduce((n, k) => n + totals[k] * r[k], 0) / 1e6;
  const spend = price(rates), fullSpend = price({ ...rates, cacheRead: rates.input, cacheWrite: rates.input });
  assert.ok(count(total) && amount(spend) && amount(fullSpend));
  // Zero setup and tool fees. All failed calls still contribute to both prices.
  return { attempts: rows.length, first: success, success, calls: rows.length,
    selected: rows.filter(r => r.selected).length, changed: 0, ...totals, extraCost: 0, tokens: total,
    spend, costPerSuccess: success ? spend / success : null,
    fullSpend, fullCostPerSuccess: success ? fullSpend / success : null, fallbackLost: 0 };
}

function saving(before, after) {
  if (!before || after === null) return null;
  const n = 1 - after / before;
  assert.ok(Number.isFinite(n));
  return Math.abs(n - 0.3) < 8 * Number.EPSILON ? 0.3 : n;
}

export function verify(study, data) {
  const matched = pairs(study, data);
  const results = [];
  for (const agent of agents) for (const workload of [...workloads, 'all']) for (const repeat of [1, 2, 'all']) {
    const group = matched.filter(p => p.agent === agent && (repeat === 'all' || repeat === p.repeat) &&
      (workload === 'all' || workload === p.workload));
    const baseline = summarize(group, 'baseline', study.plan.rates);
    const optimized = summarize(group, 'optimized', study.plan.rates);
    const gained = group.filter(p => p.optimized.first && !p.baseline.first).length;
    const lost = group.filter(p => p.baseline.first && !p.optimized.first).length;
    const savings = saving(baseline.costPerSuccess, optimized.costPerSuccess);
    const fullSavings = saving(baseline.fullCostPerSuccess, optimized.fullCostPerSuccess);
    const subsets = results.filter(r => r.agent === agent && (workload === 'all' || r.workload === workload) &&
      (repeat === 'all' || r.repeat === repeat));
    const wrongTopic = group.filter(p => p.topic && p.topic !== p.workload).length;
    const meetsTarget = savings >= 0.3 && fullSavings >= 0.3 && !lost && !wrongTopic &&
      optimized.selected > 0 && subsets.every(r => r.meetsTarget);
    results.push({ agent, workload, repeat, baseline, optimized, gained, lost, eventualGained: gained,
      eventualLost: lost, wrongTopic, savings, fullSavings, meetsTarget });
  }
  return results;
}
