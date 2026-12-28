import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { sha256 } from '../eval/run.mjs';
import { protocol, source } from '../eval/agent/opening-read/run.mjs';
import { summarize } from '../eval/agent/opening-read/summary.mjs';
import { comparison } from '../eval/agent/opening-read/views.mjs';

const setups = { baseline: 'Original', counts: 'APE guide', optimized: 'First read' };
const clients = { codex: 'Codex', claude: 'Claude Code' };
const workloads = { code: 'Repair', extraction: 'Extraction', classification: 'Classification', writing: 'Writing' };

function table(data, before, after) {
  const rows = [
    '## ' + setups[before] + ' → ' + setups[after],
    '',
    '| Agent | Workload | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price | Saved in rounds 1 / 2 |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|',
  ];
  const pct = x => x == null ? '—' : (100 * x).toFixed(1) + '%';
  const money = x => x == null ? '—' : '$' + (Math.round(x * 1e6) / 1e6).toFixed(6);
  const tokens = row => (row.unknown ? '≥' : '') + row.tokens.toLocaleString('en-US');
  for (const [agent, client] of Object.entries(clients)) {
    for (const workload of [undefined, ...Object.keys(workloads)]) {
      const options = { agent, workload, before, after };
      const view = comparison(data, options);
      const { before: a, after: b } = view;
      const full = comparison(data, { ...options, price: 'full' });
      const repeats = [1, 2].map(repeat => pct(comparison(data, { ...options, repeat }).savings));
      const cells = [client + (view.interrupted ? ' †' : ''), workloads[workload] ?? '**All**', a.attempts,
        a.first + ' → ' + b.first, view.lost + ' / ' + view.gained, tokens(a) + ' → ' + tokens(b),
        money(a.costPerSuccess) + ' → ' + money(b.costPerSuccess), pct(view.savings), pct(full.savings),
        repeats.join(' / ')];
      rows.push('| ' + cells.join(' | ') + ' |');
    }
  }
  return rows.join('\n');
}

function markdown(data) {
  return [
    '# First read results by workload',
    '',
    '[Method and limitations](README.md) · [Explore by language and price](https://dattadhebe.github.io/ape/opening-read/#sessions) · [All 144 attempts as CSV](../../../docs/opening-read/attempts.csv)',
    '',
    'Each pair compares the same request and round. Passes count successful deliveries on the first and only attempt. Lost and gained count individual changes, so improvements cannot cancel out regressions. The tables include all model calls, failures and unchanged fallbacks.',
    '',
    'Estimated USD per pass uses discounted cache reads. Saved is the reduction in cost per success. Negative numbers mean higher cost. The full price column gives the same calls no cache discount. The last column shows the two rounds separately with discounted reads. Zero passes or missing usage leave the affected price and comparison undefined (—). A ≥ marks a minimum known total.',
    '',
    '† The pause interrupted a Codex repair under First read in round two. Comparisons involving that setup are inconclusive in round two and overall, even when individual workloads have known prices. Read the [continuation rules](continuation.md). The original and guide-only Codex blocks matched directly.',
    '',
    table(data, 'baseline', 'optimized'), '', table(data, 'baseline', 'counts'), '',
    table(data, 'counts', 'optimized'), '',
  ].join('\n');
}

// Export a single row per attempt, never one copy per comparison. A session
// with a usage gap has only lower bounds, including for the known USD field.
function csv(data) {
  const lines = ['agent,round,workload,language,setup,first_pass,eventual_pass,saved_repair,visible_tests_passed,executable_repair,usage_gap,hit_limit,exit,known_calls,known_fresh,known_cache_read,known_cache_write,known_output,known_extra_usd,known_usd,known_full_price_usd,confirmed_host_reads,first_call_receipts,model_lookups'];
  for (const p of data.pairs) {
    for (const [key, label] of Object.entries(setups)) {
      const row = p[key];
      const { input, output, cacheRead, cacheWrite, extraCost } = row;
      const r = data.rates;
      const price = (read, write) => ((input * r.input + output * r.output +
        cacheRead * read + cacheWrite * write) / 1e6 + extraCost).toFixed(8);
      const graded = p.workload === 'code' && !row.unknown;
      const code = graded ? Number(row.executable) : '';
      const saved = graded ? Number(row.saved) : '';
      const visible = graded && row.saved ? Number(row.visible) : '';
      lines.push([clients[p.agent], p.repeat, p.workload, p.language, label, Number(row.pass), Number(row.pass),
        saved, visible, code, Number(row.unknown), Number(row.limit), Number(row.exit), row.calls, input, cacheRead, cacheWrite, output,
        extraCost, price(r.cacheRead, r.cacheWrite), price(r.input, r.input),
        ...[row.hostReads, row.firstReceipts, row.modelReads].map(n => row.unknown ? '' : n)].join(','));
    }
  }
  return lines.join('\n') + '\n';
}

export async function build() {
  const evidence = await source('evidence.json');
  if (sha256(evidence) !== '3e481903039fa8a746f7832e2fe1ecb19fbfcbecccf8f14975976337fb8d84f7') throw Error('Unrecognized public usage records.');
  const result = summarize(await protocol(), JSON.parse(evidence));
  // Keep all raw evidence in the study. Only anonymous counters and
  // categorical outcomes are needed in the browser. No evaluator runs there.
  const script = '// Generated by scripts/export-opening-results.mjs\n' +
    "'use strict';\nwindow.apeOpeningResults = { comparison: " + comparison.toString() +
    ', data: ' + JSON.stringify(result).replaceAll('<', '\\u003c') + ' };\n';
  return { script, attempts: csv(result), report: markdown(result) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { script, attempts, report } = await build();
  await writeFile(new URL('../docs/opening-read/results.js', import.meta.url), script);
  await writeFile(new URL('../docs/opening-read/attempts.csv', import.meta.url), attempts);
  await writeFile(new URL('../eval/agent/opening-read/results.md', import.meta.url), report);
}
