// Shared by the offline report and the browser. The frozen study has no
// provider fee for setup, local tools or the host decision. Each independent
// session has one attempt. Calls inside it include every internal correction.
export function comparison(data, { agent, before = 'baseline', after = 'optimized',
  workload, language, repeat, price = 'observed' }) {
  const arms = ['baseline', 'counts', 'optimized'];
  if (!arms.includes(before) || !arms.includes(after) || before === after ||
      !['observed', 'full'].includes(price)) throw Error('Unknown comparison.');
  const pairs = data.pairs.filter(p => p.agent === agent &&
    (workload == null || p.workload === workload) && (language == null || p.language === language) &&
    (repeat == null || p.repeat === repeat));
  if (!pairs.length) throw Error('No matched trials.');
  const count = fn => pairs.filter(fn).length;
  const rounds = new Set(pairs.map(p => p.repeat));
  // Interruptions also change the subsequent prefix cache of other tasks in
  // this arm and round. Preserve their measured prices but flag the comparison.
  const interrupted = data.pairs.some(p => p.agent === agent && rounds.has(p.repeat) &&
    (p[before].unknown || p[after].unknown));
  const rates = data.rates;
  function total(key) {
    const rows = pairs.map(p => p[key]);
    const sum = field => rows.reduce((n, r) => n + Number(r[field]), 0);
    const input = sum('input'), cacheRead = sum('cacheRead'), cacheWrite = sum('cacheWrite');
    const output = sum('output'), tokens = input + cacheRead + cacheWrite + output;
    const knownCost = (input * rates.input +
      cacheRead * (price === 'full' ? rates.input : rates.cacheRead) +
      cacheWrite * (price === 'full' ? rates.input : rates.cacheWrite) +
      output * rates.output) / 1e6 + sum('extraCost');
    const first = sum('pass'), unknown = sum('unknown');
    return { attempts: rows.length, first, success: first, input, cacheRead, cacheWrite, output, tokens,
      calls: sum('calls'), unknown, modelReads: sum('modelReads'), checks: sum('checks'),
      extraSuites: sum('extraSuites'), receivedChecks: sum('receivedChecks'), reportBytes: sum('reportBytes'),
      executable: sum('executable'), limits: sum('limit'), exits: sum('exit'),
      repairs: count(p => p.workload === 'code'), saved: sum('saved'), visible: sum('visible'),
      delivered: count(p => p.workload === 'code' && p[key].pass),
      knownCost, costPerSuccess: first && !unknown ? knownCost / first : null };
  }
  const a = total(before), b = total(after);
  let savings = a.costPerSuccess && b.costPerSuccess != null ? 1 - b.costPerSuccess / a.costPerSuccess : null;
  if (savings != null && Math.abs(savings - 0.3) < 8 * Number.EPSILON) savings = 0.3;
  const lost = count(p => p[before].pass && !p[after].pass);
  const gained = count(p => p[after].pass && !p[before].pass);
  // Keep the scorer's workload decision, including inconsistency between
  // repeats. For exploratory slices also flag a missing or split round.
  let inconclusive = interrupted || savings == null;
  if (!inconclusive && repeat == null) {
    if (workload && !language) {
      inconclusive = data.inconclusive.some(([a, b, c, p, w]) =>
        a === agent && b === before && c === after && p === price && w === workload);
    } else {
      const target = savings >= 0.3 && !lost && b.executable >= a.executable;
      inconclusive = [...rounds].some(round => {
        const v = comparison(data, { agent, before, after, language, workload, repeat: round, price });
        return v.inconclusive || target !== (v.savings >= 0.3 && !v.lost && v.after.executable >= v.before.executable);
      });
    }
  }
  return { before: a, after: b, lost, gained, savings, interrupted, inconclusive };
}
