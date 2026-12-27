import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { savings } from './report.mjs';

const tokens = a => a.input + a.cacheRead + a.cacheWrite + a.output;
const accuracy = a => 100 * a.passes / a.attempts;
const perSuccess = (a, key) => a.passes && a[key] !== null ? a[key] / a.passes : null;
const change = (before, after) => before && after !== null ? 100 * (after / before - 1) : null;
const decimal = n => n === null ? '' : Number(n.toFixed(10));

// Before and after refer to the named pair. The receipts setup appears on both sides.
export function csv(results) {
  const rows = [];
  for (const r of results) for (const key of ['cost', 'full']) {
    const { baseline: a, optimized: b } = r;
    const row = { agent: r.agent, from: r.from, to: r.to, workload: r.group,
      round: r.repeat || 'both', input_price: key === 'cost' ? 'discounted' : 'full' };
    for (const [name, value] of Object.entries({
      attempts: t => t.attempts,
      first_passes: t => t.passes,
      first_accuracy_pct: accuracy,
      eventual_passes: t => t.passes,
      working_files: t => t.working,
      passes_with_both_checks_observed: t => t.observed,
      metered_calls: t => t.calls,
      missing_charges: t => t.unknown,
      fresh_input: t => t.input,
      cache_reads: t => t.cacheRead,
      cache_writes: t => t.cacheWrite,
      output: t => t.output,
      metered_tokens: tokens,
      estimated_spend_usd: t => t[key],
      estimated_usd_per_success: t => perSuccess(t, key),
      requested_suites: t => t.manual,
      automatic_suites: t => t.automatic,
      local_finishes: t => t.finishes,
    })) {
      row[name + '_before'] = decimal(value(a));
      row[name + '_after'] = decimal(value(b));
    }
    row.lost_passes = r.lost;
    row.gained_passes = r.gained;
    row.lost_working_files = r.lostFixes;
    row.gained_working_files = b.working - a.working + r.lostFixes;
    row.accuracy_change_pp = decimal(accuracy(b) - accuracy(a));
    row.tokens_change_pct = decimal(a.unknown || b.unknown ? null : change(tokens(a), tokens(b)));
    row.spend_change_pct = decimal(change(a[key], b[key]));
    const saved = savings(r, key);
    row.savings_per_success_pct = decimal(saved === null ? null : 100 * saved);
    // These gates require both prices. The pooled gate also requires each round.
    row.meets_target = Number(r.threshold);
    row.meets_stretch = Number(r.stretch);
    rows.push(row);
  }
  const columns = Object.keys(rows[0]);
  const lines = [columns, ...rows.map(Object.values)];
  for (const line of lines) {
    assert.equal(line.length, columns.length);
    assert.ok(line.every(v => Number.isFinite(v) ||
      typeof v === 'string' && /^(?:[a-z][a-z_]*|)$/.test(v)));
  }
  return lines.map(line => line.join(',')).join('\n') + '\n';
}

export function markdown(results) {
  const dollars = n => n === null ? 'Unknown' : '$' + n.toFixed(6);
  const price = (a, key) => a.passes ? dollars(perSuccess(a, key)) : 'No passes';
  const text = [];
  for (const [agent, title] of [['codex', 'Codex'], ['claude', 'Claude Code']]) {
    const pooled = results.filter(r => r.agent === agent && r.group === 'all' && !r.repeat);
    const pair = (from, to) => pooled.find(r => r.from === from && r.to === to);
    const receipts = pair('baseline', 'receipts');
    const finish = pair('baseline', 'optimized');
    const incremental = pair('receipts', 'optimized');
    assert.deepEqual(receipts.baseline, finish.baseline);
    assert.deepEqual(receipts.optimized, incremental.baseline);
    assert.deepEqual(finish.optimized, incremental.optimized);
    const setups = [finish.baseline, receipts.optimized, finish.optimized];
    const metric = (label, show) => '| ' + [label, ...setups.map(show)].join(' | ') + ' |';
    text.push('### ' + title, '',
      '| Both rounds | Agent alone | Receipts | Local finish |',
      '|---|---:|---:|---:|',
      metric('First passes', a => a.passes + '/' + a.attempts + ' (' + accuracy(a).toFixed(1) + '%)'),
      metric('Working repairs', a => a.working),
      metric('Model calls', a => a.calls),
      metric('Local replies', a => a.finishes),
      metric('Metered tokens', a => (a.unknown ? '≥' : '') + tokens(a).toLocaleString('en-US')),
      metric('Estimated spend', a => dollars(a.cost)),
      metric('Cost per success', a => price(a, 'cost')),
      metric('Spend at full input price', a => dollars(a.full)),
      metric('Cost per success at full input price', a => price(a, 'full')), '');
  }
  return text.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { published } = await import('./evidence.mjs');
  const { results } = await published();
  process.stdout.write(process.argv[2] === 'markdown' ? markdown(results) : csv(results));
}
