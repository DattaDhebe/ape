import { metered } from '../row-hook/coverage.mjs';

// Frozen reply-contract design. Keep the browser scorer independent of the task files.
const agents = ['codex', 'claude'];
const workloads = ['code', 'extraction', 'classification', 'writing'];
const languages = ['en', 'es', 'fr', 'ja'];
const rounds = [1, 2, 3, 4];
const arms = ['original', 'repeat', 'current', 'conditional'];
const statuses = ['complete', 'limit', 'exit', 'unmetered'];
const kinds = ['plain', 'fenced', 'other', 'wrapped', 'exact', 'prose', 'failed'];
const units = ['input', 'cacheRead', 'cacheWrite', 'output'];
const count = n => Number.isSafeInteger(n) && n >= 0;

function validateTrial(r) {
  if (!agents.includes(r?.agent) || !arms.includes(r.arm) || !rounds.includes(r.round) ||
      !workloads.includes(r.workload) || !languages.includes(r.language) ||
      r.id !== r.workload + '-' + r.language || !statuses.includes(r.status) || !kinds.includes(r.kind) ||
      !['matched', 'passed', 'working'].every(k => typeof r[k] === 'boolean') ||
      (r.passed && r.status !== 'complete')) throw Error('Invalid trial.');
  if (!Array.isArray(r.calls) || r.calls.length !== Number(r.status !== 'unmetered')) {
    throw Error('Invalid call count.');
  }
  for (const c of r.calls) {
    if (!c || Array.isArray(c) || Object.keys(c).length !== units.length + 1 ||
        !units.every(k => Object.hasOwn(c, k) && count(c[k])) || !c.output ||
        !(c.input + c.cacheRead + c.cacheWrite) || !Object.hasOwn(c, 'extraCost') ||
        !Number.isFinite(c.extraCost) || c.extraCost < 0) throw Error('Invalid charge.');
  }
}

function panel(rows) {
  const size = agents.length * rounds.length * workloads.length * languages.length * arms.length;
  if (!Array.isArray(rows) || rows.length !== size) throw Error('Expected all ' + size + ' trials.');
  const pairs = new Map();
  for (const r of rows) {
    validateTrial(r);
    const key = [r.agent, r.round, r.id].join('/');
    const pair = pairs.get(key) ?? { matched: r.matched };
    if (pair[r.arm]) throw Error('Duplicate trial.');
    if (pair.matched !== r.matched) throw Error('Conflicting match across arms.');
    pair[r.arm] = r;
    pairs.set(key, pair);
  }
  return pairs;
}

function* groups(rows) {
  const pairs = panel(rows);
  for (const agent of agents) for (const workload of [...workloads, 'all']) for (const round of [...rounds, 0]) {
    // Align all arms by the same task and round, regardless of dispatch or input order.
    const group = [];
    for (const n of round ? [round] : rounds) for (const w of workload === 'all' ? workloads : [workload]) {
      for (const l of languages) group.push(pairs.get([agent, n, w + '-' + l].join('/')));
    }
    yield { agent, workload, round, group };
  }
}

function totals(rows) {
  const passed = rows.filter(r => r.passed).length;
  const { measured, missing, input, read, write, output, tokens, spend, fullSpend } = metered(rows);
  if (!count(20 * input + 20 * read + 25 * write + 80 * output) || !Number.isFinite(fullSpend)) {
    throw Error('Cost overflow.');
  }
  // A known subtotal is not the total charge for a panel with gaps.
  const known = value => missing ? null : value;
  return {
    attempts: rows.length, passed, matched: rows.every(r => r.matched), missing, measured,
    input: known(input), read: known(read), write: known(write), output: known(output), tokens: known(tokens),
    spend: known(spend), fullSpend: known(fullSpend),
    unit: passed ? known(spend / passed) : null, fullUnit: passed ? known(fullSpend / passed) : null,
  };
}

export function summarize(rows) {
  const result = [];
  for (const { agent, workload, round, group } of groups(rows)) {
    for (const arm of arms) result.push({ agent, arm, workload, round, ...totals(group.map(p => p[arm])) });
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

export function compare(rows, from = 'original', to = 'conditional') {
  if (!arms.includes(from) || !arms.includes(to) || from === to) throw Error('Expected two distinct arms.');
  const result = [];
  for (const { agent, workload, round, group } of groups(rows)) {
    const a = totals(group.map(p => p[from])), b = totals(group.map(p => p[to]));
    const savings = key => {
      if (!a.matched || !b.matched || !(a[key] > 0) || b[key] === null) return null;
      const saved = 1 - b[key] / a[key];
      if (!Number.isFinite(saved)) throw Error('Savings overflow.');
      return saved;
    };
    const delta = { agent, workload, round, baseline: from, optimized: to,
      gained: group.filter(p => !p[from].passed && p[to].passed).length,
      lost: group.filter(p => p[from].passed && !p[to].passed).length,
      saved: savings('unit'), fullSaved: savings('fullUnit') };
    // Round pools depend on every round. Agent totals also depend on every workload.
    const children = result.filter(r => r.agent === agent &&
      ((!round && r.workload === workload) || (workload === 'all' && r.round === round)));
    result.push({ ...delta, decision: decide(delta, children.map(r => r.decision)) });
  }
  return result;
}
