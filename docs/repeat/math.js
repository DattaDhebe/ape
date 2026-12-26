// Identical arithmetic for the static page and offline report. Compare
// delivery positions within a block, never the task ID alone (duplicates).
(function (root) {
  'use strict';

  function total(rows, rates, full) {
    let hundredths = 0, extra = 0;
    const counts = { attempts: rows.length, passed: 0, calls: 0, unmetered: 0,
      replayed: 0, wrongReplays: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
    for (const row of rows) {
      if (row.pass) counts.passed++;
      if (row.status === 'reused') {
        counts.replayed++;
        if (!row.pass) counts.wrongReplays++;
        continue;
      }
      counts.calls++;
      if (row.status === 'unmetered') {
        counts.unmetered++;
        continue;
      }
      for (const key of ['input', 'output', 'cacheRead', 'cacheWrite']) {
        counts[key] += row.usage[key];
        const rate = full && key.startsWith('cache') ? rates.input : rates[key];
        hundredths += row.usage[key] * Math.round(rate * 100);
      }
      extra += row.usage.extraCost;
    }
    // The frozen rates have at most two decimals per million tokens.
    // No setup or tool charge. An unmetered call is never priced at zero.
    const cost = counts.unmetered ? null : hundredths / 1e8 + extra;
    return { ...counts, cost, perSuccess: cost === null || !counts.passed ? null : cost / counts.passed };
  }

  function compare(data, { agent, workload = 'all', repeat = 0, part = 'all', price = 'discount',
    base = 'original', arm = 'reuse' }) {
    if (!['full', 'discount'].includes(price) || !['all', 'first', 'duplicates'].includes(part) ||
        ![0, 1, 2].includes(repeat)) throw new Error('Invalid comparison.');
    const left = [], right = [];
    let gained = 0, lost = 0;
    const blocks = data.blocks.filter(b => b.agent === agent && (!repeat || b.repeat === repeat));
    for (const n of repeat ? [repeat] : [1, 2]) {
      function select(name) {
        const chosen = blocks.filter(b => b.repeat === n && b.arm === name);
        if (chosen.length !== 1) throw new Error('Missing or duplicate block.');
        return chosen[0].trials;
      }
      const before = select(base), after = select(arm);
      if (before.length !== after.length) throw new Error('Unpaired data.');
      const seen = new Set();
      for (const [i, a] of before.entries()) {
        const b = after[i];
        if (a.id !== b.id) throw new Error('Unpaired delivery.');
        const group = seen.has(a.id) ? 'duplicates' : 'first';
        seen.add(a.id);
        if ((part !== 'all' && group !== part) ||
            (workload !== 'all' && data.workloads[a.id] !== workload)) continue;
        left.push(a);
        right.push(b);
        if (!a.pass && b.pass) gained++;
        if (a.pass && !b.pass) lost++;
      }
    }
    if (!left.length) throw new Error('No matching deliveries.');
    const a = total(left, data.rates, price === 'full');
    const b = total(right, data.rates, price === 'full');
    const savings = !a.perSuccess || b.perSuccess === null ? null : 1 - b.perSuccess / a.perSuccess;
    return { base: a, arm: b, gained, lost, savings };
  }

  if (typeof module === 'object' && module.exports) module.exports = { compare };
  else root.RepeatMath = { compare };
})(globalThis);
