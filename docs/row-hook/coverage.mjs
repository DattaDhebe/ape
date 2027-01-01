// Only complete charge records contribute to this subtotal. Never use it
// as a whole-run price when a dispatch has unknown usage.
export function metered(rows) {
  const calls = rows.flatMap(r => r.calls);
  const sum = key => calls.reduce((n, c) => n + c[key], 0);
  const input = sum('input'), read = sum('cacheRead'), write = sum('cacheWrite'), output = sum('output');
  const price = rate => (20 * input + rate * read + 25 * write + 80 * output) / 20e6 + sum('extraCost');
  return {
    input, read, write, output, tokens: input + read + write + output,
    spend: price(2), fullSpend: price(20), measured: calls.length,
    missing: rows.filter(r => r.status === 'unmetered').length,
  };
}

// The verified public rows preserve execution order within each block.
// A restart can affect later workloads even if all their charges are known.
export function interruptions(rows) {
  return rows.flatMap((r, i) => {
    if (r.status !== 'unmetered') return [];
    const next = rows[i + 1];
    const restart = next && ['agent', 'arm', 'round'].every(key => next[key] === r[key]);
    return [{ agent: r.agent, arm: r.arm, round: r.round, id: r.id, resumed: restart ? next.id : null }];
  });
}

export function pairedRestarts(gaps) {
  return gaps.every(g => gaps.some(h => h.arm !== g.arm && g.id === h.id &&
    g.agent === h.agent && g.round === h.round && g.resumed === h.resumed));
}
