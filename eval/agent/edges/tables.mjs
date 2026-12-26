import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { published } from './evidence.mjs';
import { savings } from './report.mjs';

const tokenCount = a => a.input + a.cacheRead + a.cacheWrite + a.output;
const ratio = (n, d) => n !== null && d ? n / d : null;
const change = (a, b) => a && b !== null ? 100 * (b / a - 1) : null;
const decimal = n => n === null ? '' : Number(n.toFixed(10));

// Use paired columns and one row per client, workload, repeat and price.
// No prompts or answers. Undefined prices and deltas stay empty.
export function csv(results) {
  const rows = [];
  for (const r of results) for (const key of ['cost', 'full']) {
    const { baseline: a, optimized: b } = r;
    const row = { agent: r.agent, workload: r.group, round: r.repeat || 'both',
      input_price: key === 'cost' ? 'discounted' : 'full' };
    for (const [name, value] of Object.entries({
      attempts: t => t.attempts,
      first_passes: t => t.passes,
      first_accuracy_pct: t => 100 * t.passes / t.attempts,
      eventual_passes: t => t.passes,
      working_files: t => t.working,
      metered_calls: t => t.calls,
      missing_charges: t => t.unknown,
      fresh_input: t => t.input,
      cache_reads: t => t.cacheRead,
      cache_writes: t => t.cacheWrite,
      output: t => t.output,
      metered_tokens: tokenCount,
      estimated_spend_usd: t => t[key],
      estimated_usd_per_success: t => ratio(t[key], t.passes),
      requested_suites: t => t.manual,
      automatic_suites: t => t.automatic,
      local_trials: t => t.probes,
      suggestions_seen: t => t.hints,
      exact_matches: t => t.adopted,
    })) {
      row[name + '_before'] = decimal(value(a));
      row[name + '_after'] = decimal(value(b));
    }
    row.lost_passes = r.lost;
    row.gained_passes = r.gained;
    row.lost_working_files = r.lostFixes;
    row.accuracy_change_pp = decimal(100 * (b.passes / b.attempts - a.passes / a.attempts));
    row.tokens_change_pct = decimal(a.unknown || b.unknown ? null : change(tokenCount(a), tokenCount(b)));
    row.spend_change_pct = decimal(change(a[key], b[key]));
    const saved = savings(r, key);
    row.savings_per_success_pct = decimal(saved === null ? null : 100 * saved);
    rows.push(row);
  }
  const columns = Object.keys(rows[0]);
  const lines = [columns, ...rows.map(Object.values)];
  for (const row of lines) {
    assert.equal(row.length, columns.length);
    assert.ok(row.every(v => Number.isFinite(v) ||
      typeof v === 'string' && /^(?:[a-z][a-z_]*|)$/.test(v)));
  }
  return lines.map(row => row.join(',')).join('\n') + '\n';
}

export function markdown(results) {
  const names = { all: 'All tasks', code: 'Repairs', extraction: 'Extraction', classification: 'Classification', writing: 'Writing' };
  const dollars = n => n === null ? 'Unknown' : '$' + n.toFixed(6);
  const amount = (a, key) => !a.passes ? 'No passes' : dollars(ratio(a[key], a.passes));
  const savingsText = (r, key) => {
    const pct = savings(r, key);
    return pct === null ? '—' : (100 * pct).toFixed(1) + '%';
  };
  const text = [];
  for (const [agent, title] of [['codex', 'Codex'], ['claude', 'Claude Code']]) {
    text.push('### ' + title, '',
      '| Tasks | First passes | Tokens | Spend | Cost per success | Savings | Full price savings | Lost / gained |',
      '|---|---:|---:|---:|---:|---:|---:|---:|');
    for (const r of results.filter(t => t.agent === agent)) {
      const pair = field => [r.baseline, r.optimized].map(field).join(' → ');
      const title = r.repeat ? '↳ Round ' + r.repeat : '**' + names[r.group] + '**';
      const fields = [title, pair(a => a.passes + '/' + a.attempts),
        pair(a => (a.unknown ? '≥' : '') + tokenCount(a).toLocaleString('en-US')),
        pair(a => dollars(a.cost)), pair(a => amount(a, 'cost')), savingsText(r, 'cost'), savingsText(r, 'full'),
        r.lost + ' / ' + r.gained];
      text.push('| ' + fields.join(' | ') + ' |');
    }
    text.push('');
  }
  return text.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { results } = await published();
  process.stdout.write(process.argv[2] === 'markdown' ? markdown(results) : csv(results));
}
