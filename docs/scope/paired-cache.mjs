const groups = ['short', 'after', 'stable', 'cold'];
const count = n => Number.isSafeInteger(n) && n >= 0;
const measured = call => count(call?.input) && count(call?.cacheRead);

// The public scorer validates the grid. Cache history also depends on
// the original execution order, including skipped or interrupted sessions.
function uninterrupted(block, schedule) {
  return block.length === schedule.length && block[0].calls?.[0]?.cacheRead === 0 &&
    block.every((row, i) => row.id === schedule[i] && row.status !== 'unmetered' &&
      Array.isArray(row.calls) && row.calls.length && row.calls.every(measured));
}

export function cacheAudit(rows, order) {
  if (!Array.isArray(order) || !order.length || new Set(order).size !== order.length ||
      order.some(id => typeof id !== 'string' || !id)) throw Error('Invalid task order.');
  const result = [];
  for (const agent of ['codex', 'claude']) {
    const totals = new Map();
    for (const round of [1, 2, 0]) for (const group of groups) {
      const bin = { agent, round, group, attempts: 0, excluded: 0,
        originalFresh: 0, originalRead: 0, optimizedFresh: 0, optimizedRead: 0 };
      totals.set(round + group, bin);
      result.push(bin);
    }
    for (const round of [1, 2]) {
      const schedule = round === 1 ? order : order.toReversed();
      const block = arm => rows.filter(r => r.agent === agent && r.round === round && r.arm === arm);
      const original = block('baseline'), optimized = block('optimized');
      const paired = uninterrupted(original, schedule) && uninterrupted(optimized, schedule);
      // A run of shortened openings can start cold. Only the first full
      // request immediately following that run belongs to the "after" group.
      for (const i of schedule.keys()) {
        const a = original[i], b = optimized[i];
        const group = b?.active ? 'short' : !i ? 'cold' : optimized[i - 1]?.active ? 'after' : 'stable';
        for (const key of [round, 0]) {
          const bin = totals.get(key + group);
          if (!paired || !a.matched || !b.matched) {
            bin.excluded++;
            continue;
          }
          bin.attempts++;
          bin.originalFresh += a.calls[0].input;
          bin.originalRead += a.calls[0].cacheRead;
          bin.optimizedFresh += b.calls[0].input;
          bin.optimizedRead += b.calls[0].cacheRead;
        }
      }
    }
  }
  return result;
}
