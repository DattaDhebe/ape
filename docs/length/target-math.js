// Share the same token arithmetic with the existing matched-pairs report.
(function (root, math) {
  'use strict';

  function compare(data, { agent, base = 'short', arm = 'target', repeat = 0, price = 'discount', workload = 'writing' }) {
    const tasks = data.tasks;
    const workloads = {};
    for (const [id, t] of Object.entries(tasks)) {
      if (workload === 'bounded') workloads[id] = t.lo ? 'bounded' : t.workload;
      else if (workload === 'selected') workloads[id] = t.selected ? 'selected' : t.workload;
      else workloads[id] = t.workload;
    }
    const result = math.compare({ ...data, workloads }, { agent, base, arm, repeat, price, workload });
    function lengths(name) {
      const counts = { bounded: 0, inRange: 0, short: 0, long: 0, missing: 0, withinAndCorrect: 0,
        writing: 0, criteriaMet: 0, selected: 0 };
      for (const b of data.blocks) {
        if (b.arm !== name || b.agent !== agent || (repeat && b.repeat !== repeat)) continue;
        for (const { id, words, rubric, pass } of b.trials) {
          const t = tasks[id];
          if ((workload !== 'all' && workloads[id] !== workload) || t.workload !== 'writing') continue;
          counts.writing++;
          if (rubric) counts.criteriaMet++;
          if (t.selected) counts.selected++;
          if (!t.lo) continue;
          counts.bounded++;
          if (pass) counts.withinAndCorrect++;
          if (words === null) counts.missing++;
          else if (words < t.lo) counts.short++;
          else if (words > t.hi) counts.long++;
          else counts.inRange++;
        }
      }
      return counts;
    }
    return { ...result, base: { ...result.base, ...lengths(base) }, arm: { ...result.arm, ...lengths(arm) } };
  }

  if (typeof module === 'object' && module.exports) module.exports = { compare };
  else root.TargetMath = { compare };
})(globalThis, typeof module === 'object' && module.exports ? require('../repeat/math.js') : globalThis.RepeatMath);
