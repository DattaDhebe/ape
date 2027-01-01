import { interruptions, metered, pairedRestarts } from './coverage.mjs';

// Keep the public scorer independent of the experiment's project and prompts.
const agents = ['codex', 'claude'];
const rounds = [1, 2];
const arms = ['baseline', 'scoped', 'optimized'];
const workloads = ['code', 'extraction', 'classification', 'writing'];
const order = [
  'code-en', 'extraction-es', 'classification-fr', 'writing-en',
  'code-es', 'extraction-fr', 'classification-en', 'writing-es',
  'code-fr', 'extraction-en', 'classification-es', 'writing-fr',
];
const panelSize = agents.length * arms.length * rounds.length * order.length;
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

function validateTrial(r) {
  if (!exact(r, fields) || !order.includes(r.id) || !workloads.includes(r.workload) ||
      typeof r.language !== 'string' || r.id !== r.workload + '-' + r.language ||
      !agents.includes(r.agent) || !rounds.includes(r.round) || !arms.includes(r.arm) ||
      !statuses.includes(r.status) || !flags.every(k => typeof r[k] === 'boolean') ||
      (r.status === 'unmetered' ? !failures.includes(r.failure) : r.failure !== null) ||
      r.active !== (r.arm !== 'baseline') || !Array.isArray(r.calls) || !Array.isArray(r.tools)) {
    throw Error('Invalid trial.');
  }
  const nCalls = r.calls.length + Number(r.status === 'unmetered');
  if (nCalls > 6 || !nCalls && (r.matched || r.status === 'complete')) throw Error('Invalid call count.');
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

export function validate(rows) {
  if (!Array.isArray(rows) || rows.length !== panelSize) throw Error('Expected all ' + panelSize + ' trials.');
  const seen = new Set(), matched = new Map();
  for (const r of rows) {
    validateTrial(r);
    const task = [r.agent, r.round, r.id].join('/'), key = task + '/' + r.arm;
    if (seen.has(key)) throw Error('Duplicate trial.');
    seen.add(key);
    if (matched.has(task) && matched.get(task) !== r.matched) throw Error('Conflicting opening match.');
    matched.set(task, r.matched);
  }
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

function* groups(rows, selected) {
  validate(rows);
  // Match restarts across the selected arms before splitting their shared cache blocks by workload.
  const ordered = rows.filter(r => selected.includes(r.arm)).sort((a, b) =>
    agents.indexOf(a.agent) - agents.indexOf(b.agent) || a.round - b.round ||
    arms.indexOf(a.arm) - arms.indexOf(b.arm) || (a.round === 1 ? 1 : -1) * (order.indexOf(a.id) - order.indexOf(b.id)));
  const gaps = interruptions(ordered);
  for (const agent of agents) for (const workload of [...workloads, 'all']) for (const round of [...rounds, 0]) {
    const paired = pairedRestarts(gaps.filter(g => g.agent === agent && (!round || g.round === round)));
    const group = ordered.filter(r => r.agent === agent && (!round || r.round === round) &&
      (workload === 'all' || workload === r.workload));
    yield { agent, workload, round, paired, group };
  }
}

export function summarize(rows) {
  const result = [];
  for (const { agent, workload, round, group } of groups(rows, arms)) {
    for (const arm of arms) result.push({ agent, workload, round, arm, ...totals(group.filter(r => r.arm === arm)) });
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

export function compare(rows, baseline = 'baseline', optimized = 'optimized') {
  if (!arms.includes(baseline) || arms.indexOf(optimized) <= arms.indexOf(baseline)) throw Error('Invalid comparison.');
  const result = [];
  for (const { agent, workload, round, group, paired } of groups(rows, [baseline, optimized])) {
    const before = group.filter(r => r.arm === baseline), after = group.filter(r => r.arm === optimized);
    const a = totals(before), b = totals(after);
    const savings = k => {
      if (!paired || !a.matched || !b.matched || !(a[k] > 0) || b[k] === null) return null;
      const saved = 1 - b[k] / a[k];
      if (!Number.isFinite(saved)) throw Error('Savings overflow.');
      return saved;
    };
    const delta = { agent, workload, round, baseline, optimized, saved: savings('unit'), fullSaved: savings('fullUnit'),
      gained: before.filter((r, i) => !r.passed && after[i].passed).length,
      lost: before.filter((r, i) => r.passed && !after[i].passed).length };
    // Each pooled result needs both rounds, and each overall result needs all four workloads.
    const children = result.filter(r => r.agent === agent &&
      ((!round && r.workload === workload) || (workload === 'all' && r.round === round)));
    result.push({ ...delta, decision: decide(delta, children.map(r => r.decision)) });
  }
  return result;
}
