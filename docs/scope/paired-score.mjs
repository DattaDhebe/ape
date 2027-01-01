import { interruptions, metered, pairedRestarts } from '../row-hook/coverage.mjs';

const agents = ['codex', 'claude'];
const rounds = [1, 2];
const arms = ['baseline', 'optimized'];
const workloads = ['code', 'extraction', 'classification', 'writing'];
const languages = ['en', 'es', 'fr'];
const failures = ['tool-json', 'provider-error', 'invalid-stream', 'no-final', 'invalid-usage',
  'timeout', 'http', 'transport'];
const statuses = ['complete', 'invalid', 'limit', 'exit', 'unmetered'];
const flags = ['matched', 'active', 'passed', 'edited', 'working', 'verified'];
const fields = ['agent', 'round', 'arm', 'workload', 'language', 'id', 'status', 'failure',
  ...flags, 'calls', 'tools', 'references'];
const units = ['input', 'cacheRead', 'cacheWrite', 'output'];
const charge = [...units, 'extraCost'];
const tools = ['list_files', 'read_file', 'search', 'check', 'write_file', 'invalid'];
const exact = (row, keys) => row && typeof row === 'object' && !Array.isArray(row) &&
  Object.keys(row).length === keys.length && keys.every(k => Object.hasOwn(row, k));
const count = n => Number.isSafeInteger(n) && n >= 0;

// The caller supplies the first round's block order independently of the rows.
function taskIndex(order) {
  if (!Array.isArray(order)) throw Error('Invalid task order.');
  const index = new Map(), required = new Set(workloads.flatMap(w => languages.map(l => w + '-' + l)));
  for (const id of order) {
    if (typeof id !== 'string' || index.has(id)) throw Error('Invalid or duplicate task in order.');
    const [workload, language, ...suffix] = id.split('-');
    if (!workloads.includes(workload) || !languages.includes(language) ||
        (workload === 'extraction' ? suffix.length !== 1 || !/^[1-9]\d*$/.test(suffix[0]) : suffix.length)) {
      throw Error('Invalid task in order.');
    }
    required.delete(workload + '-' + language);
    index.set(id, { workload, language, position: index.size });
  }
  if (required.size) throw Error('Incomplete task order.');
  return index;
}

function validateTrial(r, index) {
  const task = index.get(r?.id);
  if (!exact(r, fields) || !task || r.workload !== task.workload || r.language !== task.language ||
      !agents.includes(r.agent) || !rounds.includes(r.round) || !arms.includes(r.arm) ||
      !statuses.includes(r.status) || !flags.every(k => typeof r[k] === 'boolean') ||
      (r.status === 'unmetered' ? !failures.includes(r.failure) : r.failure !== null) ||
      r.active && r.arm === 'baseline' || !Array.isArray(r.calls) || !Array.isArray(r.tools)) {
    throw Error('Invalid trial.');
  }
  const nCalls = r.calls.length + Number(r.status === 'unmetered');
  if (nCalls > 6 || !nCalls && (r.matched || r.active || r.status === 'complete')) throw Error('Invalid call count.');
  for (const c of r.calls) {
    if (!exact(c, charge) || !units.every(k => count(c[k])) || !c.output ||
        !(c.input + c.cacheRead + c.cacheWrite) || !count(c.input + c.cacheRead + c.cacheWrite + c.output) ||
        !Number.isFinite(c.extraCost) || c.extraCost < 0) throw Error('Invalid charge.');
  }
  let edited = false, checked = false, reads = 0;
  for (const event of r.tools) {
    if (!exact(event, ['tool', 'ok']) || !tools.includes(event.tool) || typeof event.ok !== 'boolean' ||
        event.tool === 'invalid' && event.ok) throw Error('Invalid tool event.');
    if (!event.ok) continue;
    if (event.tool === 'read_file') reads++;
    if (event.tool === 'write_file') {
      edited = true;
      checked = false;
    }
    if (event.tool === 'check' && edited) checked = true;
  }
  if (!count(r.references) || r.references > reads) throw Error('Invalid reference count.');
  if (r.edited !== edited || r.working && !edited || r.verified && !checked) throw Error('Inconsistent save.');
  const complete = r.status === 'complete';
  if (r.workload === 'code' ? r.passed !== (complete && edited && r.working && r.verified) :
      edited || r.passed && !complete) throw Error('Inconsistent grade.');
}

