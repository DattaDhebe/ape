'use strict';

// One record per matched project and repeat. Compute costs from disjoint
// token counts. Every price is an estimate, including the failed attempts.
function signalStats(data, agent, workload, repeat, cache) {
  const { rates, agents } = data;
  if (!['codex', 'claude'].includes(agent) || !['all', 'code', 'extraction', 'classification', 'writing'].includes(workload) ||
      ![0, 1, 2].includes(repeat) || !['observed', 'cold'].includes(cache)) throw new Error('Invalid comparison');
  const { rows, uncertain, qualified } = agents[agent];
  const fields = ['calls', 'manual', 'input', 'cacheRead', 'cacheWrite', 'output'];
  const flags = ['pass', 'unknown', 'working', 'consulted', 'start', 'seen', 'early', 'required', 'save',
    'savedSeen', 'strict', 'after'];
  if (!Array.isArray(rows) || rows.length !== 36 || typeof qualified !== 'boolean' ||
      !Array.from(rows).every((r, i) => r?.number === (i % 18) + 1 && r.repeat === 1 + Math.floor(i / 18) &&
        r.workload === (r.number <= 6 ? 'code' : r.number <= 10 ? 'extraction' :
          r.number <= 14 ? 'classification' : 'writing') &&
        Array.isArray(r.arms) && r.arms.length === 3 && Array.from(r.arms).every((a, n) =>
          a && fields.every(k => Number.isSafeInteger(a[k]) && a[k] >= 0) &&
          flags.every(k => typeof a[k] === 'boolean') && a.calls <= 8 && (a.unknown ? !a.pass : a.calls > 0) &&
          (!a.seen || a.start) && (!a.early || n === 2 && a.seen) &&
          (!a.strict || a.pass) && (!a.savedSeen || a.save) && (!a.required || a.seen && r.number % 2 === 1) &&
          (!a.start && !a.save || n !== 0 && r.workload === 'code'))) ||
      rates.input !== 1 || rates.output !== 4 || rates.cacheRead !== 0.1 || rates.cacheWrite !== 1.25) {
    throw new Error('Expected a complete three-way study');
  }
  const round = rows.filter(t => !repeat || t.repeat === repeat);
  const tasks = round.filter(t => workload === 'all' || t.workload === workload);
  const weights = cache === 'observed' ? rates : { ...rates, cacheRead: rates.input, cacheWrite: rates.input };
  const sides = [0, 1, 2].map(side => {
    const trials = tasks.map(t => t.arms[side]);
    const count = fn => trials.filter(fn).length;
    const sum = key => trials.reduce((n, row) => n + row[key], 0);
    const attempts = trials.length;
    const first = count(t => t.pass);
    const unknownCalls = count(t => t.unknown);
    const input = sum('input'), output = sum('output'), cacheRead = sum('cacheRead'), cacheWrite = sum('cacheWrite');
    const variableCost = (input * weights.input + cacheRead * weights.cacheRead +
      cacheWrite * weights.cacheWrite + output * weights.output) / 1e6;
    const costPerSuccess = first && !unknownCalls ? variableCost / first : null;
    const executable = count(t => t.working);
    // Secondary diagnostic on repair sessions only, independent of whether
    // the model received the required reports before and after editing.
    const costPerWorkingFile = workload === 'code' && executable && !unknownCalls ? variableCost / executable : null;
    return { attempts, first, input, output, cacheRead, cacheWrite, calls: sum('calls'), unknownCalls,
      variableCost, costPerSuccess, costPerWorkingFile, manual: sum('manual'), executable,
      attached: count(t => t.start), seen: count(t => t.seen), savedChecks: count(t => t.save),
      requestedEarly: count(t => t.required), savedSeen: count(t => t.savedSeen),
      strict: count(t => t.strict), manualCredit: count(t => t.working && t.strict),
      beforeEdit: count(t => t.early), after: count(t => t.after), consulted: count(t => t.consulted) };
  });
  const pairs = [[0, 1], [0, 2], [1, 2]];
  const changes = (a, b) => tasks.filter(t => t.arms[a].pass && !t.arms[b].pass).length;
  const savings = pairs.map(([a, b]) => {
    const x = sides[a].costPerSuccess, y = sides[b].costPerSuccess;
    return x && y !== null ? 1 - y / x : null;
  });
  const broken = round.some(t => t.arms.some(a => a.unknown));
  const unclear = workload === 'all' ? [false, false] : uncertain[cache][workload][repeat];
  if (!Array.isArray(unclear) || unclear.length !== 2 || !unclear.every(x => typeof x === 'boolean')) {
    throw new Error('Expected comparison flags');
  }
  const flagged = savings.map((value, i) => broken || value === null ||
    (i === 2 ? unclear.some(Boolean) : unclear[i]));
  return { sides, lost: pairs.map(([a, b]) => changes(a, b)), gained: pairs.map(([a, b]) => changes(b, a)),
    savings, flagged, inconclusive: flagged.some(Boolean), agentQualified: qualified };
}

if (typeof module === 'object' && module.exports) module.exports = { signalStats };
