const agents = ['codex', 'claude'];
const arms = ['baseline', 'guide'];
const repeats = [1, 2];
const languages = ['en', 'es', 'fr', 'ja'];
const tasks = new Map(languages.map((language, i) => ['save-code-0' + (i + 1), language]));
const statuses = ['complete', 'exit', 'limit', 'invalid', 'unmetered'];
const actions = ['read', 'list', 'check', 'edit', 'final', 'mixed', 'invalid', 'limit', 'exit'];
const rates = { input: 1, output: 4, cacheRead: 0.1, cacheWrite: 1.25 };
const units = Object.keys(rates);
const callKeys = [...units, 'extraCost', 'action'];
const counters = ['edits', 'firstSave', 'sourceRead', 'testRead', 'cue', 'forwarded', 'rejected', 'editCalls'];
const flags = ['working', 'verified', 'firstWorking', 'matched'];
const trialKeys = ['agent', 'arm', 'repeat', 'id', 'language', 'status', 'calls', ...counters, ...flags];
const count = n => Number.isSafeInteger(n) && n >= 0;
const fields = (row, keys) => row && typeof row === 'object' && !Array.isArray(row) &&
  Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key));
const success = row => row.status === 'complete' && row.working && row.verified;
const saved = row => row.edits > 0;

function validate(rows) {
  const expected = agents.length * arms.length * repeats.length * tasks.size;
  if (!Array.isArray(rows) || rows.length !== expected) throw new Error('Expected all 32 trials.');
  const seen = new Set();
  for (const row of rows) {
    if (!fields(row, trialKeys) || !agents.includes(row.agent) || !arms.includes(row.arm) ||
        !repeats.includes(row.repeat) || !tasks.has(row.id) || tasks.get(row.id) !== row.language ||
        !statuses.includes(row.status) || !flags.every(k => typeof row[k] === 'boolean') ||
        !counters.every(k => count(row[k])) || !Array.isArray(row.calls) ||
        row.forwarded > 8 || (!row.forwarded && (row.matched || row.status === 'complete')) ||
        row.forwarded !== row.calls.length + Number(row.status === 'unmetered')) throw new Error('Invalid trial.');
    const key = [row.agent, row.arm, row.repeat, row.id].join('/');
    if (seen.has(key)) throw new Error('Duplicate trial.');
    seen.add(key);
    for (const call of row.calls) {
      if (!fields(call, callKeys) || !units.every(unit => count(call[unit])) ||
          !actions.includes(call.action) || (call.output >= 1024 && call.action !== 'limit') ||
          !Number.isFinite(call.extraCost) || call.extraCost < 0) throw new Error('Invalid usage.');
    }
    const { edits, firstSave, sourceRead, testRead, cue, calls } = row;
    const isEdit = call => call.action === 'edit';
    if (row.status === 'complete' && calls.at(-1)?.action !== 'final') throw new Error('Missing final reply.');
    if (row.editCalls !== calls.filter(isEdit).length ||
        Boolean(edits) !== Boolean(firstSave) ||
        (edits && (calls[firstSave - 1]?.action !== 'edit' ||
          edits > calls.slice(firstSave - 1).filter(isEdit).length)) ||
        (!edits && (row.working || row.verified || row.firstWorking)) ||
        (edits === 1 && row.firstWorking !== row.working)) throw new Error('Inconsistent save.');
    // A passing result must have reached a later metered turn. There must be room
    // for every confirmed save before this check, even if some editor calls failed.
    if (row.verified) {
      const lastCheck = calls.slice(0, -1).findLastIndex(c => c.action === 'check' || c.action === 'mixed');
      if (lastCheck < firstSave || calls.slice(firstSave - 1, lastCheck).filter(isEdit).length < edits) {
        throw new Error('Missing check after save.');
      }
    }
    if (Math.max(sourceRead, testRead) > row.forwarded ||
        (cue && (row.arm !== 'guide' || cue !== sourceRead || (firstSave && cue > firstSave)))) {
      throw new Error('Inconsistent read or cue.');
    }
  }
}

