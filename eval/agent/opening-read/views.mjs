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
    const knownCost = (input * rates.input + output * rates.output +
      cacheRead * (price === 'full' ? rates.input : rates.cacheRead) +
      cacheWrite * (price === 'full' ? rates.input : rates.cacheWrite)) / 1e6 + sum('extraCost');
    const first = sum('pass'), unknown = sum('unknown');
    return { attempts: rows.length, first, success: first, input, cacheRead, cacheWrite, output, tokens,
      calls: sum('calls'), unknown, hostReads: sum('hostReads'), modelReads: sum('modelReads'),
      firstReceipts: sum('firstReceipts'), executable: sum('executable'), limits: sum('limit'), exits: sum('exit'),
      repairs: count(p => p.workload === 'code'), saved: sum('saved'), visible: sum('visible'),
      delivered: count(p => p.workload === 'code' && p[key].pass),
      knownCost, costPerSuccess: first && !unknown ? knownCost / first : null };
  }
  const a = total(before), b = total(after);
  const savings = a.costPerSuccess && b.costPerSuccess != null ? 1 - b.costPerSuccess / a.costPerSuccess : null;
  const lost = count(p => p[before].pass && !p[after].pass);
  const gained = count(p => p[after].pass && !p[before].pass);
  return { before: a, after: b, lost, gained, savings, interrupted,
    selected: count(p => p.selected), undefinedPrice: savings == null };
}
