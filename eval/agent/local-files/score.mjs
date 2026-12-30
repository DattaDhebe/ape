const agents = ['codex', 'claude'];
const arms = ['baseline', 'local'];
const repeats = [1, 2];
const languages = ['en', 'es', 'fr', 'ja'];
const tasks = new Map(Array.from({ length: 12 }, (_, i) =>
  ['local-' + String(i + 1).padStart(2, '0'), { language: languages[i % 4], eligible: i < 8 }]));
const statuses = ['complete', 'exit', 'limit', 'unmetered'];
const rates = { input: 1, output: 4, cacheRead: 0.1, cacheWrite: 1.25 };
const units = Object.keys(rates);
const flags = ['direct', 'source', 'passed', 'matched'];
const rowKeys = ['agent', 'arm', 'repeat', 'id', 'language', 'status', 'calls', ...flags];
const callKeys = [...units, 'extraCost'];
const count = n => Number.isSafeInteger(n) && n >= 0;
const fields = (row, keys) => row && typeof row === 'object' && !Array.isArray(row) &&
  Reflect.ownKeys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key));

function validate(rows, panel) {
  const expected = agents.length * arms.length * repeats.length * panel.size;
  if (!Array.isArray(rows) || rows.length !== expected) throw new Error('Expected all ' + expected + ' trials.');
  const seen = new Set();
  for (const row of rows) {
    if (!fields(row, rowKeys) || !agents.includes(row.agent) || !arms.includes(row.arm) ||
        !repeats.includes(row.repeat) || !panel.has(row.id) || panel.get(row.id).language !== row.language ||
        !statuses.includes(row.status) || !flags.every(key => typeof row[key] === 'boolean') ||
        !Array.isArray(row.calls) || row.calls.length > 8) throw new Error('Invalid trial.');
    const key = [row.agent, row.arm, row.repeat, row.id].join('/');
    if (seen.has(key)) throw new Error('Duplicate trial.');
    seen.add(key);
    if (row.direct && (row.arm !== 'local' || !panel.get(row.id).eligible || row.calls.length)) {
      throw new Error('Invalid direct path.');
    }
    if ((row.direct || row.passed) && (!row.source || row.status !== 'complete')) {
      throw new Error('Missing completed source read.');
    }
    if (!row.direct && !row.calls.length && row.status !== 'unmetered') throw new Error('Missing usage.');
    for (const call of row.calls) {
      if (!fields(call, callKeys) || !units.every(key => count(call[key])) || call.extraCost !== 0) {
        throw new Error('Invalid usage.');
      }
    }
  }
}

function totals(rows) {
  const attempts = rows.length;
  const sessions = predicate => rows.filter(predicate).length;
  const successes = sessions(r => r.passed);
  const calls = rows.flatMap(row => row.calls);
  const usage = Object.fromEntries(units.map(k => [k, calls.reduce((n, call) => n + call[k], 0)]));
  const tokens = units.reduce((n, k) => n + usage[k], 0);
  if (!count(tokens)) throw new Error('Count overflow.');
  const outcomes = Object.fromEntries(statuses.map(k => [k, sessions(r => r.status === k)]));

  // Include all calls on failures. Partial usage supports known subtotals only.
  const estimate = prices => units.reduce((n, k) => n + usage[k] * prices[k], 0) / 1e6;
  const knownCost = estimate(rates), knownFullCost = estimate({ ...rates, cacheRead: rates.input });
  const cost = outcomes.unmetered ? null : knownCost;
  const fullCost = outcomes.unmetered ? null : knownFullCost;
  const perSuccess = usd => successes && usd !== null ? usd / successes : null;
  return {
    attempts, successes, accuracy: successes / attempts, eventualSuccess: successes / attempts,
    direct: sessions(r => r.direct), incorrectDirect: sessions(r => r.direct && !r.passed),
    source: sessions(r => r.source), calls: calls.length, ...usage, tokens, extraCost: 0,
    statuses: outcomes, knownCost, knownFullCost, cost, costPerSuccess: perSuccess(cost),
    fullCost, fullCostPerSuccess: perSuccess(fullCost),
  };
}

function savings(before, after) {
  if (!before || after === null) return null;
  return 1 - after / before;
}

function compare(pairs) {
  if (!pairs.length) return null;
  const baseline = totals(pairs.map(([a]) => a)), local = totals(pairs.map(([, b]) => b));
  const wins = pairs.filter(([a, b]) => !a.passed && b.passed).length;
  const losses = pairs.filter(([a, b]) => a.passed && !b.passed).length;
  const matched = pairs.filter(([a]) => a.matched).length;
  return {
    baseline, local, wins, losses, matched, accuracyHeld: local.accuracy >= baseline.accuracy,
    savings: savings(baseline.costPerSuccess, local.costPerSuccess),
    fullSavings: savings(baseline.fullCostPerSuccess, local.fullCostPerSuccess),
  };
}

function decide(views) {
  const values = views.flatMap(v => [v.savings, v.fullSavings]);
  const reaches = threshold => values.map(n => n !== null && n >= threshold - 8 * Number.EPSILON);
  const checks = reaches(0.30);
  const inconclusive = values.includes(null) || new Set(checks).size > 1 ||
    views.some(v => !v.accuracyHeld || v.losses || v.local.incorrectDirect || v.matched !== v.baseline.attempts);
  const meets = !inconclusive && checks.every(Boolean);
  const stretch = meets && reaches(0.50).every(Boolean);
  return { inconclusive, meets, stretch, label: inconclusive ? 'Inconclusive' :
    !meets ? 'Below target' : stretch ? 'Reached 50%' : 'Reached 30%' };
}

function variation(rows) {
  const pairs = rows.filter(r => r.repeat === 1).map(a => [a, rows.find(r => r.repeat === 2 && r.id === a.id)]);
  const changes = key => pairs.filter(([a, b]) => a[key] !== b[key]).length;
  return { pairs: pairs.length, directChanged: changes('direct'), sourceChanged: changes('source'),
    successChanged: changes('passed') };
}

function report(rows) {
  const pairs = rows.filter(r => r.arm === 'baseline').map(a => {
    const b = rows.find(r => r.arm === 'local' && r.id === a.id && r.repeat === a.repeat);
    if (a.matched !== b.matched) throw new Error('Conflicting match.');
    return [a, b];
  });
  const rounds = repeats.map(n => compare(pairs.filter(([r]) => r.repeat === n)));
  const pooled = compare(pairs);
  const byLanguage = languages.map(code => [code, compare(pairs.filter(([r]) => r.language === code))]);
  const byArm = arms.map(arm => [arm, variation(rows.filter(r => r.arm === arm))]);
  // Pair both setups by the path the local arm took. These subsets are
  // descriptive only. Every scheduled attempt stays in the decision.
  return { rounds, pooled, languages: Object.fromEntries(byLanguage), variation: Object.fromEntries(byArm),
    direct: compare(pairs.filter(([, b]) => b.direct)), fallback: compare(pairs.filter(([, b]) => !b.direct)),
    decision: decide([...rounds, pooled]) };
}

// One fresh attempt per request per round. A direct answer uses no model
// calls. Setup, file reads and the local parser incur zero provider fees.
export function summarize(rows) {
  return scorePanel(rows, tasks);
}

export function scorePanel(rows, panel) {
  validate(rows, panel);
  const byAgent = agents.map(agent => [agent, report(rows.filter(r => r.agent === agent))]);
  return { uses: 200, setupCalls: 0, rates: { ...rates }, fullCacheRead: rates.input, ...Object.fromEntries(byAgent) };
}
