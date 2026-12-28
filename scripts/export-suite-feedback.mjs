import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { sha256 } from '../eval/run.mjs';
import { protocol, source } from '../eval/agent/suite-feedback/run.mjs';
import { summarize } from '../eval/agent/suite-feedback/summary.mjs';
import { comparison } from '../eval/agent/suite-feedback/views.mjs';

const setups = { baseline: 'Original', counts: 'Guide only', optimized: 'Guide + reporter' };
const clients = { codex: 'Codex', claude: 'Claude Code' };
const workloads = { code: 'Repair', extraction: 'Extraction', classification: 'Classification', writing: 'Writing' };

export function table(data, before, after, labels = setups) {
  const rows = [
    '## ' + labels[before] + ' → ' + labels[after],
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
      const repeats = [1, 2].map(repeat => {
        const round = comparison(data, { ...options, repeat });
        return pct(round.savings) + (round.interrupted ? ' †' : '');
      });
      const cells = [client, workloads[workload] ?? '**All**', a.attempts,
        a.first + ' → ' + b.first, view.lost + ' / ' + view.gained, tokens(a) + ' → ' + tokens(b),
        money(a.costPerSuccess) + ' → ' + money(b.costPerSuccess), pct(view.savings) + (view.inconclusive ? ' †' : ''),
        pct(full.savings) + (full.inconclusive ? ' †' : ''),
        repeats.join(' / ')];
      rows.push('| ' + cells.join(' | ') + ' |');
    }
  }
  return rows.join('\n');
}

function markdown(data) {
  return [
    '# Agent results with the installed regression reporter',
    '',
    '[Method and limitations](README.md) · [Explore by language and price](https://dattadhebe.github.io/ape/reporter/feedback.html) · [All 180 attempts as CSV](../../../docs/reporter/feedback.csv)',
    '',
    'Each pair compares the same request and round. Passes count successful deliveries on the first and only attempt. Lost and gained count individual changes, so improvements cannot cancel out regressions. The tables include all model calls, failures and unchanged fallbacks.',
    '',
    'Estimated USD per pass uses discounted cache reads. Saved is the reduction in cost per success. Negative numbers mean higher cost. The full price column gives the same calls no cache discount. The last column shows the two rounds separately with discounted reads. Zero passes or missing usage leave the affected price and comparison undefined (—). A ≥ marks a minimum known total.',
    '',
    '† Inconclusive at this price. A round lacked a defined comparison, the target decision differed between rounds or an interruption affected the shared model cache. A pooled estimate can still be calculated when a single round had no passes.',
    '',
    table(data, 'baseline', 'optimized'), '', table(data, 'baseline', 'counts'), '',
    table(data, 'counts', 'optimized'), '',
  ].join('\n');
}

// Export a single row per attempt, never one copy per comparison. A session
// with a usage gap has only lower bounds, including for the known USD field.
export function csv(data, labels = setups, extra = []) {
  const lines = ['agent,round,task,workload,language,setup,first_pass,eventual_pass,saved_repair,visible_tests_passed,executable_repair,usage_gap,hit_limit,exit,known_calls,known_fresh,known_cache_read,known_cache_write,known_output,known_extra_usd,known_usd,known_full_price_usd,test_runs,extra_suites,reports_received,test_bytes,model_lookups'];
  for (const [field] of extra) lines[0] += ',' + field;
  for (const p of data.pairs) {
    for (const [key, label] of Object.entries(labels)) {
      const row = p[key];
      const { input, output, cacheRead, cacheWrite, extraCost } = row;
      const r = data.rates;
      const price = (read, write) => ((input * r.input + output * r.output +
        cacheRead * read + cacheWrite * write) / 1e6 + extraCost).toFixed(8);
      const graded = p.workload === 'code' && !row.unknown;
      const code = graded ? Number(row.executable) : '';
      const saved = graded ? Number(row.saved) : '';
      const visible = graded && row.saved ? Number(row.visible) : '';
      lines.push([clients[p.agent], p.repeat, p.id, p.workload, p.language, label, Number(row.pass), Number(row.pass),
        saved, visible, code, Number(row.unknown), Number(row.limit), Number(row.exit), row.calls, input, cacheRead, cacheWrite, output,
        extraCost, price(r.cacheRead, r.cacheWrite), price(r.input, r.input),
        ...[row.checks, row.extraSuites, row.receivedChecks, row.reportBytes, row.modelReads,
          ...extra.map(([, key]) => row[key])].map(n => row.unknown ? '' : n)].join(','));
    }
  }
  return lines.join('\n') + '\n';
}

