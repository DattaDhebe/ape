import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { protocol, source } from './run.mjs';
import { summarize } from '../../../scripts/export-signal.mjs';
import math from '../../../docs/reporter/signal-stat.js';

const money = n => n === null ? '—' : '$' + n.toFixed(6);
const percentage = n => n === null ? '—' : (n * 100).toFixed(1) + '%';
const visits = ['Both', 'First', 'Second'];
const names = { all: 'Combined', code: 'Repair', extraction: 'Extraction', classification: 'Classification', writing: 'Writing' };
const policies = ['Manual', 'Counts', 'Example'];
const tuple = (rows, fn) => rows.map(fn).join(' / ');
const triplet = (rows, key) => tuple(rows, s => s[key]);

export async function tables() {
  const study = await protocol();
  const evidence = JSON.parse(await source('evidence.json'));
  const data = summarize(study, evidence);
  const lines = [
    '# Cost, first passes and test delivery',
    '',
    '[Study design and interpretation](README.md) · [Interactive comparison](https://dattadhebe.github.io/ape/reporter/signal.html) · [Anonymous observations](evidence.json)',
    '',
    'Each three-part entry reads **Manual / Counts / Example**. Manual runs tests on request. Counts adds automatic checks on the first full read and first accepted save. Example adds one public failure to the first read. Both repeats include the same projects. Each attempt has a single delivery, so first and eventual success counts coincide.',
    '',
    'Cost per pass divides estimated spend on every attempt by successes. A dash means zero successes or missing usage. An asterisk marks an interrupted repeat or a pair of repeats containing one. Its cache history changed, so even fully priced comparisons for that client and period are inconclusive. Missing charges leave recorded usage as lower bounds.',
    '',
    'Positive savings indicate lower estimated cost per pass. A † marks an inconclusive estimate due to an interruption, missing feedback or disagreement on the target between repeats. Combined rows describe only this mix. The example versus counts comparison is secondary and inherits uncertainty from either comparison with manual testing. Counts always ran second.',
  ];
  for (const [agent, label] of [['codex', 'Codex'], ['claude', 'Claude Code']]) {
    lines.push('', '## ' + label);
    const stats = (work, round, price = 'observed') => math.signalStats(data, agent, work, round, price);
    for (const [price, title] of [['observed', 'Discounted cache reads'], ['cold', 'All input at full price']]) {
      lines.push('', '### ' + title, '',
        '| Repeat | Task | First passes | Attempts per setup | USD per pass | Manual → Counts | Manual → Example | Counts → Example |',
        '| --- | --- | --- | ---: | --- | ---: | ---: | ---: |');
      for (const [round, name] of visits.entries()) {
        const broken = stats('all', round, price).sides.some(s => s.unknownCalls);
        for (const [work, task] of Object.entries(names)) {
          const { sides, savings, flagged } = stats(work, round, price);
          lines.push('| ' + [name + (broken ? ' *' : ''), task, triplet(sides, 'first'), sides[0].attempts,
            tuple(sides, s => money(s.costPerSuccess)),
            ...savings.map((v, i) => percentage(v) + (flagged[i] && v !== null ? ' †' : ''))].join(' | ') + ' |');
        }
      }
    }
    lines.push('', '### Usage across all attempts', '',
      '| Task | Setup | Metered calls | Missing charges | Fresh input | Cache reads | Cache writes | Output | Known USD with discount |',
      '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const [work, task] of Object.entries(names)) {
      for (const [i, s] of stats(work, 0).sides.entries()) {
        lines.push('| ' + [task, policies[i], s.calls, s.unknownCalls, s.input, s.cacheRead, s.cacheWrite, s.output,
          (s.unknownCalls ? '≥ ' : '') + money(s.variableCost)].join(' | ') + ' |');
      }
    }
    lines.push('', '### Matched first passes', '',
      'Each cell counts **gains / losses** on the same project and repeat. Equal pass totals can hide regressions.', '',
      '| Task | Manual → Counts | Manual → Example | Counts → Example |',
      '| --- | ---: | ---: | ---: |');
    for (const [work, task] of Object.entries(names)) {
      const { gained, lost } = stats(work, 0);
      lines.push('| ' + [task, ...gained.map((n, i) => n + ' / ' + lost[i])].join(' | ') + ' |');
    }
    lines.push('', '### Repair outcomes', '',
      'Working code passes all ten tests. A passing final test report is a separate requirement. A timely example arrived by the call proposing the first accepted edit. A dash in that column means the case was unavailable in that setup. The last column is a diagnostic added after collection. It divides estimated repair spending with discounted cache reads by working files, regardless of missing test reports.', '',
      '| Repeat | Setup | Manual checks | Starting reports seen / sent | Timely examples | First-save reports seen / sent | Working code | Passing final reports | Verified repairs | USD per working file |',
      '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const [round, name] of visits.entries()) {
      for (const [i, s] of stats('code', round).sides.entries()) {
        lines.push('| ' + [name, policies[i], s.manual, s.seen + ' / ' + s.attached, i === 2 ? s.beforeEdit : '—',
          s.savedSeen + ' / ' + s.savedChecks, s.executable, s.after, s.first, money(s.costPerWorkingFile)].join(' | ') + ' |');
      }
    }
    lines.push('', '### How much did verification depend on automatic reports?', '',
      'Three repairs per repeat require a failed test before editing. We count automatic reports on those projects only when received in time for the first edit. The last column removes automatic reports from the same sessions and checks which verified repairs still have sufficient evidence. This cannot predict how the agent would have acted without feedback.', '',
      '| Repeat | Setup | Timely automatic reports when required | Verified repairs | Still verified using manual reports |',
      '| --- | --- | ---: | ---: | ---: |');
    for (const [round, name] of visits.entries()) {
      for (const [i, s] of stats('code', round).sides.entries()) {
        lines.push('| ' + [name, policies[i], i ? s.requestedEarly : '—', s.first, s.manualCredit].join(' | ') + ' |');
      }
    }
    lines.push('', '### Each repair by project number', '',
      'These outcomes use the recorded final file. A working file can fail delivery because of missing test evidence or a session limit. An interruption leaves the final file ungraded.', '',
      '| Project | Repeat | Manual | Counts | Example | Timely example |',
      '| --- | --- | --- | --- | --- | --- |');
    const outcome = a => a.unknown ? 'Interrupted' : a.pass ? 'Verified' :
      a.working ? 'Working only' : 'No working fix';
    for (const row of data.agents[agent].rows.filter(t => t.workload === 'code')) {
      lines.push('| ' + [row.number, row.repeat, ...row.arms.map(outcome),
        row.arms[2].unknown ? 'Unknown' : row.arms[2].early ? 'Yes' : 'No'].join(' | ') + ' |');
    }
  }
  return lines.join('\n') + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await writeFile(new URL('results.md', import.meta.url), await tables());
}
