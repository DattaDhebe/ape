const agents = ['codex', 'claude'];
const arms = ['baseline', 'optimized'];
const sizes = { code: 2, extraction: 2, classification: 2, writing: 12 };
const units = ['input', 'cacheRead', 'cacheWrite', 'output'];
const count = n => Number.isSafeInteger(n) && n >= 0;
const dense = a => Array.isArray(a) && Object.keys(a).length === a.length &&
  Object.keys(a).every((key, i) => key === String(i));

function checkPlan(plan, items) {
  if (plan.uses !== 200 || (plan.repeats !== undefined && plan.repeats !== 2) ||
      ['context', 'output'].some(k => plan[k] !== undefined && (!count(plan[k]) || !plan[k])) ||
      (plan.setup !== undefined && arms.some(k => plan.setup?.[k] !== 0)) ||
      units.some(k => !Number.isFinite(plan.rates?.[k]) || plan.rates[k] < 0)) {
    throw new Error('Expected two repeats, 200 uses, free setup and valid token prices.');
  }
  if (!dense(items) || items.length !== 18 || items.some(t => typeof t?.id !== 'string' || !t.id.trim()) ||
      new Set(items.map(t => t.id)).size !== items.length ||
      Object.entries(sizes).some(([name, n]) => items.filter(t => t.workload === name).length !== n)) {
    throw new Error('Invalid task inventory.');
  }
}

// One interrupted call has no verified counters. Preserve all known usage
// before it, including the draft that prompted a failed second call.
function attempt({ arm, calls, status, first, success }, plan) {
  const missing = Number(status === 'unmetered');
  if (!dense(calls) || !['complete', 'exit', 'limit', 'unmetered'].includes(status) ||
      typeof first !== 'boolean' || typeof success !== 'boolean' ||
      (success && status !== 'complete') || (!calls.length && (!missing || first)) ||
      calls.length + missing > (arm === 'baseline' ? 1 : 2) ||
      (!first && success && calls.length < 2)) throw new Error('Invalid delivery or retry count.');
  const result = { first, success, calls: calls.length, missing, input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };
  for (const c of calls) {
    if (!c || Array.isArray(c) || Object.keys(c).length !== units.length + 1 ||
        !Object.hasOwn(c, 'extraCost') || c.extraCost !== 0 ||
        !units.every(k => Object.hasOwn(c, k) && count(c[k]))) throw new Error('Invalid provider charge.');
    const input = c.input + c.cacheRead + c.cacheWrite;
    if (!input || !c.output || !count(input + c.output) || input + c.output >= plan.context ||
        c.output > plan.output) throw new Error('Invalid token counts.');
    for (const k of units) result[k] += c[k];
  }
  return result;
}

function match(rows, plan, items) {
  const pairs = new Map();
  const key = (agent, repeat, id) => JSON.stringify([agent, repeat, id]);
  for (const agent of agents) for (const repeat of [1, 2]) for (const { id, workload } of items) {
    pairs.set(key(agent, repeat, id), { agent, repeat, workload });
  }
  if (!dense(rows) || rows.length !== pairs.size * 2) throw new Error('Expected 144 sessions.');
  for (const row of rows) {
    const { agent, repeat, id, arm } = row;
    const pair = pairs.get(key(agent, repeat, id));
    if (!pair || !arms.includes(arm) || Object.hasOwn(pair, arm)) throw new Error('Unmatched or duplicate session.');
    pair[arm] = attempt(row, plan);
  }
  return [...pairs.values()];
}

