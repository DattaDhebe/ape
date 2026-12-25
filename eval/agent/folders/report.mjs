import requests from '../scoped/requests.json' with { type: 'json' };
import { score } from '../score.mjs';

const agents = ['codex', 'claude'];
const workloads = ['code', 'extraction', 'classification', 'writing'];
const arms = ['baseline', 'optimized'];
const units = ['input', 'cacheRead', 'cacheWrite', 'output'];
const ids = new Set(requests.map(t => t.id));
const count = n => Number.isSafeInteger(n) && n >= 0;
const dense = a => Array.isArray(a) && Object.keys(a).length === a.length &&
  Object.keys(a).every((key, i) => key === String(i));

// Each client session is one first attempt, including its internal repair
// turns. An interrupted stream leaves one unknown call plus all earlier fees.
function attempts(rows, plan) {
  if (!dense(rows) || rows.length !== ids.size * agents.length * arms.length * 2) {
    throw new Error('Expected two complete paired repeats for both clients.');
  }
  const seen = new Set();
  return rows.map(({ agent, id, arm, repeat, status, calls, pass }) => {
    if (!agents.includes(agent) || !ids.has(id) || !arms.includes(arm) || ![1, 2].includes(repeat)) {
      throw new Error('Unexpected folder trial.');
    }
    const key = [agent, arm, repeat, id].join('/');
    if (seen.has(key)) throw new Error('Duplicate folder trial.');
    seen.add(key);
    const missing = Number(status === 'unmetered');
    if (!['complete', 'limit', 'exit', 'unmetered'].includes(status) || typeof pass !== 'boolean' ||
        (pass && status !== 'complete') || !dense(calls) || !calls.length && !missing ||
        calls.length + missing > plan.limit) throw new Error('Invalid attempt or charge count.');
    const totals = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };
    for (const c of calls) {
      if (!c || Array.isArray(c) || Object.keys(c).some(k => !units.includes(k) && k !== 'extraCost') ||
          Object.hasOwn(c, 'extraCost') && c.extraCost !== 0 ||
          !units.every(k => Object.hasOwn(c, k) && count(c[k]))) throw new Error('Invalid provider usage.');
      const input = c.input + c.cacheRead + c.cacheWrite;
      if (!input || !c.output || !count(input + c.output) || input + c.output >= plan.context ||
          c.output > plan.output) throw new Error('Invalid token counts.');
      for (const k of units) totals[k] += c[k];
    }
    return { agent, id, arm, repeat, first: pass, success: pass, calls: calls.length,
      missing, ...totals, extraCost: 0 };
  });
}

function metrics(rows, discounted, full) {
  const missing = rows.reduce((n, r) => n + r.missing, 0);
  const { attempts, first, firstAccuracy, eventualAccuracy, input, cacheRead, cacheWrite, output } = discounted;
  return { attempts, passes: first, firstAttemptAccuracy: firstAccuracy, eventualSuccess: eventualAccuracy,
    calls: rows.reduce((n, r) => n + r.calls, 0), missing, input, cacheRead, cacheWrite, output,
    knownCost: discounted.variableCost, fullKnownCost: full.variableCost,
    costPerSuccess: missing ? null : discounted.costPerSuccess,
    fullCostPerSuccess: missing ? null : full.costPerSuccess };
}

