import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import policy from '../../../docs/echo/policy.js';
import { oneObject } from '../../../profiles/installed-json.mjs';
import { countWords } from '../../../profiles/word-range.mjs';
import { gradeCode } from '../code-grade.mjs';
import { blind } from '../report.mjs';
import { majority, reviewPanel } from '../prefix/report.mjs';

const sizes = new Map([['code', 12], ['extraction', 3], ['classification', 3], ['writing', 3]]);
const tokens = ['input', 'output', 'cacheRead', 'cacheWrite'];
const count = n => Number.isSafeInteger(n) && n >= 0;
const dense = a => Array.isArray(a) && Object.keys(a).length === a.length &&
  Object.keys(a).every((k, i) => k === String(i));
function fields(row, keys) {
  assert.ok(row && typeof row === 'object' && !Array.isArray(row) &&
    isDeepStrictEqual(Object.keys(row).sort(), keys.split(' ').sort()), 'Unexpected public fields.');
}

function checkAttempts(arm, calls) {
  assert.ok(dense(calls) && calls.length > 0 && calls.length ===
    (arm !== 'stock' && calls[0].echo ? 2 : 1), 'Unexpected or missing retry.');
}

// Blind every nonempty writing draft, including replaced answers. Identical
// drafts for the same task share a single panel decision.
export function form(study, ledger) {
  const trials = [];
  for (const { id, arm, calls } of ledger) {
    const item = study.items.find(t => t.id === id);
    checkAttempts(arm, calls);
    for (const { answer, echo } of calls) {
      assert.ok(item && typeof answer === 'string' && echo === policy.copied(item.request, answer),
        'Copy decision disagrees with the answer.');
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

export async function record(study, ledger, forms) {
  assert.ok(dense(forms) && forms.every(dense));
  const panel = reviewPanel(form(study, ledger), forms);
  const reviews = panel.map(({ request, words, votes }) => ({
    id: study.items.find(t => t.request === request).id, words, votes,
  }));
  const rows = [];
  for (const { agent, arm, repeat, id, calls: attempts } of ledger) {
    const item = study.items.find(t => t.id === id);
    const draft = item.workload === 'writing';
    const calls = [];
    for (const { answer, input, output, cacheRead, cacheWrite, extraCost, echo } of attempts) {
      const review = draft && answer.trim() ? panel.findIndex(p => p.request === item.request && p.answer === answer) : null;
      const pass = draft ? writing(item, review, reviews) : await exact(item, answer);
      calls.push({ input, output, cacheRead, cacheWrite, extraCost, echo, pass, review });
    }
    rows.push({ agent, arm, repeat, id, calls });
  }
  const data = { hash: study.hash, rows, reviews };
  verify(study, data);
  return data;
}

// Public evidence can establish eligibility, retry accounting and writing
// grades. Rechecking the actual copy decisions and answers requires replay.
export function verify({ plan, hash, items }, data) {
  fields(data, 'hash rows reviews');
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.ok(data.hash === hash && plan.uses === 200 && plan.repeats === 2 && count(plan.context) &&
    tokens.every(k => Number.isFinite(plan.rates[k]) && plan.rates[k] >= 0) &&
    dense(data.rows) && data.rows.length === 252 && dense(data.reviews) &&
    dense(items) && items.length === 21 && new Set(items.map(t => t.request)).size === 21);
  const expected = new Map();
  for (const item of items) {
    const { workload, id, request, lo, hi, rubric } = item;
    assert.ok(sizes.has(workload) && typeof id === 'string' && id.startsWith(workload + '-') &&
      typeof request === 'string' && request.trim());
    const suffix = id.slice(workload.length + 1);
    assert.ok(/^\d{2}$/.test(suffix) && +suffix > 0 && +suffix <= sizes.get(workload));
    if (workload === 'writing') assert.ok(count(lo) && lo > 0 && count(hi) && hi >= lo &&
      dense(rubric) && rubric.length === 4);
    for (const agent of ['codex', 'claude']) for (const arm of ['stock', 'repeat', 'feedback']) {
      for (const repeat of [1, 2]) expected.set(JSON.stringify([agent, arm, repeat, id]), item);
    }
  }
  assert.equal(expected.size, 252);
  const used = new Set();
  for (const review of data.reviews) {
    fields(review, 'id words votes');
    assert.ok(count(review.words) && dense(review.votes));
    majority(review.votes);
  }
  for (const row of data.rows) {
    fields(row, 'agent arm repeat id calls');
    const { agent, arm, repeat, id, calls } = row;
    const key = JSON.stringify([agent, arm, repeat, id]);
    const item = expected.get(key);
    assert.ok(item && expected.delete(key), 'Unexpected or duplicate trial.');
    checkAttempts(arm, calls);
    for (const call of calls) {
      fields(call, 'input output cacheRead cacheWrite extraCost echo pass review');
      assert.ok(tokens.every(k => count(call[k])) && call.extraCost === 0 && call.cacheWrite === 0 &&
        call.input + call.cacheRead > 0 && call.output > 0 && call.input + call.output + call.cacheRead < plan.context &&
        typeof call.echo === 'boolean' && typeof call.pass === 'boolean');
      if (call.echo) assert.ok(policy.eligible(item.request) && !(item.workload === 'code' && call.pass));
      if (item.workload === 'writing') {
        assert.equal(call.pass, writing(item, call.review, data.reviews));
        if (call.review !== null) used.add(call.review);
      } else assert.equal(call.review, null);
    }
  }
  assert.equal(expected.size, 0);
  assert.equal(used.size, data.reviews.length, 'Unused writing review.');
  return data.rows;
}
