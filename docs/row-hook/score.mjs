// Public numeric records, one per client, round, arm and task.
const agents = ['codex', 'claude'];
const rounds = [1, 2];
const arms = ['baseline', 'optimized'];
const workloads = ['code', 'extraction', 'classification', 'writing'];
const languages = ['en', 'es', 'fr'];
const slices = [...workloads, ...languages.map(lang => 'extraction-' + lang), 'all'];
const statuses = ['complete', 'invalid', 'limit', 'exit', 'unmetered'];
const flags = ['matched', 'active', 'passed', 'edited', 'working', 'verified'];
const fields = ['agent', 'round', 'arm', 'workload', 'language', 'id', 'status', ...flags, 'calls', 'tools'];
const units = ['input', 'cacheRead', 'cacheWrite', 'output'];
const charge = [...units, 'extraCost'];
const tools = ['list_files', 'read_file', 'search', 'check', 'write_file', 'invalid'];
const exact = (row, keys) => row && typeof row === 'object' && !Array.isArray(row) &&
  Object.keys(row).length === keys.length && keys.every(k => Object.hasOwn(row, k));
const count = n => Number.isSafeInteger(n) && n >= 0;
const nCalls = r => r.calls.length + Number(r.status === 'unmetered');

function validTask({ workload, language, id }) {
  if (workload === 'extraction') {
    return languages.includes(language) && [1, 2, 3, 4].some(i => id === language + '-' + i);
  }
  return workloads.includes(workload) && ['en', 'es'].includes(language) && id === workload + '-' + language;
}

function validateTrial(r) {
  if (!exact(r, fields) || !validTask(r) || !agents.includes(r.agent) || !rounds.includes(r.round) ||
      !arms.includes(r.arm) || !statuses.includes(r.status) || !flags.every(k => typeof r[k] === 'boolean') ||
      r.active && (r.arm !== 'optimized' || r.workload !== 'extraction') ||
      !Array.isArray(r.calls) || nCalls(r) > 6 || !nCalls(r) && (r.matched || r.status === 'complete') ||
      !Array.isArray(r.tools)) throw Error('Invalid trial.');
  for (const c of r.calls) {
    if (!exact(c, charge) || !units.every(k => count(c[k])) || !c.output ||
        !(c.input + c.cacheRead + c.cacheWrite) || !count(c.input + c.cacheRead + c.cacheWrite + c.output) ||
        !Number.isFinite(c.extraCost) || c.extraCost < 0) throw Error('Invalid charge.');
  }
  let edited = false, checked = false;
  for (const event of r.tools) {
    if (!exact(event, ['tool', 'ok']) || !tools.includes(event.tool) || typeof event.ok !== 'boolean' ||
        event.tool === 'invalid' && event.ok) throw Error('Invalid tool event.');
    if (!event.ok) continue;
    if (event.tool === 'write_file') {
      edited = true;
      checked = false;
    }
    if (event.tool === 'check' && edited) checked = true;
  }
  if (r.edited !== edited || r.working && !edited || r.verified && !checked) throw Error('Inconsistent save.');
  const complete = r.status === 'complete';
  if (r.workload === 'code' ? r.passed !== (complete && edited && r.working && r.verified) :
      edited || r.passed && !complete) throw Error('Inconsistent grade.');
}

export function validate(rows) {
  if (!Array.isArray(rows) || rows.length !== 144) throw Error('Expected all 144 trials.');
  const seen = new Set(), matched = new Map(), active = new Map();
  for (const r of rows) {
    validateTrial(r);
    const pair = [r.agent, r.round, r.id].join('/'), key = pair + '/' + r.arm;
    if (seen.has(key)) throw Error('Duplicate trial.');
    seen.add(key);
    if (matched.has(pair) && matched.get(pair) !== r.matched) throw Error('Conflicting opening match.');
    matched.set(pair, r.matched);
    if (r.arm === 'optimized') {
      if (active.has(r.id) && active.get(r.id) !== r.active) throw Error('Inconsistent activation.');
      active.set(r.id, r.active);
    }
  }
  return true;
}

function totals(rows) {
  const passed = rows.filter(r => r.passed).length;
  const missing = rows.some(r => r.status === 'unmetered');
  const calls = rows.flatMap(r => r.calls);
  const sum = key => calls.reduce((n, c) => n + c[key], 0);
  const [input, read, write, output] = units.map(sum);
  // Keep token prices integral in twentieths of a microdollar. Fees are USD.
  const common = 20 * input + 25 * write + 80 * output;
  const fees = sum('extraCost');
  const spend = (common + 2 * read) / 20e6 + fees;
  const fullSpend = (common + 20 * read) / 20e6 + fees;
  if (!count(common + 20 * read) || !Number.isFinite(fullSpend)) throw Error('Cost overflow.');
  const unit = cost => passed && !missing ? cost / passed : null;
  return {
    attempts: rows.length, passed, matched: rows.every(r => r.matched), active: rows.filter(r => r.active).length,
    nCalls: rows.reduce((n, r) => n + nCalls(r), 0), nTools: rows.reduce((n, r) => n + r.tools.length, 0),
    tokens: missing ? null : input + read + write + output, spend: missing ? null : spend, unit: unit(spend),
    fullSpend: missing ? null : fullSpend, fullUnit: unit(fullSpend),
  };
}

function* groups(rows) {
  validate(rows);
  for (const agent of agents) for (const workload of slices) for (const round of [...rounds, 0]) {
    const group = rows.filter(r => r.agent === agent && (!round || r.round === round) &&
      (workload === 'all' || workload === r.workload || workload === r.workload + '-' + r.language));
    group.sort((a, b) => a.round - b.round || a.id.localeCompare(b.id));
    yield { agent, workload, round, baseline: group.filter(r => r.arm === 'baseline'),
      optimized: group.filter(r => r.arm === 'optimized') };
  }
}

export function summarize(rows) {
  const result = [];
  for (const { agent, workload, round, ...attempts } of groups(rows)) {
    for (const arm of arms) result.push({ agent, workload, round, arm, ...totals(attempts[arm]) });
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
  for (const { agent, workload, round, baseline, optimized } of groups(rows)) {
    const a = totals(baseline), b = totals(optimized);
    const savings = k => {
      if (!a.matched || !b.matched || !(a[k] > 0) || b[k] === null) return null;
      const saved = 1 - b[k] / a[k];
      if (!Number.isFinite(saved)) throw Error('Savings overflow.');
      return saved;
    };
    const delta = { agent, workload, round, baseline: 'baseline', saved: savings('unit'), fullSaved: savings('fullUnit'),
      gained: baseline.filter((r, i) => !r.passed && optimized[i].passed).length,
      lost: baseline.filter((r, i) => r.passed && !optimized[i].passed).length };
    // Pooled results require both rounds. Only core workloads gate the overall result.
    const children = result.filter(r => r.agent === agent && ((!round && r.workload === workload) ||
      (workload === 'all' && r.round === round && workloads.includes(r.workload))));
    result.push({ ...delta, decision: decide(delta, children.map(r => r.decision)) });
  }
  return result;
}
