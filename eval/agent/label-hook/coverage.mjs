import { singleLabel } from '../../../profiles/label-hook.mjs';

// Pair by request and repetition. The original setup never fires, so
// determine membership from its partner before comparing whole blocks.
export function silentCost({ plan }, trials, { agent, language, repeat, price }) {
  const group = trials.filter(t => t.agent === agent &&
    (language === 'all' || t.language === language) && (!repeat || repeat === t.repeat));
  const key = t => t.id + '/' + t.repeat;
  const ids = new Set(group.filter(t => t.arm === 'optimized' && !t.selected).map(key));
  const silent = group.filter(t => ids.has(key(t)));
  const { input, output, cacheRead, cacheWrite } = plan.rates;
  function total(arm) {
    const rows = silent.filter(t => t.arm === arm);
    if (rows.length !== ids.size || rows.some(t => t.status === 'unmetered')) return null;
    return rows.reduce((n, t) => n + t.extraCost + (input * t.input + output * t.output +
      (price === 'full' ? input : cacheRead) * t.cacheRead +
      (price === 'full' ? input : cacheWrite) * t.cacheWrite) / 1e6, 0);
  }
  return { pairs: ids.size, before: total('baseline'), after: total('optimized') };
}

// Counterfactual diagnostic only. Hold every unchanged outcome and all
// baseline usage fixed. How far could fixing every selected miss go?
export function coverage(study, trials) {
  const selected = new Set(study.items.filter(t => singleLabel(t.request)).map(t => t.id));
  return Object.keys(study.plan.agents).map(agent => {
    const group = trials.filter(t => t.agent === agent);
    const originals = group.filter(t => t.arm === 'baseline');
    const key = t => t.id + '/' + t.repeat;
    const after = new Map(group.filter(t => t.arm === 'optimized').map(t => [key(t), t.first]));
    const count = f => originals.filter(f).length;
    const matched = on => {
      const subset = t => selected.has(t.id) === on;
      return { attempts: count(subset), first: count(t => subset(t) && t.first),
        withHook: count(t => subset(t) && after.get(key(t))),
        lost: count(t => subset(t) && t.first && !after.get(key(t))),
        gained: count(t => subset(t) && !t.first && after.get(key(t))) };
    };
    const active = matched(true), silent = matched(false);
    const correct = active.first + silent.first;
    const recoverable = active.attempts - active.first;
    const base = originals.filter(t => !t.first);
    const wrapped = base.filter(t => t.grade === 'wrappedCorrect').length;
    const unchangedSpend = correct && !originals.some(t => t.status === 'unmetered') ?
      recoverable / (correct + recoverable) : null;
    return { agent, active, silent, correct, recoverable, unchangedSpend, wrapped };
  });
}
