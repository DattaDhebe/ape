// The scorer verifies the public grid. Cache comparisons also need the
// original within-block sequence from the frozen transport plan.
const order = [
  'code-en', 'extraction-es', 'classification-fr', 'writing-en',
  'code-es', 'extraction-fr', 'classification-en', 'writing-es',
  'code-fr', 'extraction-en', 'classification-es', 'writing-fr',
];
const groups = ['short', 'after', 'stable', 'cold'];
const count = value => Number.isSafeInteger(value) && value >= 0;
const measured = call => count(call?.input) && count(call?.cacheRead);

function uninterrupted(block, schedule) {
  // A skipped opening changes which guide the next request follows.
  return block.length === schedule.length && block[0].calls[0]?.cacheRead === 0 &&
    block.every((row, i) => row.id === schedule[i] && row.status !== 'unmetered' && measured(row.calls[0]));
}

// Return first-call token sums. A later failure does not erase a measured
// opening. A restart in either arm invalidates the whole paired cache block.
export function cacheAudit(rows, ids) {
  const short = new Set(ids);
  if (short.size !== 4 || [...short].some(id => !order.includes(id)) ||
      order.some((id, i) => short.has(id) && (!i || i === order.length - 1 || short.has(order[i - 1])))) {
    throw Error('Expected four isolated short requests in the transport schedule.');
  }
  const result = [];
  for (const agent of ['codex', 'claude']) {
    const totals = new Map();
    for (const round of [1, 2, 0]) for (const group of groups) {
      const bin = { agent, round, group, attempts: 0, excluded: 0,
        ruleFresh: 0, ruleRead: 0, selectedFresh: 0, selectedRead: 0 };
      totals.set(round + group, bin);
      result.push(bin);
    }
    for (const round of [1, 2]) {
      const schedule = round === 1 ? order : [...order].reverse();
      const block = arm => rows.filter(r => r.agent === agent && r.round === round && r.arm === arm);
      const rule = block('scoped'), selected = block('optimized');
      const paired = uninterrupted(rule, schedule) && uninterrupted(selected, schedule);
      for (const [i, id] of schedule.entries()) {
        const group = !i ? 'cold' : short.has(id) ? 'short' : short.has(schedule[i - 1]) ? 'after' : 'stable';
        const a = rule[i]?.calls[0], b = selected[i]?.calls[0];
        for (const key of [round, 0]) {
          const bin = totals.get(key + group);
          if (!paired || !rule[i].matched || !selected[i].matched) {
            bin.excluded++;
            continue;
          }
          bin.attempts++;
          bin.ruleFresh += a.input;
          bin.ruleRead += a.cacheRead;
          bin.selectedFresh += b.input;
          bin.selectedRead += b.cacheRead;
        }
      }
    }
  }
  return result;
}
