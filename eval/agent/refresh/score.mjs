// The schedule checks panel coverage separately. Always select routes from the
// local arm so a fallback and its baseline stay together, even on failure.
function pairRows(rows) {
  const key = r => JSON.stringify([r.agent, r.scenario, r.round, r.language, r.id]);
  return Array.from(Map.groupBy(rows, key).values(), group => {
    const baseline = group.find(r => r.arm === 'baseline');
    const local = group.find(r => r.arm === 'local');
    if (group.length !== 2 || !baseline || !local || baseline.workload !== local.workload ||
        baseline.matched !== local.matched || baseline.status === 'local') {
      throw new Error('Expected one matching baseline and local row per task and round.');
    }
    const { agent, scenario, round, language, workload } = baseline;
    const route = local.status === 'local' ? 'direct' : 'fallback';
    return { agent, scenario, round, language, workload, route, baseline, local };
  });
}

// Simulated USD. Input excludes cache reads and writes. Setup costs $0 once
// at 200 uses. Each row is one attempt, with no retry after a failed turn.
function arm(pairs, name) {
  const attempts = pairs.length;
  const rows = pairs.map(pair => pair[name]);
  const sum = field => rows.reduce((total, row) => total + row[field], 0);
  const successes = rows.filter(row => row.pass).length;
  const firstPct = 100 * successes / attempts;
  const accuracy = { attempts, successes, firstPct, eventualPct: firstPct };
  if (rows.some(row => row.status === 'unknown')) {
    return { ...accuracy, input: null, cacheRead: null, cacheWrite: null, output: null, tokens: null, extraCost: null,
      discounted: { cost: null, perSuccess: null }, full: { cost: null, perSuccess: null } };
  }
  const input = sum('input'), cacheRead = sum('cacheRead'), cacheWrite = sum('cacheWrite');
  const output = sum('output'), extraCost = sum('extraCost');
  const tokens = input + cacheRead + cacheWrite + output;
  function price(readRate) {
    const cost = (input + 4 * output + 1.25 * cacheWrite + readRate * cacheRead) / 1e6 + extraCost;
    return { cost, perSuccess: successes ? cost / successes : null };
  }
  return { ...accuracy, input, cacheRead, cacheWrite, output, tokens, extraCost, discounted: price(0.1), full: price(1) };
}

function savings(before, after) {
  return before > 0 && after !== null ? 100 * (before - after) / before : null;
}

function compare(pairs) {
  const baseline = arm(pairs, 'baseline'), local = arm(pairs, 'local');
  const count = predicate => pairs.filter(predicate).length;
  const delta = {
    gained: count(p => !p.baseline.pass && p.local.pass),
    lost: count(p => p.baseline.pass && !p.local.pass),
    unmatched: count(p => !p.local.matched),
    localErrors: count(p => p.route === 'direct' && !p.local.pass),
    accuracyPoints: local.firstPct - baseline.firstPct,
    tokenSavingsPct: savings(baseline.tokens, local.tokens),
    discountedPct: savings(baseline.discounted.perSuccess, local.discounted.perSuccess),
    fullPct: savings(baseline.full.perSuccess, local.full.perSuccess),
    decision: null,
  };
  return { baseline, local, delta };
}

const groupBy = (pairs, field) => Map.groupBy(pairs, p => p[field]);

function decision(pairs, pooled) {
  const rounds = groupBy(pairs, 'round');
  if (pooled.unmatched || !rounds.has(1) || !rounds.has(2)) return 'inconclusive';
  const slices = [pairs, ...rounds.values()];
  const rates = [pooled, ...slices.slice(1).map(group => compare(group).delta)]
    .flatMap(d => [d.discountedPct, d.fullPct]);
  if (rates.includes(null)) return 'inconclusive';
  if (pooled.localErrors) return 'below';
  for (const slice of slices) {
    for (const workload of groupBy(slice, 'workload').values()) {
      if (workload.filter(p => p.local.pass).length < workload.filter(p => p.baseline.pass).length) return 'below';
    }
  }
  // Allow only floating-point noise at the inclusive thresholds.
  const worst = Math.min(...rates) + 1e-12;
  return worst >= 50 ? 'stretch' : worst >= 30 ? 'target' : 'below';
}

export function summarize(rows) {
  const results = [];
  for (const [agent, client] of groupBy(pairRows(rows), 'agent')) {
    for (const [scenario, panel] of groupBy(client, 'scenario')) {
      for (const [workload, tasks] of [['all', panel], ...groupBy(panel, 'workload')]) {
        for (const [route, pairs] of [['all', tasks], ...groupBy(tasks, 'route')]) {
          const add = (group, language, round) => {
            const stats = compare(group);
            if (stats.baseline.tokens === null || stats.local.tokens === null) {
              stats.delta.decision = 'inconclusive';
            } else if (language === 'all' && round === 'all' && route === 'all') {
              stats.delta.decision = decision(group, stats.delta);
            }
            results.push({ agent, scenario, workload, language, round, route, ...stats });
          };
          add(pairs, 'all', 'all');
          for (const [round, group] of groupBy(pairs, 'round')) add(group, 'all', round);
          for (const [language, group] of groupBy(pairs, 'language')) add(group, language, 'all');
        }
      }
    }
  }
  return results;
}