function totals(rows) {
  const attempts = rows.length;
  const sessions = accept => rows.filter(accept).length;
  const successes = sessions(success);
  const calls = rows.flatMap(r => r.calls);
  const sum = (items, key) => items.reduce((n, r) => n + Number(r[key]), 0);
  const usage = Object.fromEntries(units.map(k => [k, sum(calls, k)]));
  const tokens = units.reduce((n, k) => n + usage[k], 0);
  const edits = sum(rows, 'edits'), editCalls = sum(rows, 'editCalls');
  const forwarded = sum(rows, 'forwarded'), rejected = sum(rows, 'rejected');
  if (![tokens, edits, editCalls, forwarded, rejected].every(count)) throw new Error('Count overflow.');
  const extraCost = sum(calls, 'extraCost');
  const outcomes = Object.fromEntries(statuses.map(k => [k, sessions(r => r.status === k)]));
  const byAction = Object.fromEntries(actions.map(k => [k, calls.filter(c => c.action === k).length]));

  // Only forwarded model calls incur charges. Keep every measured call, including failures.
  // One missing charge invalidates cost per success and both savings estimates for its group.
  function estimate(price) {
    const usd = units.reduce((n, k) => n + usage[k] * price[k], 0) / 1e6 + extraCost;
    if (!Number.isFinite(usd)) throw new Error('Cost overflow.');
    return usd;
  }
  const knownCost = estimate(rates), knownFullCost = estimate({ ...rates, cacheRead: rates.input });
  const cost = outcomes.unmetered ? null : knownCost;
  const fullCost = outcomes.unmetered ? null : knownFullCost;
  const perSuccess = usd => successes && usd !== null ? usd / successes : null;
  return {
    attempts, working: sum(rows, 'working'), verified: sum(rows, 'verified'), successes,
    accuracy: successes / attempts, eventualSuccess: successes / attempts,
    saved: sessions(saved), noSave: attempts - sessions(saved), firstWorking: sum(rows, 'firstWorking'),
    revised: sessions(r => r.edits > 1), recovered: sessions(r => !r.firstWorking && r.working),
    regressed: sessions(r => r.firstWorking && !r.working),
    sourceReads: sessions(r => r.sourceRead), testReads: sessions(r => r.testRead),
    pairedReads: sessions(r => r.sourceRead && r.testRead &&
      (!r.firstSave || Math.max(r.sourceRead, r.testRead) <= r.firstSave)),
    cues: sessions(r => r.cue), edits, editCalls, forwarded, rejected, actions: byAction,
    calls: calls.length, ...usage, tokens, extraCost, statuses: outcomes, knownCost, knownFullCost,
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
  const right = rows.filter(r => r.arm === 'guide');
  const baseline = totals(left), guide = totals(right);
  let wins = 0, losses = 0, matched = 0;
  for (const a of left) {
    const b = right.find(r => r.repeat === a.repeat && r.id === a.id);
    if (a.matched !== b.matched) throw new Error('Conflicting opening match.');
    if (a.matched) matched++;
    if (success(b) && !success(a)) wins++;
    if (success(a) && !success(b)) losses++;
  }
  return {
    baseline, guide, wins, losses, matched, accuracyHeld: guide.accuracy >= baseline.accuracy,
    savings: savings(baseline.costPerSuccess, guide.costPerSuccess),
    fullSavings: savings(baseline.fullCostPerSuccess, guide.fullCostPerSuccess),
  };
}

function decide(views) {
  const values = views.flatMap(v => [v.savings, v.fullSavings]);
  const reaches = target => values.map(value => value !== null && value >= target - 8 * Number.EPSILON);
  const checks = reaches(0.30);
  const inconclusive = values.includes(null) || new Set(checks).size > 1 ||
    views.some(v => !v.accuracyHeld || v.matched !== v.baseline.attempts);
  const meets = !inconclusive && checks.every(Boolean);
  const stretch = meets && reaches(0.50).every(Boolean);
  return { inconclusive, meets, stretch, label: inconclusive ? 'Inconclusive' :
    !meets ? 'Below target' : stretch ? 'Reached 50%' : 'Reached 30%' };
}

// A missing save fails the grade. Also isolate tasks with two observed snapshots so a
// different propensity to edit can be distinguished from changes in the quality of edits.
function variation(rows) {
  const pairs = rows.filter(r => r.repeat === 1).map(a => [a, rows.find(r => r.repeat === 2 && r.id === a.id)]);
  const both = pairs.filter(([a, b]) => saved(a) && saved(b));
  const changes = (get, group = pairs) => group.filter(([a, b]) => get(a) !== get(b)).length;
  const first = r => r.firstWorking;
  const final = r => r.working;
  return {
    pairs: pairs.length, savedChanged: changes(saved), firstChanged: changes(first),
    workingChanged: changes(final), successChanged: changes(success), bothSaved: both.length,
    firstChangedWhenBothSaved: changes(first, both), workingChangedWhenBothSaved: changes(final, both),
  };
}

function report(rows) {
  const rounds = repeats.map(n => compare(rows.filter(r => r.repeat === n)));
  const pooled = compare(rows);
  const byLanguage = languages.map(code => [code, compare(rows.filter(r => r.language === code))]);
  const byArm = arms.map(arm => [arm, variation(rows.filter(r => r.arm === arm))]);
  return { rounds, pooled, languages: Object.fromEntries(byLanguage), variation: Object.fromEntries(byArm),
    decision: decide([...rounds, pooled]) };
}

// Each session is one attempt. Corrections within it are charged, and there are no second attempts.
// All prices are USD estimates based on measured usage. The language slices are descriptive.
export function summarize(rows) {
  validate(rows);
  const byAgent = agents.map(name => [name, report(rows.filter(r => r.agent === name))]);
  return { uses: 200, setupCalls: 0, rates: { ...rates }, fullCacheRead: rates.input, ...Object.fromEntries(byAgent) };
}
