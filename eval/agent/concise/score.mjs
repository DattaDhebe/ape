import assert from 'node:assert/strict';
import { readText } from '../../run.mjs';
import { blind } from '../report.mjs';
import { majority, reviewPanel } from '../prefix/report.mjs';
import { gradeCode } from '../code-grade.mjs';
import { exactAnswer } from '../folders/content.mjs';
import { countWords } from '../../../profiles/word-range.mjs';

const agents = ['codex', 'claude'];
const arms = ['baseline', 'optimized'];
const workloads = ['code', 'extraction', 'classification', 'writing'];
const units = ['input', 'cacheRead', 'cacheWrite', 'output'];
const count = n => Number.isSafeInteger(n) && n >= 0;
const dense = a => Array.isArray(a) && Object.keys(a).length === a.length &&
  Object.keys(a).every((key, i) => key === String(i));
function fields(row, keys) {
  assert.ok(row && typeof row === 'object' && !Array.isArray(row));
  assert.deepEqual(Object.keys(row).sort(), keys.split(' ').sort());
}

function inventory({ planSha256, plan, items }) {
  assert.match(planSha256, /^[0-9a-f]{64}$/);
  assert.ok(plan.uses === 200 && plan.repeats === 2 &&
    (!Object.hasOwn(plan, 'setup') || arms.every(arm => plan.setup?.[arm] === 0)) &&
    units.every(k => Number.isFinite(plan.rates[k]) && plan.rates[k] >= 0) &&
    ['context', 'output'].every(k => count(plan[k]) && plan[k] > 0), 'Unexpected budget or token limits.');
  assert.ok(dense(items) && items.length === 16 && new Set(items.map(t => t.request)).size === 16);
  const byId = new Map();
  for (const item of items) {
    const { id, workload, request, rubric, lo, hi } = item;
    assert.ok(workloads.includes(workload) && typeof id === 'string' && !byId.has(id) &&
      id.startsWith(workload + '-') && /^0[1-4]$/.test(id.slice(workload.length + 1)) &&
      typeof request === 'string' && request.trim());
    if (workload === 'writing') {
      assert.ok(dense(rubric) && rubric.length === 4 && rubric.every(r => typeof r === 'string' && r.trim()));
      assert.ok(count(lo) && count(hi) && lo > 0 && hi >= lo);
    }
    byId.set(id, item);
  }
  return byId;
}

function charge({ status, calls }, plan) {
  assert.ok(['complete', 'exit', 'limit', 'unmetered'].includes(status));
  assert.ok(dense(calls) && calls.length === Number(status !== 'unmetered'), 'Expected one attempted call.');
  if (!calls.length) return;
  const [c] = calls;
  fields(c, 'input cacheRead cacheWrite output extraCost');
  const input = c.input + c.cacheRead + c.cacheWrite;
  assert.ok(c.extraCost === 0 && units.every(k => count(c[k])) && input > 0 &&
    c.output > 0 && c.output <= plan.output && input + c.output < plan.context, 'Invalid charge.');
}

const canChange = (row, item) => row.status === 'complete' && row.arm === 'optimized' &&
  ['code', 'extraction'].includes(item.workload);

// Recheck the recorded transform independently. Nothing inside the fence
// may change, including indentation and the line endings of the answer.
function checkDelivery({ answer, delivered }, workload) {
  const match = /^\x60{3}([a-z]*)[ \t]*\r?\n([\s\S]+?)\r?\n\x60{3}$/i.exec(answer.trim());
  const tags = workload === 'code' ? ['', 'js', 'javascript'] : ['', 'json'];
  assert.ok(match && tags.includes(match[1].toLowerCase()) && match[2].trim() &&
    !match[2].includes('\x60\x60\x60') && match[2] === delivered, 'Unexpected fence edit.');
}

export function reviewForm(study, ledger) {
  const byId = inventory(study);
  assert.ok(dense(ledger) && ledger.length === 128);
  const trials = [];
  for (const row of ledger) {
    const { id, status, answer, delivered } = row;
    const item = byId.get(id);
    assert.ok(item && typeof answer === 'string' && typeof delivered === 'string');
    charge(row, study.plan);
    if (status !== 'complete') assert.ok(!answer && !delivered, 'Failed deliveries must be blank.');
    if (answer !== delivered) {
      assert.ok(study.plan.unwrap !== false && canChange(row, item), 'Ineligible delivery edit.');
      checkDelivery(row, item.workload);
    }
    if (item.workload === 'writing' && answer.trim()) trials.push({ id, answer });
  }
  return blind(study.items, [{ trials }]).map(row => ({ ...row, words: countWords(row.answer) }));
}

