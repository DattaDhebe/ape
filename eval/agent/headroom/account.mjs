import { metered } from '../../../docs/row-hook/coverage.mjs';

// The caller verifies the schedule. All spend and token columns below are
// measured subtotals. Only the unit prices include the setup allocation.
export function summaries(rows) {
  const result = [];
  for (const agent of ['codex', 'claude']) {
    const client = rows.filter(r => r.agent === agent);
    const learning = client.filter(r => r.arm === 'learn');
    const cost = metered(learning);
    for (const arm of ['learn', 'baseline', 'adaptive']) {
      const phase = client.filter(r => r.arm === arm);
      if (!phase.length) continue;
      for (const round of [1, 2, 0]) {
        const group = round ? phase.filter(r => r.round === round) : phase;
        const attempts = group.length;
        const failed = group.filter(r => !r.passed);
        const passed = attempts - failed.length;
        const active = group.filter(r => r.active).length;
        const { measured, missing, tokens, spend, fullSpend } = metered(group);
        const { spend: failedSpend, fullSpend: failedFullSpend } = metered(failed);

        // Both learning rounds train the same client. Amortize once across
        // 200 uses, including attempts where the policy kept the original cap.
        const allocate = value => arm !== 'adaptive' ? 0 :
          !learning.length || cost.missing ? null : value * attempts / 200;
        const setup = allocate(cost.spend), fullSetup = allocate(cost.fullSpend);
        const price = (value, share) => !passed || missing || share === null ? null : (value + share) / passed;
        result.push({ agent, arm, round, attempts, passed, active, measured, missing, tokens, spend, fullSpend,
          unit: price(spend, setup), fullUnit: price(fullSpend, fullSetup), setup, fullSetup,
          failedSpend, failedFullSpend });
      }
    }
  }
  return result;
}
