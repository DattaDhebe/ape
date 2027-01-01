import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readText } from '../../run.mjs';
import { local } from '../collect.mjs';
import { compare, summarize } from '../../../docs/row-hook/score.mjs';
import { interruptions, metered, pairedRestarts } from '../../../docs/row-hook/coverage.mjs';
import { protocol, screen } from './run.mjs';
import { verify } from './review.mjs';

const source = name => new URL(name, import.meta.url);
const agents = { codex: 'Codex', claude: 'Claude Code' };
const arms = { baseline: 'Baseline', optimized: 'Hook' };
const workloads = ['all', 'extraction', 'code', 'classification', 'writing'];
const languages = { en: 'English', es: 'Spanish', fr: 'French' };
const counters = ['input', 'cacheRead', 'cacheWrite', 'output', 'extraCost'];
const sum = (calls, key) => calls.reduce((n, c) => n + c[key], 0);
const number = n => n === null ? 'Unknown' : n.toLocaleString('en-US');
const usd = n => n === null ? 'Unknown' : '$' + n.toFixed(7);
const unit = (r, key) => r.spend !== null && !r.passed ? 'Undefined' : usd(r[key]);
const change = n => n === null ? '—' :
  (100 * Math.abs(n)).toFixed(2) + '%' + (n > 0 ? ' less' : n < 0 ? ' more' : '');
const line = cells => '| ' + cells.join(' | ') + ' |';

// The scorer owns all decisions. This additional accounting is for the
// failure and eligibility breakdowns, which overlap the scored workloads.
export function breakdown(rows) {
  const { measured, missing, ...charges } = metered(rows);
  const passed = rows.filter(r => r.passed).length;
  const known = !missing && passed > 0;
  return {
    attempts: rows.length, passed, matched: rows.filter(r => r.matched).length,
    limits: rows.filter(r => r.status === 'limit').length, missing,
    nCalls: measured + missing, nTools: rows.reduce((n, r) => n + r.tools.length, 0),
    ...Object.fromEntries(Object.entries(charges).map(([k, n]) => [k, missing ? null : n])),
    unit: known ? charges.spend / passed : null, fullUnit: known ? charges.fullSpend / passed : null,
  };
}

