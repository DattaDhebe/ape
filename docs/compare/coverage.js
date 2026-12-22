'use strict';

// Hypothetical upper bound for a local selector under fixed fallback
// outcomes and costs. Selected requests become free and always succeed.
// No raw text, token counters or task IDs are needed.
function coverage(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const { tasks, passed, selected, selectedPassed, spend, selectedSpend, uses, baselineSetup, optimizedSetup } = input;
  const valid = n => Number.isFinite(n) && n >= 0 && n <= 1e9;
  if (![tasks, passed, selected, selectedPassed, uses].every(n => valid(n) && Number.isInteger(n)) ||
      ![spend, selectedSpend, baselineSetup, optimizedSetup].every(valid) ||
      !tasks || !uses || passed > tasks || selected > tasks || selectedPassed > Math.min(passed, selected) ||
      passed - selectedPassed > tasks - selected || selectedSpend > spend ||
      (!selected && selectedSpend !== 0) || (selected === tasks && selectedSpend !== spend)) return null;

  const possiblePasses = passed + selected - selectedPassed;
  const selectedShare = spend ? selectedSpend / spend : null;
  const baseline = spend * uses + baselineSetup * tasks;
  if (!passed || !baseline) return { possiblePasses, selectedShare, bestSavings: null, neededCut: null };

  // Multiply both projected costs by the sample size so setup is counted
  // once over the declared volume, even when that differs from the sample.
  const fallback = (spend - selectedSpend) * uses + optimizedSetup * tasks;
  const budget = baseline * possiblePasses / passed;
  const bestSavings = 1 - fallback / budget;
  const gap = spend * uses + optimizedSetup * tasks - 0.7 * budget;
  const selectedCost = selectedSpend * uses;
  const neededCut = gap <= 0 ? 0 : selectedCost ? gap / selectedCost : null;
  if (!Number.isFinite(bestSavings) || (neededCut !== null && !Number.isFinite(neededCut))) return null;
  const snap = (n, limit) => Math.abs(n - limit) < 8 * Number.EPSILON ? limit : n;
  return { possiblePasses, selectedShare, bestSavings: snap(snap(bestSavings, 0.3), 0.5),
    neededCut: neededCut === null ? null : snap(snap(neededCut, 1), 0) };
}

if (typeof module !== 'undefined') module.exports = coverage;
