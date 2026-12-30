const agents = ['codex', 'claude'];
const arms = ['baseline', 'nearby'];
const repeats = [1, 2];
const languages = ['en', 'es', 'fr', 'ja'];
const tasks = new Map(Array.from({ length: 8 }, (_, i) => ['near-code-0' + (i + 1), languages[i % 4]]));
const statuses = ['complete', 'exit', 'limit', 'invalid', 'unmetered'];
const rates = { input: 1, output: 4, cacheRead: 0.1, cacheWrite: 1.25 };
const units = Object.keys(rates);
const callKeys = [...units, 'extraCost'];
const trialKeys = ['agent', 'arm', 'repeat', 'id', 'language', 'status', 'working', 'verified', 'edits', 'hints', 'calls'];
const count = n => Number.isSafeInteger(n) && n >= 0;
const fields = (row, keys) => row && typeof row === 'object' && !Array.isArray(row) &&
  Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key));
const success = row => row.status === 'complete' && row.working && row.verified;

function validate(rows) {
  const expected = agents.length * arms.length * repeats.length * tasks.size;
  if (!Array.isArray(rows) || rows.length !== expected) throw new Error('Expected all 64 trials.');
  const seen = new Set();
  for (const row of rows) {
    if (!fields(row, trialKeys) || !agents.includes(row.agent) || !arms.includes(row.arm) ||
        !repeats.includes(row.repeat) || !tasks.has(row.id) || tasks.get(row.id) !== row.language ||
        !statuses.includes(row.status) || typeof row.working !== 'boolean' || typeof row.verified !== 'boolean' ||
        !count(row.edits) || !count(row.hints) || row.hints > row.edits || (row.arm === 'baseline' && row.hints) ||
        !Array.isArray(row.calls) || (!row.calls.length && row.status !== 'unmetered')) {
      throw new Error('Invalid trial.');
    }
    const key = [row.agent, row.arm, row.repeat, row.id].join('/');
    if (seen.has(key)) throw new Error('Duplicate trial.');
    seen.add(key);
    for (const call of row.calls) {
      if (!fields(call, callKeys) || !units.every(unit => count(call[unit])) ||
          !Number.isFinite(call.extraCost) || call.extraCost < 0) throw new Error('Invalid usage.');
    }
  }
}

function totals(rows) {
  const attempts = rows.length;
  const successes = rows.filter(success).length;
  const calls = rows.flatMap(r => r.calls);
  const sum = (items, key) => items.reduce((n, r) => n + Number(r[key]), 0);
  const usage = Object.fromEntries(units.map(k => [k, sum(calls, k)]));
  const tokens = units.reduce((n, k) => n + usage[k], 0);
  const edits = sum(rows, 'edits'), hints = sum(rows, 'hints');
  if (![tokens, edits, hints].every(count)) throw new Error('Count overflow.');
  const extraCost = sum(calls, 'extraCost');
  const outcomes = Object.fromEntries(statuses.map(k => [k, rows.filter(r => r.status === k).length]));
  // Charge every call, even failed attempts and internal corrections. Setup uses zero model calls.
  // An unmetered trial can have partial counts, so keep known usage but withhold both price estimates.
  function estimate(price) {
    const usd = units.reduce((n, k) => n + usage[k] * price[k], 0) / 1e6 + extraCost;
    if (!Number.isFinite(usd)) throw new Error('Cost overflow.');
    return outcomes.unmetered ? null : usd;
  }
  const cost = estimate(rates), fullCost = estimate({ ...rates, cacheRead: rates.input });
  const perSuccess = usd => successes && usd !== null ? usd / successes : null;
  return {
    attempts, working: sum(rows, 'working'), verified: sum(rows, 'verified'), successes,
    accuracy: successes / attempts, eventualSuccess: successes / attempts,
    edits, hints, calls: calls.length, ...usage, tokens, extraCost, statuses: outcomes,
    cost, costPerSuccess: perSuccess(cost), fullCost, fullCostPerSuccess: perSuccess(fullCost),
  };
}

function savings(before, after) {
  if (!before || after === null) return null;
  const value = 1 - after / before;
  if (!Number.isFinite(value)) throw new Error('Savings overflow.');
  return value;
}

function compare(rows) {
  const left = rows.filter(r => r.arm === 'baseline');
  const right = rows.filter(r => r.arm === 'nearby');
  const baseline = totals(left), nearby = totals(right);
  let wins = 0, losses = 0;
  for (const a of left) {
    const b = right.find(r => r.repeat === a.repeat && r.id === a.id);
    if (success(b) && !success(a)) wins++;
    if (success(a) && !success(b)) losses++;
  }
  return {
    baseline, nearby, wins, losses, accuracyHeld: nearby.accuracy >= baseline.accuracy,
    savings: savings(baseline.costPerSuccess, nearby.costPerSuccess),
    fullSavings: savings(baseline.fullCostPerSuccess, nearby.fullCostPerSuccess),
  };
}

function decide(views) {
  const values = views.flatMap(v => [v.savings, v.fullSavings]);
  const reaches = target => values.map(value => value !== null && value >= target - 8 * Number.EPSILON);
  const checks = reaches(0.30);
  const inconclusive = values.includes(null) || views.some(v => !v.accuracyHeld) || new Set(checks).size > 1;
  const meets = !inconclusive && checks.every(Boolean);
  const stretch = meets && reaches(0.50).every(Boolean);
  return { inconclusive, meets, stretch, label: inconclusive ? 'Inconclusive' :
    !meets ? 'Below target' : stretch ? 'Reached 50%' : 'Reached 30%' };
}

function report(rows) {
  const rounds = repeats.map(n => compare(rows.filter(r => r.repeat === n)));
  const pooled = compare(rows);
  const byLanguage = languages.map(code => [code, compare(rows.filter(r => r.language === code))]);
  return { rounds, pooled, languages: Object.fromEntries(byLanguage), decision: decide([...rounds, pooled]) };
}

// One fresh session is one attempt. The pooled language slices are descriptive.
// USD estimates use disjoint token counts and per-million rates. No billing data is assumed.
export function summarize(rows) {
  validate(rows);
  const byAgent = agents.map(name => [name, report(rows.filter(r => r.agent === name))]);
  return { uses: 200, setupCalls: 0, rates: { ...rates }, fullCacheRead: rates.input, ...Object.fromEntries(byAgent) };
}