function markdown({ rows, selected, controls }, plan) {
  const totals = summarize(rows), changes = compare(rows);
  const coverage = Object.keys(languages).map(lang => selected.filter(id => id.startsWith(lang + '-')).length);
  const counts = coverage.map((n, i) => Object.values(languages)[i] + ' ' + n + '/4').join(', ');
  const text = [
    '# Does attaching one public field reduce cost per success?', '',
    '[Explore the results](https://dattadhebe.github.io/ape/row-hook/) · [Protocol](plan.json) · [Call counters and votes](evidence.json) · [Attempt CSV](../../../docs/row-hook/attempts.csv)', '',
    'Each client ran the same 18 tasks twice per setup. Arrows compare the baseline with the hook. Each session counts once, so first and eventual accuracy are identical. The overall result includes all 12 lookups, two repairs, two classifications and two writing requests per round.', '',
    '| Client | Correct | Model calls | Tool attempts | Cost per success | Change | Full price change | Decision |',
    '|---|---:|---:|---:|---:|---:|---:|---|',
  ];
  for (const [agent, title] of Object.entries(agents)) {
    const pair = totals.filter(r => r.agent === agent && r.workload === 'all' && !r.round);
    const d = changes.find(r => r.agent === agent && r.workload === 'all' && !r.round);
    const both = f => pair.map(f).join(' → ');
    text.push(line([title, both(r => r.passed + '/' + r.attempts), both(r => r.nCalls), both(r => r.nTools),
      both(r => unit(r, 'unit')), change(d.saved), change(d.fullSaved), d.decision]));
  }
  text.push('', '## Coverage and interpretation', '',
    `The hook selected ${selected.length}/12 lookups (${counts}). It attached the correct field each time and stayed inactive on all ${controls} negative controls and six other tasks. A general extraction recommendation requires at least two selections per language. This screen ${coverage.every(n => n >= 2) ? 'met' : 'missed'} that requirement.`, '',
    'The target requires at least 30% lower spend per correct answer at both prices in each round and overall, with no lost passes. The stretch goal is 50%. An overall claim also requires all four workloads to qualify. Language and eligibility splits are descriptive only. Every lookup counts toward extraction, including those where the hook stayed silent.', '',
    `Illustrative USD per million tokens are $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. Full price raises cache reads to $1. Local setup over ${plan.uses} uses and local tools add no provider fees. These estimates exclude grading, probes, electricity, hardware and human time.`, '',
    `All calls count, including corrections and failures. An unfinished session stops after ${plan.limit} calls. Reaching ${number(plan.output)} output tokens or ${number(plan.context)} context tokens also fails the session. A missing charge makes the affected spend and usage unknown. With zero correct answers the unit cost is undefined. A dash withholds changes for missing costs or unmatched opening inputs.`, '');

  for (const [agent, title] of Object.entries(agents)) {
    const subset = rows.filter(r => r.agent === agent);
    text.push('## ' + title, '', '### Both rounds combined', '',
      'Matched counts compare the two opening inputs after removing the hook data and transport IDs. Eligible and fallback rows split extraction using the same task IDs in both setups. Fallback lookups received no attachment. Cache history can still differ between setups.', '',
      '| Group | Setup | Matched | Correct | Calls | Tools | Tokens | Spend | Full spend | Cost per success | Full price per success |',
      '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
    for (const group of [...workloads, 'eligible', 'fallback']) {
      for (const [arm, label] of Object.entries(arms)) {
        const attempts = subset.filter(r => r.arm === arm && (group === 'all' || r.workload === group ||
          (r.workload === 'extraction' && group === (selected.includes(r.id) ? 'eligible' : 'fallback'))));
        const b = breakdown(attempts);
        text.push(line([group, label, b.matched + '/' + b.attempts, b.passed + '/' + b.attempts,
          b.nCalls, b.nTools, number(b.tokens), usd(b.spend), usd(b.fullSpend), unit(b, 'unit'), unit(b, 'fullUnit')]));
      }
    }
    text.push('', '### Metered usage and failures', '',
      'Failure spend is already included in total spend. Calls include dispatches with a missing charge. Tools include unsuccessful attempts.', '',
      '| Setup | Fresh input | Cache reads | Cache writes | Output | Missing charges | Limits | Failed | Failure spend | Full failure spend |',
      '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
    for (const [arm, label] of Object.entries(arms)) {
      const group = subset.filter(r => r.arm === arm);
      const b = breakdown(group), failures = breakdown(group.filter(r => !r.passed));
      text.push(line([label, ...[b.input, b.read, b.write, b.output].map(number), b.missing, b.limits,
        failures.attempts, usd(failures.spend), usd(failures.fullSpend)]));
    }
    const gaps = interruptions(subset);
    if (gaps.length) {
      text.push('', '### Incomplete metering', '',
        'Each missing charge failed its attempt. We retained all earlier calls and never replayed a started task. Any extra cold start can change cache reuse for later tasks.', '',
        pairedRestarts(gaps) ? 'Interruptions and restarts occurred at the same tasks in both setups. Fully metered workloads retain their separate comparisons under these cache conditions.' :
          'Restart positions differed. Treat the comparisons for interrupted rounds as descriptive only.', '');
      for (const gap of gaps) {
        const resume = gap.resumed ? 'Resumed cold at ' + gap.resumed + '.' : 'End of block.';
        text.push('- Round ' + gap.round + ', ' + arms[gap.arm] + ', ' + gap.id + '. ' + resume);
      }
      for (const [arm, label] of Object.entries(arms)) {
        const b = metered(subset.filter(r => r.arm === arm));
        if (b.missing) text.push('', label + ' across both rounds recorded ' + b.measured + ' charges and missed ' +
          b.missing + '. Recorded calls alone used ' + number(b.tokens) + ' tokens and cost an estimated ' +
          usd(b.spend) + ' (' + usd(b.fullSpend) + ' at full price). The total and cost per success remain unknown.');
      }
    }
    text.push('', '### Results by round', '',
      'Lost and gained passes compare the same task in the same round. The language rows cover extraction only.', '',
      '| Workload | Round | Correct | Lost / gained | Calls | Tools | Cost per success | Change | Full price per success | Full price change | Decision |',
      '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|');
    for (const workload of [...workloads, ...Object.keys(languages).map(lang => 'extraction-' + lang)]) {
      const language = languages[workload.split('-')[1]];
      for (const d of changes.filter(r => r.agent === agent && r.workload === workload)) {
        const pair = totals.filter(r => r.agent === agent && r.workload === workload && r.round === d.round);
        const both = f => pair.map(f).join(' → ');
        text.push(line([language || workload, d.round || 'Both', both(r => r.passed + '/' + r.attempts),
          d.lost + ' / ' + d.gained, both(r => r.nCalls), both(r => r.nTools), both(r => unit(r, 'unit')),
          change(d.saved), both(r => unit(r, 'fullUnit')), change(d.fullSaved), language ? 'Descriptive' : d.decision]));
      }
    }
    text.push('');
  }
  return text.join('\n');
}

function csv(rows, reviews, selected) {
  const fields = ['agent', 'id', 'workload', 'language', 'round', 'arm', 'status', 'matched', 'active', 'passed',
    'edited', 'working', 'verified'];
  const lines = rows.map((r, i) => [...fields.map(k => r[k]), selected.includes(r.id), reviews[i],
    r.calls.length + Number(r.status === 'unmetered'), r.tools.length,
    ...counters.map(k => r.status === 'unmetered' ? '' : sum(r.calls, k))].join(','));
  return [[...fields, 'eligible', 'review', 'calls', 'tools', ...counters].join(','), ...lines].join('\n') + '\n';
}

export async function artifacts(evidence) {
  const study = await protocol();
  const { rows, reviews } = verify(evidence, study);
  const { selected } = screen(study);
  const page = { rows, selected, controls: study.controls.length + study.earlier.length };
  return new Map([
    ['evidence.json', JSON.stringify(evidence, null, 2) + '\n'],
    ['results.md', markdown(page, study.plan)],
    ['../../../docs/row-hook/attempts.csv', csv(rows, reviews, selected)],
    ['../../../docs/row-hook/data.mjs', 'export default ' + JSON.stringify(page) + ';\n'],
  ]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2] ?? '--check';
  assert.ok(['--local', '--check'].includes(mode));
  const path = mode === '--local' ? join(local, 'row-hook-evidence.json') : source('evidence.json');
  const files = await artifacts(JSON.parse(await readText(path)));
  for (const [name, data] of files) {
    if (mode === '--check') assert.ok(await readText(source(name)) === data, 'Stale ' + name);
    else await writeFile(source(name), data);
  }
  console.log(mode === '--check' ? 'Verified' : 'Wrote', files.size, 'row hook benchmark files.');
}