async function grade(item, answer) {
  if (item.workload !== 'code') return exactAnswer(item, answer);
  // The shared executable grader also accepts fenced code. Each request
  // in this comparison asks for the bare function.
  return /^\s*function\s+solve\s*\(/.test(answer) && gradeCode(answer, item.tests);
}

function writing(item, review, reviews) {
  if (review === null) return { inRange: false, rubric: false };
  assert.ok(count(review) && review < reviews.length);
  const { id, words, votes } = reviews[review];
  assert.equal(id, item.id);
  return { inRange: words >= item.lo && words <= item.hi, rubric: majority(votes) === '1111' };
}

export async function record(study, ledger, forms) {
  assert.ok(dense(forms) && forms.every(dense));
  const panel = reviewPanel(reviewForm(study, ledger), forms);
  const { planSha256, items } = study;
  const reviews = panel.map(({ request, words, votes }) => ({
    id: items.find(t => t.request === request).id, words, votes,
  }));
  const rows = [];
  for (const { agent, arm, repeat, id, status, calls, answer, delivered } of ledger) {
    const item = items.find(t => t.id === id);
    const changed = answer !== delivered;
    let review = null, raw = false, success = false;
    if (status === 'complete' && answer.trim()) {
      if (item.workload === 'writing') {
        review = panel.findIndex(r => r.request === item.request && r.answer === answer);
        const grade = writing(item, review, reviews);
        raw = success = grade.inRange && grade.rubric;
      } else {
        raw = await grade(item, answer);
        success = changed ? await grade(item, delivered) : raw;
      }
    }
    rows.push({ agent, arm, repeat, id, status, calls, changed, raw, first: success, success, review });
  }
  const data = { planSha256, rows, reviews };
  verify(study, data);
  return data;
}

// Only anonymous grades and disjoint token categories are public. Aggregate
// verification cannot regrade private text. Replaying record() does that.
function match(study, data) {
  const byId = inventory(study);
  fields(data, 'planSha256 rows reviews');
  assert.equal(data.planSha256, study.planSha256);
  assert.ok(dense(data.rows) && data.rows.length === 128 && dense(data.reviews));
  for (const r of data.reviews) {
    fields(r, 'id words votes');
    assert.ok(count(r.words) && r.words <= 65536 && dense(r.votes));
    majority(r.votes);
  }
  const pairs = new Map();
  const key = (agent, repeat, id) => JSON.stringify([agent, repeat, id]);
  for (const agent of agents) for (const repeat of [1, 2]) for (const { id, workload } of study.items) {
    pairs.set(key(agent, repeat, id), { agent, workload, repeat });
  }
  const used = new Set();
  for (const row of data.rows) {
    fields(row, 'agent arm repeat id status calls changed raw first success review');
    const { agent, arm, repeat, id, status, changed, raw, first, success, review } = row;
    const item = byId.get(id);
    const pair = pairs.get(key(agent, repeat, id));
    assert.ok(item && pair && arms.includes(arm) && !Object.hasOwn(pair, arm), 'Unmatched or duplicate session.');
    charge(row, study.plan);
    assert.ok([changed, raw, success].every(b => typeof b === 'boolean') && first === success);
    assert.ok(status === 'complete' || (!success && !raw && review === null));
    // A fenced reply never satisfies the bare output contract as received.
    assert.ok(changed ? study.plan.unwrap !== false && canChange(row, item) && !raw : raw === success);
    const flags = writing(item, review, data.reviews);
    if (item.workload === 'writing') {
      if (review !== null) used.add(review);
      assert.equal(success, flags.inRange && flags.rubric);
    } else assert.equal(review, null);
    pair[arm] = { ...row, ...flags };
  }
  assert.equal(used.size, data.reviews.length, 'Unused writing review.');
  return [...pairs.values()];
}

function metrics(pairs, arm, rates) {
  const rows = pairs.map(p => p[arm]);
  const attempts = rows.length;
  const calls = rows.flatMap(r => r.calls);
  const missing = attempts - calls.length;
  const total = key => rows.filter(r => r[key]).length;
  const passes = total('success');
  const tokens = Object.fromEntries(units.map(k => [k, calls.reduce((n, c) => n + c[k], 0)]));
  assert.ok(Object.values(tokens).every(count));
  const price = prices => units.reduce((cost, k) => cost + tokens[k] * prices[k], 0) / 1e6;
  const knownCost = price(rates);
  const fullKnownCost = price({ ...rates, cacheRead: rates.input, cacheWrite: rates.input });
  assert.ok([knownCost, fullKnownCost].every(Number.isFinite));
  const perPass = cost => missing || !passes ? null : cost / passes;
  return {
    attempts, rawPasses: total('raw'), changed: total('changed'),
    recovered: rows.filter(r => !r.raw && r.success).length, regressed: 0,
    first: passes, passes, firstAttemptAccuracy: passes / attempts, eventualSuccess: passes / attempts,
    writingAttempts: pairs.filter(p => p.workload === 'writing').length,
    inRange: total('inRange'), rubric: total('rubric'),
    calls: calls.length, retries: 0, missing, ...tokens, knownCost, fullKnownCost,
    costPerSuccess: perPass(knownCost), fullCostPerSuccess: perPass(fullKnownCost),
  };
}

function saving(before, after) {
  if (!before || after === null) return null;
  const value = 1 - after / before;
  assert.ok(Number.isFinite(value));
  for (const threshold of [0.3, 0.5]) if (Math.abs(value - threshold) < 8 * Number.EPSILON) return threshold;
  return value;
}

function compare(agent, workload, repeat, pairs, rates, cacheMismatch) {
  const baseline = metrics(pairs, 'baseline', rates);
  const optimized = metrics(pairs, 'optimized', rates);
  const only = (arm, key) => pairs.filter(p => p.baseline[key] !== p.optimized[key] && p[arm][key]).length;
  const gained = only('optimized', 'success'), lost = only('baseline', 'success');
  const rawGained = only('optimized', 'raw'), rawLost = only('baseline', 'raw');
  const savings = cacheMismatch ? null : saving(baseline.costPerSuccess, optimized.costPerSuccess);
  const fullSavings = cacheMismatch ? null : saving(baseline.fullCostPerSuccess, optimized.fullCostPerSuccess);
  const inconclusive = savings === null || fullSavings === null;
  const reasons = [];
  if (baseline.missing || optimized.missing) reasons.push('Missing usage leaves a lower bound on spend.');
  if (cacheMismatch) reasons.push('An interrupted call broke matched cache history.');
  if (!baseline.passes || !optimized.passes) reasons.push('An arm has zero successful tasks.');
  if (baseline.costPerSuccess === 0 || baseline.fullCostPerSuccess === 0) reasons.push('Baseline cost is zero.');
  if (lost) reasons.push('A matched first pass was lost.');
  if (savings !== null && savings < 0.3) reasons.push('Discounted savings fell below 30%.');
  if (fullSavings !== null && fullSavings < 0.3) reasons.push('Full-price savings fell below 30%.');
  const meetsTarget = !inconclusive && !reasons.length;
  const meetsStretch = meetsTarget && Math.min(savings, fullSavings) >= 0.5;
  return { agent, workload, repeat, baseline, optimized, gained, lost, firstGained: gained, firstLost: lost,
    rawGained, rawLost, savings, fullSavings, cacheMismatch, inconclusive, meetsTarget, meetsStretch, reasons };
}

function gate(row, groups, dimension) {
  if (groups.some(g => g.inconclusive)) row.inconclusive = true;
  if (dimension === 'repeat' && groups.some(g => g.meetsTarget !== row.meetsTarget)) {
    row.inconclusive = true;
    row.reasons.push('The target decision varies across repeats.');
  }
  if (dimension === 'workload' && groups.some(g => !g.meetsTarget)) {
    row.reasons.push('At least one workload missed the target.');
  }
  row.meetsTarget &&= !row.inconclusive && groups.every(g => g.meetsTarget);
  row.meetsStretch &&= row.meetsTarget && groups.every(g => g.meetsStretch);
}

export function verify(study, data) {
  const pairs = match(study, data);
  const results = [];
  for (const agent of agents) {
    const client = pairs.filter(p => p.agent === agent);
    const interrupted = new Set(client.filter(p => !p.baseline.calls.length || !p.optimized.calls.length)
      .map(p => p.repeat));
    for (const workload of [...workloads, 'all']) {
      const tasks = client.filter(p => workload === 'all' || p.workload === workload);
      for (const repeat of [1, 2, 'all']) {
        const pooled = repeat === 'all';
        const row = compare(agent, workload, repeat, pooled ? tasks : tasks.filter(p => p.repeat === repeat),
          study.plan.rates, pooled ? interrupted.size > 0 : interrupted.has(repeat));
        if (workload === 'all') gate(row, results.filter(r => r.agent === agent && r.repeat === repeat), 'workload');
        if (pooled) gate(row, results.filter(r => r.agent === agent && r.workload === workload), 'repeat');
        results.push(row);
      }
    }
  }
  return results;
}

export async function published() {
  const { protocol } = await import('./run.mjs');
  return verify(await protocol(), JSON.parse(await readText(new URL('evidence.json', import.meta.url))));
}