function metrics(pairs, arm, rates) {
  const rows = pairs.map(pair => pair[arm]);
  const sum = key => rows.reduce((n, r) => n + Number(r[key]), 0);
  const attempts = rows.length;
  const first = sum('first');
  const passes = sum('success');
  const missing = sum('missing');
  const tokens = Object.fromEntries(units.map(k => [k, sum(k)]));
  if (!Object.values(tokens).every(count)) throw new Error('Token totals exceed the safe integer range.');
  const price = prices => units.reduce((cost, k) => cost + tokens[k] * prices[k], 0) / 1e6;
  const knownCost = price(rates);
  const fullKnownCost = price({ ...rates, cacheRead: rates.input, cacheWrite: rates.input });
  if (![knownCost, fullKnownCost].every(Number.isFinite)) throw new Error('Cost overflow.');
  // Local setup has no fee at the declared 200 uses. A retry contributes
  // both charges to the numerator but only one task to the denominator.
  const perPass = cost => missing || !passes ? null : cost / passes;
  return { attempts, first, passes, firstAttemptAccuracy: first / attempts, eventualSuccess: passes / attempts,
    recovered: rows.filter(r => !r.first && r.success).length,
    regressed: rows.filter(r => r.first && !r.success).length,
    retries: rows.filter(r => r.calls + r.missing === 2).length,
    calls: sum('calls'), missing, ...tokens, knownCost, fullKnownCost,
    costPerSuccess: perPass(knownCost), fullCostPerSuccess: perPass(fullKnownCost) };
}

function saving(before, after) {
  if (!before || after === null) return null;
  const value = 1 - after / before;
  if (!Number.isFinite(value)) throw new Error('Savings overflow.');
  for (const threshold of [0.3, 0.5]) if (Math.abs(value - threshold) < 8 * Number.EPSILON) return threshold;
  return value;
}

function compare(agent, workload, repeat, pairs, rates, cacheMismatch) {
  const baseline = metrics(pairs, 'baseline', rates);
  const optimized = metrics(pairs, 'optimized', rates);
  const only = (arm, key) => pairs.filter(p => p.baseline[key] !== p.optimized[key] && p[arm][key]).length;
  const gained = only('optimized', 'success'), lost = only('baseline', 'success');
  const firstGained = only('optimized', 'first'), firstLost = only('baseline', 'first');
  const savings = saving(baseline.costPerSuccess, optimized.costPerSuccess);
  const fullSavings = saving(baseline.fullCostPerSuccess, optimized.fullCostPerSuccess);
  const inconclusive = cacheMismatch || savings === null || fullSavings === null;
  const reasons = [];
  if (baseline.missing || optimized.missing) reasons.push('Missing provider usage leaves a lower bound on spend.');
  if (cacheMismatch) reasons.push('An interrupted session broke matched cache history.');
  if (!baseline.passes || !optimized.passes) reasons.push('An arm has zero successful tasks.');
  if (baseline.costPerSuccess === 0 || baseline.fullCostPerSuccess === 0) reasons.push('Baseline cost is zero.');
  if (firstLost) reasons.push('A matched first pass was lost.');
  if (lost) reasons.push('A matched eventual pass was lost.');
  if (baseline.regressed || optimized.regressed) reasons.push('A correct first draft failed at delivery.');
  if (savings !== null && savings < 0.3) reasons.push('Discounted savings fell below 30%.');
  if (fullSavings !== null && fullSavings < 0.3) reasons.push('Full-price savings fell below 30%.');
  const meetsTarget = !inconclusive && !reasons.length;
  const meetsStretch = meetsTarget && Math.min(savings, fullSavings) >= 0.5;
  return { agent, workload, repeat, baseline, optimized, gained, lost, firstGained, firstLost,
    savings, fullSavings, cacheMismatch, inconclusive, meetsTarget, meetsStretch, reasons };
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

export function summarize(rows, plan, items) {
  checkPlan(plan, items);
  const pairs = match(rows, plan, items);
  const results = [];
  for (const agent of agents) {
    const client = pairs.filter(p => p.agent === agent);
    const interrupted = new Set(client.filter(p => p.baseline.missing || p.optimized.missing).map(p => p.repeat));
    for (const workload of [...Object.keys(sizes), 'all']) {
      const tasks = client.filter(p => workload === 'all' || p.workload === workload);
      for (const repeat of [1, 2, 'all']) {
        const pooled = repeat === 'all';
        const row = compare(agent, workload, repeat, pooled ? tasks : tasks.filter(p => p.repeat === repeat),
          plan.rates, pooled ? interrupted.size > 0 : interrupted.has(repeat));
        if (workload === 'all') gate(row, results.filter(r => r.agent === agent && r.repeat === repeat), 'workload');
        if (pooled) gate(row, results.filter(r => r.agent === agent && r.workload === workload), 'repeat');
        results.push(row);
      }
    }
  }
  return results;
}
