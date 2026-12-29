import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { comparisons, compare, cost, published } from '../eval/agent/warm-path/report.mjs';

const clients = { codex: 'Codex', claude: 'Claude Code' };
const setups = { baseline: 'Original', installed: 'APE', optimized: 'APE + stable' };
const groups = { all: 'All', code: 'Repair', extraction: 'JSON', classification: 'Label', writing: 'Writing' };
const val = n => n.toLocaleString('en-US');
const pct = n => n === null ? '—' : (100 * n).toFixed(2) + '%';
const usd = n => n === null ? '—' : '$' + n.toFixed(7);
const line = cells => '| ' + cells.join(' | ') + ' |';

export function csv({ trials, rates, full }, positions = false) {
  const lines = ['client,round,id,workload,language,setup,outcome,first_pass,final_pass,input,cache_read,cache_write,output,extra_usd,usd,full_input_usd'];
  if (positions) lines[0] += ',position,cold';
  for (const { agent, repeat, id, workload, language, arm, status, first, success, call, position, cold } of trials) {
    const priced = r => cost({ ...call, success: +success, unknown: 0 }, r).spend.toFixed(8);
    const cells = call ? [call.input, call.cacheRead, call.cacheWrite, call.output, call.extraCost,
      priced(rates), priced(full)] : Array(7).fill('');
    lines.push([agent, repeat, id, workload, language, arm, status === 'complete' ?
      (first ? 'pass' : 'fail') : status, +first, +success, ...cells, ...(positions ? [position, +cold] : [])].join(','));
  }
  return lines.join('\n') + '\n';
}

export function results({ display, rates, full }, balanced = false) {
  const text = [
    balanced ? '# Stable input across groups of four requests' : '# Stable input across independent tasks', '',
    '[Method and replication](README.md) · [Interactive prices and languages](https://dattadhebe.github.io/ape/languages/warm-path.html' +
      (balanced ? '?study=repeat' : '') + ') · [Download 288 attempts](../../../docs/languages/' +
      (balanced ? 'cache-repeat' : 'warm-path') + '.csv)', '',
    'Each client attempted 24 different requests twice in every setup. One attempt per request means first and final results coincide. All estimates count failed attempts. Original uses the existing project rule. APE adds the standard guide. APE + stable also keeps the opening more consistent across requests.', '',
    '## Usage and cost across both rounds', '',
    '| Client | Setup | Correct / 48 | Fresh | Cache reads | Writes | Output | Total tokens | Estimated spend | USD per success | At full input price per success |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
  ];
  const all = display.rows.filter(r => r.language === 'all');
  for (const [client, title] of Object.entries(clients)) {
    const rows = all.filter(r => !r.repeat && r.agent === client && r.workload === 'all');
    for (const [arm, name] of Object.entries(setups)) {
      const v = arm === 'baseline' ? rows[0].baseline : rows.find(r => r.to === arm).optimized;
      const { spend, perSuccess } = cost(v, rates);
      text.push(line([title, name, v.first, ...['input','cacheRead','cacheWrite','output','tokens'].map(k => val(v[k])),
        usd(spend), usd(perSuccess), usd(cost(v, full).perSuccess)]));
    }
  }
  text.push('', '## Matched outcomes by workload', '',
    'Positive savings indicate a lower cost per success. A minus sign means the price rose. A dash means there were no successes or usage was incomplete. A † marks an inconclusive result because a round lacks a defined comparison or the rounds disagree on the 30% and accuracy checks. Each workload has 12 attempts per setup. Gains and losses compare the same request in the same round.', '',
    'The primary rate is $0.10 per million cache reads, $1 for fresh input, $1.25 for writes and $4 for output. Full price uses $1 for all input. No provider bill was incurred. Percentages use unrounded costs.', '');
  for (const [from, to] of comparisons) {
    text.push('### ' + setups[from] + ' → ' + setups[to], '',
      '| Client | Workload | Passes | Lost / gained | Tokens | USD per success | Savings | Round 1 / 2 | Full price | Full round 1 / 2 |',
      '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|');
    const match = all.filter(r => r.from === from && r.to === to);
    for (const r of match.filter(r => !r.repeat)) {
      const pair = fn => [r.baseline, r.optimized].map(fn).join(' → ');
      const rounds = match.filter(o => o.agent === r.agent && o.workload === r.workload && o.repeat);
      const prices = (rate, flag) => [pct(compare(r, rate).savings) + (flag || r.undefinedRound ? ' †' : ''),
        rounds.map(o => pct(compare(o, rate).savings)).join(' / ')];
      text.push(line([clients[r.agent], groups[r.workload], pair(v => v.first), r.lost + ' / ' + r.gained,
        pair(v => val(v.tokens)), pair(v => usd(cost(v, rates).perSuccess)), ...prices(rates, r.inconsistent),
        ...prices(full, r.fullInconsistent)]));
    }
    text.push('');
  }
  text.push('## How cheap would cache reads have to be?', '',
    'This exploratory calculation compares APE + stable against the original project. Each range shows the whole percentages of the fresh input price at which cost per success fell by at least the target in both rounds and pooled, with no lost matched passes. The calls and cache hits stay fixed. A range does not qualify the overall change for release.', '',
    '| Client | Workload | 30% target | 50% stretch |',
    '|---|---|---:|---:|');
  for (const r of all.filter(r => !r.repeat && r.from === 'baseline' && r.to === 'optimized')) {
    const span = xs => r.prices.reason === 'loss' ? 'Lost pass' : r.prices.reason ? 'Undefined' :
      !xs ? 'None' : xs[0] === xs[1] ? xs[0] + '%' : xs[0] + '% to ' + xs[1] + '%';
    text.push(line([clients[r.agent], groups[r.workload], span(r.prices.target), span(r.prices.stretch)]));
  }
  text.push('', '## Changes by language', '',
    'Original → APE + stable, both rounds. Each client has 16 attempts per language. Different requests were written in each language. The dashboard can further separate workloads and rounds.', '',
    '| Client | Language | Passes | Lost / gained | Estimated spend | Savings | Full price |',
    '|---|---|---:|---:|---:|---:|---:|');
  for (const r of display.rows.filter(r => !r.repeat && r.language !== 'all' &&
      r.workload === 'all' && r.from === 'baseline' && r.to === 'optimized')) {
    const a = compare(r, rates);
    text.push(line([clients[r.agent], r.language, r.baseline.first + ' → ' + r.optimized.first,
      r.lost + ' / ' + r.gained, usd(a.a.spend) + ' → ' + usd(a.b.spend), pct(a.savings) + (r.inconsistent || r.undefinedRound ? ' †' : ''),
      pct(compare(r, full).savings) + (r.fullInconsistent || r.undefinedRound ? ' †' : '')]));
  }
  if (balanced) text.push('', 'In this replication, † also flags a reversal in the direction of savings or the change in pass counts across rounds.');
  return text.join('\n') + '\n';
}

export async function build() {
  const data = await published();
  return {
    script: "// Generated by scripts/export-warm-path.mjs\n'use strict';\nconst warmTrial = " +
      JSON.stringify(data.display) + ';\n',
    attempts: csv(data),
    report: results(data),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { script, attempts, report } = await build();
  await writeFile(new URL('../docs/languages/warm-path-data.js', import.meta.url), script);
  await writeFile(new URL('../docs/languages/warm-path.csv', import.meta.url), attempts);
  await writeFile(new URL('../eval/agent/warm-path/results.md', import.meta.url), report);
}
