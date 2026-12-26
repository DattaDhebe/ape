'use strict';

// Show microdollars consistently when the exact cost is halfway between
// two displayed amounts. The same formatter is used by the report.
function previewMoney(value, missing = 'Undefined') {
  if (value === null) return missing;
  const micros = Math.round((value + Number.EPSILON) * 1e6);
  return '$' + (micros / 1e6).toFixed(6);
}

// Keep the same cost, missing-charge and paired-pass arithmetic as the
// earlier study. Only complete, explicitly recorded target reads count.
function previewStats(data, agent, workload, repeat, cache) {
  const calculate = typeof module === 'object' && module.exports
    ? require('./signal-stat.js').signalStats : signalStats;
  const result = calculate(data, agent, workload, repeat, cache);
  const keys = ['listings', 'previewsSeen', 'timelyPreviews', 'fullReads', 'saves', 'toSave', 'publicOnly'];
  const totals = result.sides.map(() => Object.fromEntries(keys.map(k => [k, 0])));
  for (const row of data.agents[agent].rows) {
    if (repeat && repeat !== row.repeat || workload !== 'all' && row.workload !== workload) continue;
    row.arms.forEach((a, i) => {
      if (!keys.every(k => Number.isSafeInteger(a[k]) && a[k] >= 0) ||
          a.listings > Number(i === 2 && a.start) ||
          a.previewsSeen !== Number(a.listings && a.seen) ||
          a.timelyPreviews !== Number(a.early) || a.timelyPreviews > a.previewsSeen ||
          a.saves !== Number(a.toSave > 0) || a.toSave > a.calls ||
          a.timelyPreviews > a.saves || a.save && !a.saves ||
          a.publicOnly > a.saves || a.publicOnly && (a.working || a.pass) ||
          (row.workload !== 'code' || a.unknown) && keys.some(k => a[k])) {
        throw new Error('Invalid repair activity.');
      }
      for (const k of keys) totals[i][k] += a[k];
    });
  }
  result.sides.forEach((side, index) => Object.assign(side, totals[index]));
  return result;
}

if (typeof module === 'object' && module.exports) module.exports = { previewStats, previewMoney };
