import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { choose } from '../../../profiles/validated.mjs';
import { oneObject } from '../../../profiles/installed-json.mjs';
import { countWords } from '../../../profiles/word-range.mjs';
import { gradeCode } from '../code-grade.mjs';
import { blind } from '../report.mjs';
import { majority, reviewPanel } from '../prefix/report.mjs';

const agents = ['codex', 'claude'];
const arms = ['baseline', 'optimized'];
const workloads = ['code', 'extraction', 'classification', 'writing'];
const tokens = ['input', 'output', 'cacheRead', 'cacheWrite'];
const costs = [...tokens, 'extraCost'];
const count = n => Number.isSafeInteger(n) && n >= 0;
const amount = n => Number.isFinite(n) && n >= 0;
const dense = a => Array.isArray(a) && Object.keys(a).length === a.length &&
  Object.keys(a).every((k, i) => k === String(i));
function fields(row, keys) {
  assert.ok(row && typeof row === 'object' && !Array.isArray(row) &&
    isDeepStrictEqual(Object.keys(row).sort(), keys.split(' ').sort()), 'Unexpected public fields.');
}

// The private panel includes both drafts, even when a fallback replaced a
// passing first draft. Identical answers to the same request are reviewed once.
export function form(study, ledger) {
  const trials = [];
  for (const { id, calls } of ledger) {
    const item = study.items.find(t => t.id === id);
    for (const { delivered: answer } of calls) {
      assert.ok(item && typeof answer === 'string');
      if (item.workload === 'writing' && answer.trim()) trials.push({ id, answer });
    }
  }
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

function checkEdit(topic, { answer, delivered }) {
  const match = /^\x60{3}([a-z]*)[ \t]*\r?\n([\s\S]+?)\r?\n\x60{3}$/i.exec(answer.trim());
  const tags = topic === 'code' ? ['', 'javascript', 'js'] : ['', 'json'];
  assert.ok(match && tags.includes(match[1].toLowerCase()) && match[2] === delivered &&
    delivered.trim() && !delivered.includes('\x60\x60\x60'), 'Unexpected delivery edit.');
}

export async function record(study, ledger, forms) {
  assert.ok(dense(forms) && forms.every(dense));
  const panel = reviewPanel(form(study, ledger), forms);
  const reviews = panel.map(({ request, words, votes }) => ({
    id: study.items.find(t => t.request === request).id, words, votes,
  }));
  const rows = [];
  for (const { agent, arm, repeat, id, selected, calls: attempts } of ledger) {
    const item = study.items.find(t => t.id === id);
    const calls = [];
    const changed = attempts[0].answer !== attempts[0].delivered;
    for (const [i, call] of attempts.entries()) {
      const text = call.delivered;
      if (i === 0 && changed) checkEdit(selected, call);
      else assert.ok(text === call.answer, 'Stock fallback was edited.');
      const draft = item.workload === 'writing';
      const review = draft && text.trim() ? panel.findIndex(p => p.request === item.request && p.answer === text) : null;
      const pass = draft ? writing(item, review, reviews) : await exact(item, text);
      calls.push({ ...Object.fromEntries(costs.map(k => [k, call[k]])), pass, review });
    }
    rows.push({ agent, arm, repeat, id, selected, first: calls[0].pass, success: calls.at(-1).pass, changed, calls });
  }
  const data = { hash: study.hash, rows, reviews };
  verify(study, data);
  return data;
}

// Public verification reconstructs every planned pair and checks all
// writing votes. Regrading exact answers requires the private ledger.
function pairs({ plan, hash, items }, data) {
  fields(data, 'hash rows reviews');
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.ok(data.hash === hash && plan.uses === 200 && (plan.repeats ?? 2) === 2 &&
    tokens.every(k => amount(plan.rates[k])) && dense(data.rows) && data.rows.length === 128 &&
    dense(data.reviews) && dense(items) && items.length === 16 && new Set(items.map(t => t.request)).size === 16);
  const expected = new Map();
  for (const item of items) {
    const { workload, id, request, lo, hi, rubric } = item;
    assert.ok(workloads.includes(workload) && id.startsWith(workload + '-') &&
      /^0[1-4]$/.test(id.slice(workload.length + 1)) && typeof request === 'string' && request.trim());
    if (workload === 'writing') assert.ok(count(lo) && lo > 0 && count(hi) && hi >= lo &&
      dense(rubric) && rubric.length === 4);
    const topic = choose(request)?.topic ?? null;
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
    assert.ok(pair && arms.includes(arm) && !Object.hasOwn(pair, arm), 'Missing or duplicate pair.');
    assert.equal(selected, arm === 'optimized' ? pair.topic : null);
    assert.ok(dense(calls) && (calls.length === 1 || selected && calls.length === 2));
    assert.ok(typeof changed === 'boolean' && (!changed || calls.length === 1 && ['code', 'extraction'].includes(selected)));
    for (const call of calls) {
      fields(call, 'input output cacheRead cacheWrite extraCost pass review');
      assert.ok(tokens.every(k => count(call[k])) && call.extraCost === 0 && call.cacheWrite === 0 &&
        call.input + call.cacheRead + call.cacheWrite > 0 && call.output > 0 && typeof call.pass === 'boolean' &&
        call.input + call.output + call.cacheRead < plan.context);
      if (pair.workload === 'writing') {
        assert.equal(call.pass, writing(pair.item, call.review, data.reviews));
        if (call.review !== null) used.add(call.review);
      } else assert.equal(call.review, null);
    }
    assert.ok(first === calls[0].pass && success === calls.at(-1).pass);
    pair[arm] = row;
  }
  assert.equal(used.size, data.reviews.length, 'Unused writing review.');
  return [...expected.values()];
}

function summarize(group, arm, rates) {
  const rows = group.map(p => p[arm]);
  const calls = rows.flatMap(r => r.calls);
  const sum = key => rows.filter(r => r[key]).length;
  const totals = Object.fromEntries(costs.map(k => [k, calls.reduce((n, c) => n + c[k], 0)]));
  const total = tokens.reduce((n, k) => n + totals[k], 0);
  const price = r => tokens.reduce((n, k) => n + totals[k] * r[k], 0) / 1e6 + totals.extraCost;
  const spend = price(rates);
  const fullSpend = price({ ...rates, cacheRead: rates.input, cacheWrite: rates.input });
  assert.ok(count(total) && amount(spend) && amount(fullSpend));
  const success = sum('success');
  // No setup fee. Projecting to 200 uses scales spending and passes equally.
  return { attempts: rows.length, first: sum('first'), success, calls: calls.length,
    selected: sum('selected'), changed: sum('changed'), ...totals, tokens: total,
    spend, costPerSuccess: success ? spend / success : null,
    fullSpend, fullCostPerSuccess: success ? fullSpend / success : null,
    fallbackLost: rows.filter(r => r.first && !r.success).length };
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
  // Narrow rows precede rollups so no pooled result can mask a failed subset.
  for (const agent of agents) for (const workload of [...workloads, 'all']) for (const repeat of [1, 2, 'all']) {
    const group = matched.filter(p => p.agent === agent && (repeat === 'all' || repeat === p.repeat) &&
      (workload === 'all' || workload === p.workload));
    const baseline = summarize(group, 'baseline', study.plan.rates);
    const optimized = summarize(group, 'optimized', study.plan.rates);
    const only = (key, arm) => group.filter(p => p[arm][key] && p.baseline[key] !== p.optimized[key]).length;
    const gained = only('first', 'optimized'), lost = only('first', 'baseline');
    const eventualGained = only('success', 'optimized'), eventualLost = only('success', 'baseline');
    const savings = saving(baseline.costPerSuccess, optimized.costPerSuccess);
    const fullSavings = saving(baseline.fullCostPerSuccess, optimized.fullCostPerSuccess);
    const subsets = results.filter(r => r.agent === agent && (workload === 'all' || r.workload === workload) &&
      (repeat === 'all' || r.repeat === repeat));
    const wrongTopic = group.filter(p => p.topic && p.topic !== p.workload).length;
    const meetsTarget = savings >= 0.3 && fullSavings >= 0.3 && !lost && !eventualLost && !wrongTopic &&
      !optimized.fallbackLost && optimized.selected > 0 && subsets.every(r => r.meetsTarget);
    results.push({ agent, workload, repeat, baseline, optimized, gained, lost, eventualGained, eventualLost,
      wrongTopic, savings, fullSavings, meetsTarget });
  }
  return results;
}
