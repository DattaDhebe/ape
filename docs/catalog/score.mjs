// The public comparison has one attempt per client, setup, round and task.
// Setup and tools cost zero model calls. Charge all calls inside an attempt.
const agents = ['codex', 'claude'];
const workloads = ['code', 'extraction', 'classification', 'writing'];
const arms = ['original', 'installed', 'packed'];
const rounds = [1, 2];
const languages = ['en', 'es'];
const statuses = ['complete', 'invalid', 'unmetered', 'limit', 'exit'];
const actions = ['read', 'list', 'check', 'edit', 'final', 'mixed', 'invalid', 'limit', 'exit'];
const flags = ['matched', 'passed', 'edited', 'firstWorking', 'working', 'verified', 'missing'];
const fields = ['agent', 'workload', 'language', 'round', 'arm', 'status', ...flags, 'calls'];
const units = ['input', 'output', 'cacheRead', 'cacheWrite'];
const charge = [...units, 'extraCost', 'action'];
const exact = (row, keys) => row && typeof row === 'object' && !Array.isArray(row) &&
  Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key));
const count = n => Number.isSafeInteger(n) && n >= 0;
const task = r => [r.agent, r.workload, r.round, r.language].join('/');

function validateTrial(r) {
  if (!exact(r, fields) || !agents.includes(r.agent) || !workloads.includes(r.workload) ||
      !languages.includes(r.language) || !rounds.includes(r.round) || !arms.includes(r.arm) ||
      !statuses.includes(r.status) || !flags.every(k => typeof r[k] === 'boolean') ||
      r.missing !== (r.status === 'unmetered') || !Array.isArray(r.calls) ||
      r.calls.length + Number(r.missing) > 8 || (!r.calls.length && !r.missing && r.matched)) {
    throw Error('Invalid trial.');
  }
  for (const c of r.calls) {
    if (!exact(c, charge) || !actions.includes(c.action) || !units.every(k => count(c[k])) ||
        !Number.isFinite(c.extraCost) || c.extraCost < 0 || !c.output || !(c.input + c.cacheRead + c.cacheWrite) ||
        (c.output >= 1024 || c.input + c.cacheRead + c.cacheWrite + c.output >= 16384) && c.action !== 'limit') {
      throw Error('Invalid charge.');
    }
  }
  const complete = r.status === 'complete';
  const edits = r.calls.filter(c => c.action === 'edit').length;
  if (complete && r.calls.at(-1)?.action !== 'final') throw Error('Missing final reply.');
  if (r.edited && !edits || !r.edited && (r.working || r.firstWorking || r.verified) ||
      r.firstWorking !== r.working && edits < 2) throw Error('Inconsistent save.');
  if (r.verified) {
    // A passing public check reaches the client on the following metered turn.
    const first = r.calls.findIndex(c => c.action === 'edit');
    const check = r.calls.slice(0, -1).findLastIndex(c => ['check', 'mixed'].includes(c.action));
    if (check <= first) throw Error('Missing check after save.');
  }
  if (r.workload === 'code' ? r.passed !== (complete && r.working && r.verified) :
      r.passed && (!complete || r.edited)) throw Error('Inconsistent grade.');
}

export function validate(rows) {
  const expected = agents.length * workloads.length * arms.length * rounds.length * languages.length;
  if (!Array.isArray(rows) || rows.length !== expected) throw Error('Expected all 96 trials.');
  const matched = new Map(), seen = new Set();
  for (const r of rows) {
    validateTrial(r);
    const key = task(r), id = key + '/' + r.arm;
    if (seen.has(id)) throw Error('Duplicate trial.');
    if (matched.has(key) && matched.get(key) !== r.matched) throw Error('Conflicting opening match.');
    seen.add(id);
    matched.set(key, r.matched);
  }
  return true;
}

function totals(rows) {
  const passed = rows.filter(r => r.passed).length;
  const matched = rows.every(r => r.matched);
  const missing = rows.some(r => r.missing);
  const calls = rows.flatMap(r => r.calls);
  const sum = key => calls.reduce((n, c) => n + c[key], 0);
  const [input, output, read, write] = units.map(sum);
  const tokens = input + output + read + write;
  // Twenty units per microdollar keep the token rates integral until conversion.
  const common = 20 * input + 80 * output + 25 * write;
  const fees = sum('extraCost');
  const spend = (common + 2 * read) / 20e6 + fees;
  const fullSpend = (common + 20 * read) / 20e6 + fees;
  if (!count(common + 20 * read) || !Number.isFinite(fullSpend)) throw Error('Cost overflow.');
  const unit = cost => passed && !missing ? cost / passed : null;
  return { attempts: rows.length, passed, tokens: missing ? null : tokens, spend: missing ? null : spend,
    unit: unit(spend), fullSpend: missing ? null : fullSpend, fullUnit: unit(fullSpend), matched };
}

function* slices(rows) {
  validate(rows);
  for (const agent of agents) for (const workload of [...workloads, 'all']) for (const round of [...rounds, 0]) {
    const group = rows.filter(r => r.agent === agent && (workload === 'all' || workload === r.workload) &&
      (!round || round === r.round));
    const armsByTask = Object.fromEntries(arms.map(arm =>
      [arm, group.filter(r => r.arm === arm).sort((a, b) => task(a).localeCompare(task(b)))]));
    yield { agent, workload, round, armsByTask };
  }
}

export function summarize(rows) {
  const result = [];
  for (const { agent, workload, round, armsByTask } of slices(rows)) {
    for (const arm of arms) result.push({ agent, workload, round, arm, ...totals(armsByTask[arm]) });
  }
  return result;
}

function decide({ saved, fullSaved, lost }, children) {
  if (saved === null || fullSaved === null || children.includes('inconclusive')) return 'inconclusive';
  if (lost) return 'miss';
  const reaches = t => Math.min(saved, fullSaved) >= t - 8 * Number.EPSILON;
  if (reaches(0.5) && children.every(d => d === 'stretch')) return 'stretch';
  if (reaches(0.3) && !children.includes('miss')) return 'target';
  return Math.max(saved, fullSaved) < 0.3 && children.every(d => d === 'miss') ? 'miss' : 'inconclusive';
}

export function compare(rows) {
  const result = [];
  for (const { agent, workload, round, armsByTask } of slices(rows)) {
    const after = armsByTask.packed, b = totals(after);
    for (const baseline of ['original', 'installed']) {
      const before = armsByTask[baseline], a = totals(before);
      const savings = key => a.matched && b.matched && a[key] > 0 && b[key] !== null ? 1 - b[key] / a[key] : null;
      const delta = { agent, workload, baseline, round, saved: savings('unit'), fullSaved: savings('fullUnit'),
        gained: before.filter((r, i) => !r.passed && after[i].passed).length,
        lost: before.filter((r, i) => r.passed && !after[i].passed).length };
      // Aggregates must clear the threshold in each constituent round and workload.
      const children = result.filter(r => r.agent === agent && r.baseline === baseline &&
        ((!round && r.workload === workload) || (workload === 'all' && r.round === round)));
      result.push({ ...delta, decision: decide(delta, children.map(r => r.decision)) });
    }
  }
  return result;
}
