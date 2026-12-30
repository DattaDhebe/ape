import { assessEvidence } from './evidence.mjs';

export const labels = Object.freeze({ codex: 'Codex', claude: 'Claude Code', pi: 'Pi', qwen: 'Qwen Code', opencode: 'OpenCode' });
export const arms = ['original', 'installed', 'compact'];
export const languages = ['en', 'es', 'fr', 'ja'];
export const ids = ['1','2'].flatMap(n => languages.map(lang => lang + '-' + n));
export const reasons = {
  'qualified': 'Both comparisons cleared 30% in each round and overall.',
  'zero-success': 'At least one round had no passes. Relative savings are inconclusive.',
  'discounted': 'Savings fell below 30% with discounted reads.',
  'full': 'Savings fell below 30% at full input price.',
  'first-decline': 'First-pass accuracy fell.',
  'success-decline': 'Final accuracy fell.',
  'lost': 'A previously correct answer failed.',
  'unmatched': 'Conditions did not match, or usage was missing.',
  'invalid': 'The evidence could not be verified.',
  'controls': 'The request checks did not pass.',
  'unsupported': 'This configuration has no matched evidence.',
  'adapter': 'Evaluated only in the benchmark adapter.',
};

// Twenty integer units per microdollar keep both prices exact until display.
// Every attempt here has a single bill and no retry, tool or setup fee.
export function total(rows) {
  const sum = key => rows.reduce((n, r) => n + (r[key] ?? 0), 0);
  const input = sum('input'), cacheRead = sum('cacheRead'), cacheWrite = sum('cacheWrite'), output = sum('output');
  const first = rows.filter(r => r.passed).length;
  const missing = rows.filter(r => r.status === 'unknown').length;
  const base = 20 * (input + 4 * output) + 25 * cacheWrite;
  return { attempts: rows.length, first, success: first, missing, input, output, cacheRead, cacheWrite,
    tokens: input + cacheRead + cacheWrite + output,
    discounted: missing ? null : base + 2 * cacheRead, full: missing ? null : base + 20 * cacheRead };
}

export function cost(arm, price) {
  return !arm.success || arm[price] == null ? null : arm[price] / 20e6 / arm.success;
}

export function savings(before, after, price) {
  const a = cost(before, price), b = cost(after, price);
  return !a || b === null ? null : 1 - b / a;
}

export function breakdown(rows, agent, round = 0, language = '') {
  const subset = rows.filter(r => r.agent === agent && (!round || r.round === round) &&
    (!language || r.id.startsWith(language + '-')));
  const select = arm => subset.filter(r => r.arm === arm);
  const compact = select('compact');
  const changes = arm => {
    const pairs = select(arm).map(r => [r.passed, compact.find(c => c.id === r.id && c.round === r.round)?.passed]);
    return { lost: pairs.filter(([a, b]) => a && !b).length, gained: pairs.filter(([a, b]) => !a && b).length };
  };
  return { original: total(select('original')), installed: total(select('installed')), compact: total(compact),
    vsOriginal: changes('original'), vsInstalled: changes('installed'),
    matched: subset.every(r => r.matched && r.status !== 'unknown') };
}

export function validRow(r) {
  const owner = r && typeof r.agent === 'string' && Object.hasOwn(labels, r.agent) && [1, 2].includes(r.round) &&
    ids.includes(r.id) && arms.includes(r.arm);
  if (!owner || typeof r.matched !== 'boolean' || typeof r.passed !== 'boolean' ||
      typeof r.changed !== 'boolean' || r.changed && r.arm !== 'compact') return false;
  const units = [r.input, r.cacheRead, r.cacheWrite, r.output, r.extraCost];
  if (r.status === 'unknown') return !r.matched && !r.passed && units.every(n => n === null);
  return units.every(n => Number.isSafeInteger(n) && n >= 0) && r.extraCost === 0 &&
    ['client','verified','metered-exit'].includes(r.status) && !(r.status === 'metered-exit' && r.passed) &&
    r.input > 0 && r.output > 0 &&
    (['codex', 'claude'].includes(r.agent) ? total([r]).tokens < 12288 :
      total([r]).tokens < 24576 && !r.cacheRead && !r.cacheWrite && r.output <= 192);
}

export function decision(data, agent) {
  const reject = (reason, against) => ({ eligible: false, reason, against });
  if (typeof agent !== 'string' || !Object.hasOwn(labels, agent)) return reject('unsupported');
  if (!Array.isArray(data?.rows) || data.rows.some(r => !r || typeof r !== 'object' || Array.isArray(r))) return reject('invalid');
  if (!data || data.unsafe !== 0 || data.controls !== 16 || data.selected !== 8) return reject('controls');
  const rows = data.rows.filter(r => r.agent === agent);
  const key = r => [r.round, r.arm, r.id].join('/');
  if (rows.length !== 48 || !rows.every(validRow) || new Set(rows.map(key)).size !== rows.length ||
      rows.some(r => r.changed !== (r.arm === 'compact'))) return reject('invalid');
  if (!rows.every(r => r.matched && r.status !== 'unknown')) return reject('unmatched');
  const bill = ({attempts, first, success, discounted, full}) =>
    ({attempts, first, successes: success, discounted, full});
  const rounds = [1, 2].map(n => breakdown(rows, agent, n));
  for (const from of ['original', 'installed']) {
    const record = { rounds: rounds.map(r => ({ original: bill(r[from]), optimized: bill(r.compact) })) };
    const verdict = assessEvidence(record);
    if (!verdict.eligible) return reject(verdict.reason, from);
    if (rounds.some(r => (from === 'original' ? r.vsOriginal : r.vsInstalled).lost)) return reject('lost', from);
  }
  if (!['codex', 'claude'].includes(agent)) return reject('adapter');
  return { eligible: true, reason: 'qualified' };
}
