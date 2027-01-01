import { compare, summarize } from './contract-score.mjs';

export const clients = { codex: 'Codex', claude: 'Claude Code' };
export const labels = { original: 'Original', repeat: 'Repeat', current: 'Current APE', conditional: 'Conditional' };
export const groups = { code: 'Repairs', extraction: 'Extraction', classification: 'Classification', writing: 'Writing', all: 'All tasks' };
export const languages = { en: 'English', es: 'Spanish', fr: 'French', ja: 'Japanese' };
export const digits = value => value == null ? 'Unknown' : value.toLocaleString('en-US');
export const money = value => value == null ? 'Unknown' : '$' + value.toFixed(7);
export const cost = (r, full = false) => !r.passed ? 'Undefined' : money(full ? r.fullUnit : r.unit);
export const percent = value => value == null ? '—' : (value * 100).toFixed(2) + '%';
export const passes = r => r.passed + '/' + r.attempts;
export const key = r => [r.agent, r.workload, r.round].join('/');

// Compare both unchanged projects, including the observed variation
// between them. Keep the deployment check separate from a single delta.
export function analyze(rows) {
  const totals = summarize(rows);
  const differences = [
    ...compare(rows, 'original', 'repeat'), ...compare(rows, 'original', 'current'),
    ...compare(rows), ...compare(rows, 'repeat', 'conditional'), ...compare(rows, 'current', 'conditional'),
  ];
  const checks = [];
  for (const row of totals.filter(r => r.arm === 'conditional' && r.round === 0 && r.workload !== 'all')) {
    const same = differences.filter(r => r.optimized === row.arm && key(r) === key(row));
    const baselines = same.filter(r => r.baseline !== 'current');
    const current = same.find(r => r.baseline === 'current');
    const clear = baselines.every(r => ['target', 'stretch'].includes(r.decision));
    const stretch = baselines.every(r => r.decision === 'stretch');
    const priced = differences.filter(r => r.agent === row.agent && r.workload === row.workload &&
      r.baseline === 'current').every(r => r.saved !== null && r.fullSaved !== null);
    const safe = priced && !current.lost && current.saved >= 0 && current.fullSaved >= 0;
    const qualified = clear && safe;
    const reason = baselines.some(r => r.lost) ? 'Lost a baseline pass' :
      baselines.some(r => r.decision === 'miss') ? 'Below target' :
      !clear || !priced ? 'Inconclusive' : current.lost ? 'Lost a current pass' :
      !safe ? 'Current cost check failed' : stretch ? 'Stretch' : 'Target';
    checks.push({ agent: row.agent, workload: row.workload, qualified, reason });
  }
  return { totals, differences, checks, cleared: checks.filter(r => r.qualified).length };
}

export function diagnostic(rows) {
  const count = predicate => rows.filter(predicate).length;
  const code = rows.filter(r => r.workload === 'code');
  const generated = code.filter(r => r.calls.length);
  return {
    complete: count(r => r.status === 'complete'), limits: count(r => r.status === 'limit'),
    exits: count(r => r.status === 'exit'), missing: count(r => r.status === 'unmetered'),
    plain: count(r => r.kind === 'plain'), working: count(r => r.working),
    fenced: count(r => r.working && r.kind === 'fenced'), wrapped: count(r => r.kind === 'wrapped'),
    repairs: code.length, correct: count(r => r.workload === 'code' && r.passed),
    generated: generated.length === code.length ? generated.reduce((sum, r) => sum + r.calls[0].output, 0) : null,
  };
}