function figure(data) {
  const rows = Object.entries(clients).map(([agent, name]) => ({ name, ...comparison(data, { agent }) }));
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="912" height="268" viewBox="0 0 912 268" role="img" aria-labelledby="title desc">',
    '<title id="title">Estimated spend and cost per successful task</title>',
    '<desc id="desc">Original project versus the guide and reporter. Each agent completed fewer requests. ' +
      rows.map(r => r.name + ' went from ' + r.before.first + ' to ' + r.after.first + ' passes out of 30.').join(' ') + '</desc>',
    '<style>text{font-family:Arial,sans-serif;fill:#192740;font-size:17px}.muted{fill:#52637e;font-size:15px}.bold{font-weight:700}</style>',
    '<rect width="912" height="268" rx="18" fill="#f4f7fc"/>',
    '<rect x="24" y="21" width="15" height="15" rx="3" fill="#788ba6"/><text x="48" y="34">Original</text>',
    '<rect x="145" y="21" width="15" height="15" rx="3" fill="#5343b6"/><text x="169" y="34">Guide + reporter</text>',
    '<text x="887" y="34" class="muted" text-anchor="end">30 attempts per setup · Estimated USD</text>',
    '<path d="M24 53H888M24 160H888" stroke="#d8e0ee"/>',
    '<text x="24" y="81" class="bold">First passes</text>',
  ];
  for (const [index, row] of rows.entries()) {
    const y = 116 + 84 * index;
    svg.push('<text x="24" y="' + y + '" class="bold">' + row.name + '</text>',
      '<text x="24" y="' + (y + 24) + '">' + row.before.first + ' → ' + row.after.first + ' of 30</text>');
  }
  for (const [field, title, x] of [['knownCost', 'Total spend', 205], ['costPerSuccess', 'Cost per success', 555]]) {
    const max = Math.max(...rows.flatMap(r => [r.before[field], r.after[field]]));
    svg.push('<text class="bold" x="' + x + '" y="81">' + title + '</text>');
    for (const [i, { before, after }] of rows.entries()) {
      const y = 101 + i * 84;
      const trend = after[field] / before[field] - 1;
      const change = (100 * Math.abs(trend)).toFixed(1) + '% ' + (trend > 0 ? 'higher' : 'lower');
      for (const [j, value] of [before[field], after[field]].entries()) {
        if (value == null) throw Error('Do not draw an undefined price.');
        svg.push('<rect x="' + x + '" y="' + (y + j * 20) + '" width="' + (205 * value / max).toFixed(2) +
          '" height="12" rx="4" fill="' + (j ? '#5343b6' : '#788ba6') + '"/>');
      }
      svg.push('<text x="' + (x + 217) + '" y="' + (y + 22) + '" class="bold" style="fill:' +
        (trend > 0 ? '#933413' : '#03664c') + '">' + change + '</text>');
    }
  }
  return [...svg, '</svg>', ''].join('\n');
}

export async function build() {
  const evidence = await source('evidence.json');
  if (sha256(evidence) !== 'a801d79e3c4bd55c50e0814fca8a185fee193488d116d57509869c990c8f6c2f') throw Error('Unrecognized public usage records.');
  const result = summarize(await protocol(), JSON.parse(evidence));
  // Keep all raw evidence in the study. Only anonymous counters and
  // categorical outcomes are needed in the browser. No evaluator runs there.
  const script = '// Generated by scripts/export-suite-feedback.mjs\n' +
    "'use strict';\n" + comparison.toString() + '\nconst suiteFeedback = ' +
    JSON.stringify(result).replaceAll('<', '\\u003c') + ';\n';
  return { script, attempts: csv(result), report: markdown(result), chart: figure(result) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { script, attempts, report, chart } = await build();
  await writeFile(new URL('../assets/agent-savings.svg', import.meta.url), chart);
  await writeFile(new URL('../docs/reporter/feedback-data.js', import.meta.url), script);
  await writeFile(new URL('../docs/reporter/feedback.csv', import.meta.url), attempts);
  await writeFile(new URL('../eval/agent/suite-feedback/results.md', import.meta.url), report);
}
