import assert from 'node:assert/strict';
import { verify } from './score.mjs';

const agents = ['codex', 'claude'];
const languages = ['en', 'es', 'fr'];
const workloads = ['code', 'extraction', 'classification', 'writing', 'all'];
const arms = ['stock', 'repeat', 'feedback'];

function charges(calls, rates) {
  const sum = key => calls.reduce((n, c) => n + c[key], 0);
  const input = sum('input'), output = sum('output'), cacheRead = sum('cacheRead');
  const cacheWrite = sum('cacheWrite'), extraCost = sum('extraCost');
  const tokens = input + output + cacheRead + cacheWrite;
  const price = (read, write) => (input * rates.input + output * rates.output +
    cacheRead * read + cacheWrite * write) / 1e6 + extraCost;
  return { input, output, cacheRead, cacheWrite, extraCost, tokens,
    spend: price(rates.cacheRead, rates.cacheWrite), fullSpend: price(rates.input, rates.input) };
}

function totals(trials, rates) {
  const count = fn => trials.filter(fn).length;
  const success = count(c => c.at(-1).pass);
  // The retry subtotal is already included in the cost of all attempts.
  const all = charges(trials.flat(), rates);
  const retry = charges(trials.flatMap(c => c.slice(1)), rates);
  return {
    n: trials.length, first: count(c => c[0].pass), success, copies: count(c => c[0].echo),
    retries: count(c => c.length === 2), recovered: count(c => !c[0].pass && c[1]?.pass),
    lostToRetry: count(c => c[0].pass && c[1]?.pass === false), repeatEcho: count(c => c[1]?.echo),
    ...all, costPerSuccess: success ? all.spend / success : null,
    fullCostPerSuccess: success ? all.fullSpend / success : null,
    retryTokens: retry.tokens, retrySpend: retry.spend,
  };
}

function saving(before, after) {
  if (!before || after === null) return null;
  const ratio = 1 - after / before;
  return Math.abs(ratio - 0.3) < 8 * Number.EPSILON ? 0.3 : ratio;
}

function groupReport(group, rates) {
  const totalsByArm = Object.fromEntries(arms.map(arm => [arm, totals(group.map(t => t[arm]), rates)]));
  function compare(before, after) {
    const a = totalsByArm[before], b = totalsByArm[after];
    const wins = (x, y, i) => group.filter(t => t[x].at(i).pass && !t[y].at(i).pass).length;
    return {
      gained: wins(after, before, 0), lost: wins(before, after, 0),
      eventualGained: wins(after, before, -1), eventualLost: wins(before, after, -1),
      savings: saving(a.costPerSuccess, b.costPerSuccess),
      fullSavings: saving(a.fullCostPerSuccess, b.fullCostPerSuccess),
    };
  }
  return { arms: totalsByArm, comparisons: {
    repeatVsStock: compare('stock', 'repeat'), feedbackVsStock: compare('stock', 'feedback'),
    feedbackVsRepeat: compare('repeat', 'feedback'),
  } };
}

function qualifies({ arms, comparisons }) {
  return arms.feedback.retries > 0 && arms.repeat.retries > 0 && !arms.feedback.lostToRetry &&
    [comparisons.feedbackVsStock, comparisons.feedbackVsRepeat].every(c =>
      !c.lost && !c.eventualLost && c.savings >= 0.3 && c.fullSavings >= 0.3);
}

export function summarize(study, data) {
  const matched = new Map();
  const items = new Map(study.items.map(item => [item.id, item]));
  for (const { agent, arm, repeat, id, calls } of verify(study, data)) {
    const key = [agent, repeat, id].join('/');
    const { workload, language } = items.get(id);
    assert.ok(languages.includes(language));
    if (!matched.has(key)) matched.set(key, { agent, round: repeat, workload, language });
    matched.get(key)[arm] = calls;
  }
  const trials = [...matched.values()];
  const results = [], qualified = {};
  for (const agent of agents) {
    for (const workload of workloads) for (const language of ['all', ...languages]) for (const round of [1, 2, 'all']) {
      const group = trials.filter(t => t.agent === agent && (workload === 'all' || workload === t.workload) &&
        (language === 'all' || language === t.language) && (round === 'all' || round === t.round));
      results.push({ agent, workload, language, round, ...groupReport(group, study.plan.rates) });
    }
    const code = results.filter(r => r.agent === agent && r.workload === 'code' && r.language === 'all');
    qualified[agent] = study.screen.wrong === 0 && study.screen.falseSelections === 0 && code.every(qualifies);
  }
  return { results, qualified };
}