function compare(agent, workload, repeat, rows, discounted, full, cacheMismatch) {
  const prior = rows.filter(r => r.arm === 'baseline');
  const next = rows.filter(r => r.arm === 'optimized');
  const baseline = metrics(prior, discounted.baseline, full.baseline);
  const optimized = metrics(next, discounted.optimized, full.optimized);
  const passes = new Set(prior.filter(r => r.first).map(r => r.repeat + '/' + r.id));
  const gained = next.filter(r => r.first && !passes.has(r.repeat + '/' + r.id)).length;
  const lost = next.filter(r => !r.first && passes.has(r.repeat + '/' + r.id)).length;
  const missing = baseline.missing + optimized.missing;
  const savings = missing ? null : discounted.savings;
  const fullSavings = missing ? null : full.savings;
  const inconclusive = cacheMismatch || savings === null || fullSavings === null;
  const reasons = [];
  if (missing) reasons.push('Missing provider usage leaves a lower bound on spend.');
  if (cacheMismatch) reasons.push('An interrupted session broke matched cache history.');
  if (!baseline.passes || !optimized.passes) reasons.push('An arm has zero successful tasks.');
  if (baseline.costPerSuccess === 0 || baseline.fullCostPerSuccess === 0) reasons.push('Baseline cost is zero.');
  if (lost) reasons.push('A matched first pass was lost.');
  if (savings !== null && savings < 0.3) reasons.push('Discounted savings fell below 30%.');
  if (fullSavings !== null && fullSavings < 0.3) reasons.push('Full-price savings fell below 30%.');
  const meetsTarget = !inconclusive && !reasons.length;
  const meetsStretch = meetsTarget && Math.min(savings, fullSavings) >= 0.5 - 8 * Number.EPSILON;
  return { agent, workload, repeat, baseline, optimized, gained, lost, savings, fullSavings,
    cacheMismatch, inconclusive, meetsTarget, meetsStretch, reasons };
}

// Keep arithmetic totals visible. A pooled decision also needs every
// applicable repeat and workload to qualify individually at both prices.
function gate(row, groups, dimension) {
  if (groups.some(g => g.inconclusive)) row.inconclusive = true;
  if (dimension === 'repeat' && groups.some(g => g.meetsTarget !== row.meetsTarget)) {
    row.inconclusive = true;
    row.reasons.push('The target decision varies across repeats.');
  }
  if (!groups.every(g => g.meetsTarget)) {
    row.meetsTarget = false;
    if (dimension === 'workload') row.reasons.push('At least one workload missed the target.');
  }
  row.meetsTarget &&= !row.inconclusive;
  row.meetsStretch &&= row.meetsTarget && groups.every(g => g.meetsStretch);
}

export function summarize(rows, plan) {
  if (plan.uses !== 200 || (plan.repeats !== undefined && plan.repeats !== 2) ||
      ['limit', 'context', 'output'].some(k => plan[k] !== undefined && (!count(plan[k]) || !plan[k])) ||
      (plan.setup !== undefined && arms.some(k => plan.setup?.[k] !== 0))) {
    throw new Error('Expected 200 uses, two repeats and free local setup.');
  }
  const trials = attempts(rows, plan);
  const results = [];
  for (const agent of agents) {
    const client = trials.filter(r => r.agent === agent);
    const interrupted = new Set(client.filter(t => t.missing).map(t => t.repeat));
    for (const workload of [...workloads, 'all']) {
      const tasks = [...ids].filter(id => workload === 'all' || id.startsWith(workload + '-'));
      const group = client.filter(t => tasks.includes(t.id));
      const prices = rates => score({ ids: tasks, rates, repeats: 2, uses: plan.uses,
        setup: { baseline: 0, optimized: 0 } }, group);
      const { rates } = plan;
      const discounted = prices(rates);
      const full = prices({ ...rates, cacheRead: rates.input, cacheWrite: rates.input });
      for (const repeat of [1, 2, 'all']) {
        const pooled = repeat === 'all';
        const band = value => pooled ? value : value.byRepeat[repeat - 1];
        const row = compare(agent, workload, repeat, pooled ? group : group.filter(t => t.repeat === repeat),
          band(discounted), band(full), pooled ? interrupted.size > 0 : interrupted.has(repeat));
        if (workload === 'all') gate(row, results.filter(r => r.agent === agent && r.repeat === repeat), 'workload');
        if (pooled) gate(row, results.filter(r => r.agent === agent && r.workload === workload), 'repeat');
        results.push(row);
      }
    }
  }
  return results;
}
