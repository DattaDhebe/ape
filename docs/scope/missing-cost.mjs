import { metered } from '../row-hook/coverage.mjs';

// The caller validates the club study rows. These are thresholds only.
// Any positive cost for an unmetered filtered call raises the amount
// needed from missing original calls to reach 30% savings per success.
export function missingCosts(rows) {
  const result = [];
  for (const workload of ['all', 'code']) for (const round of [1, 2, 0]) {
    const group = rows.filter(r => r.agent === 'claude' && (!round || r.round === round) &&
      (workload === 'all' || r.workload === workload));
    const before = group.filter(r => r.arm === 'baseline');
    const after = group.filter(r => r.arm === 'optimized');
    const a = metered(before), b = metered(after);
    if (!a.missing || !b.missing) continue;
    const beforePass = before.filter(r => r.passed).length;
    const afterPass = after.filter(r => r.passed).length;
    for (const full of [false, true]) {
      const beforeSpend = full ? a.fullSpend : a.spend;
      const afterSpend = full ? b.fullSpend : b.spend;
      const required = beforePass && afterPass ?
        Math.max(0, afterSpend * beforePass / (0.7 * afterPass) - beforeSpend) : null;
      result.push({
        workload, round, full, beforePass, afterPass, beforeMissing: a.missing, afterMissing: b.missing,
        beforeSpend, afterSpend, required, perMissing: required === null ? null : required / a.missing,
      });
    }
  }
  return result;
}