function panel(rows, order) {
  const index = taskIndex(order);
  const size = agents.length * rounds.length * arms.length * index.size;
  if (!Array.isArray(rows) || rows.length !== size) throw Error('Expected all ' + size + ' trials.');
  const seen = new Set(), matched = new Map();
  for (const r of rows) {
    validateTrial(r, index);
    const pair = [r.agent, r.round, r.id].join('/'), key = pair + '/' + r.arm;
    if (seen.has(key)) throw Error('Duplicate trial.');
    seen.add(key);
    if (matched.has(pair) && matched.get(pair) !== r.matched) throw Error('Conflicting opening match.');
    matched.set(pair, r.matched);
  }
  return index;
}

export function validate(rows, order) {
  panel(rows, order);
  return true;
}

function totals(rows) {
  const passed = rows.filter(r => r.passed).length;
  const { input, read, write, output, tokens, spend, fullSpend, measured, missing } = metered(rows);
  if (!count(20 * input + 25 * write + 80 * output + 20 * read) || !Number.isFinite(fullSpend)) {
    throw Error('Cost overflow.');
  }
  const unit = cost => passed && !missing ? cost / passed : null;
  return {
    attempts: rows.length, passed, matched: rows.every(r => r.matched), active: rows.filter(r => r.active).length,
    nCalls: measured + missing, nTools: rows.reduce((n, r) => n + r.tools.length, 0),
    references: rows.reduce((n, r) => n + r.references, 0),
    tokens: missing ? null : tokens, spend: missing ? null : spend, unit: unit(spend),
    fullSpend: missing ? null : fullSpend, fullUnit: unit(fullSpend),
  };
}

function* groups(rows, order) {
  const index = panel(rows, order);
  // Match restarts across whole blocks before filtering workloads. Round two runs in reverse.
  const ordered = [...rows].sort((a, b) => agents.indexOf(a.agent) - agents.indexOf(b.agent) ||
    a.round - b.round || arms.indexOf(a.arm) - arms.indexOf(b.arm) ||
    (a.round === 1 ? 1 : -1) * (index.get(a.id).position - index.get(b.id).position));
  const gaps = interruptions(ordered);
  for (const agent of agents) for (const workload of [...workloads, 'all']) for (const round of [...rounds, 0]) {
    const paired = pairedRestarts(gaps.filter(g => g.agent === agent && (!round || g.round === round)));
    const group = ordered.filter(r => r.agent === agent && (!round || r.round === round) &&
      (workload === 'all' || workload === r.workload));
    yield { agent, workload, round, paired, baseline: group.filter(r => r.arm === 'baseline'),
      optimized: group.filter(r => r.arm === 'optimized') };
  }
}

export function summarize(rows, order) {
  const result = [];
  for (const { agent, workload, round, ...group } of groups(rows, order)) {
    for (const arm of arms) result.push({ agent, workload, round, arm, ...totals(group[arm]) });
  }
  return result;
}

function decide({ saved, fullSaved, lost }, children) {
  if (saved === null || fullSaved === null) return 'inconclusive';
  if (lost) return 'miss';
  if (children.includes('inconclusive')) return 'inconclusive';
  const reaches = t => Math.min(saved, fullSaved) >= t - 8 * Number.EPSILON;
  if (reaches(0.5) && children.every(d => d === 'stretch')) return 'stretch';
  if (reaches(0.3) && !children.includes('miss')) return 'target';
  return Math.max(saved, fullSaved) < 0.3 && children.every(d => d === 'miss') ? 'miss' : 'inconclusive';
}

export function compare(rows, order) {
  const result = [];
  for (const { agent, workload, round, baseline, optimized, paired } of groups(rows, order)) {
    const a = totals(baseline), b = totals(optimized);
    const savings = k => {
      if (!paired || !a.matched || !b.matched || !(a[k] > 0) || b[k] === null) return null;
      const saved = 1 - b[k] / a[k];
      if (!Number.isFinite(saved)) throw Error('Savings overflow.');
      return saved;
    };
    const delta = { agent, workload, round, baseline: 'baseline', optimized: 'optimized',
      saved: savings('unit'), fullSaved: savings('fullUnit'),
      gained: baseline.filter((r, i) => !r.passed && optimized[i].passed).length,
      lost: baseline.filter((r, i) => r.passed && !optimized[i].passed).length };
    // Each pooled result needs both rounds, and each overall result needs all four workloads.
    const children = result.filter(r => r.agent === agent &&
      ((!round && r.workload === workload) || (workload === 'all' && r.round === round)));
    result.push({ ...delta, decision: decide(delta, children.map(r => r.decision)) });
  }
  return result;
}
