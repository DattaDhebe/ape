import math from '../../../docs/reporter/preview-math.js';

const money = n => math.previewMoney(n, '—');
const percentage = n => n === null ? '—' : (n * 100).toFixed(1) + '%';
const visits = ['Both', 'First', 'Second'];
const names = { all: 'Combined', code: 'Repair', extraction: 'Extraction', classification: 'Classification', writing: 'Writing' };
const policies = ['Manual', 'Read', 'Preview'];
const tuple = (rows, fn) => rows.map(fn).join(' / ');
const triplet = (rows, key) => tuple(rows, s => s[key]);

// Attribute the whole model call to the phase in which the agent proposed
// an accepted edit. Include abandoned sessions even when they never saved.
export function repairPhases(data, agent, round, cache) {
  const tasks = data.agents[agent].rows.filter(t => t.workload === 'code' && (!round || t.repeat === round));
  const sides = math.previewStats(data, agent, 'code', round, cache).sides;
  return sides.map((s, i) => {
    const totals = { before: 0, edit: 0, later: 0, noSave: 0, unknown: 0 };
    for (const { arms } of tasks) {
      const a = arms[i];
      if (a.unknown) totals.unknown += a.calls;
      else if (!a.saves) totals.noSave += a.calls;
      else {
        totals.before += a.toSave - 1;
        totals.edit++;
        totals.later += a.calls - a.toSave;
      }
    }
    if (Object.values(totals).reduce((n, v) => n + v, 0) !== s.calls ||
        totals.edit !== s.saves || totals.before + totals.edit !== s.toSave) throw new Error('Unmatched repair calls.');
    return totals;
  });
}

export function tables(data) {
  const lines = [
    '# Cost, first passes and test delivery',
    '',
    '[Study design and interpretation](README.md) · [Interactive comparison](https://dattadhebe.github.io/ape/reporter/preview.html) · [Anonymous observations](evidence.json)',
    '',
    'Each group reads **Manual / Read / Preview**. Manual tests on demand. Read adds test counts and an approved failure to the first full target read and checks the first save. Preview brings the source and starting result forward to the first listing when possible. Each attempt has one delivery, so first and eventual success counts coincide.',
    '',
    'Cost per pass divides estimated spend on every attempt by successes. A dash means zero successes or missing usage. An asterisk marks an interrupted repeat or a pair of repeats containing one. Its cache history changed, so even fully priced comparisons for that client and period are inconclusive. Missing charges leave recorded usage as lower bounds.',
    '',
    'Positive savings indicate lower estimated cost per pass. A † marks an inconclusive estimate due to an interruption, missing feedback or disagreement on the target between repeats. Combined rows describe only this mix. The comparison of Preview with Read inherits uncertainty from either comparison with manual testing. Read always ran second.',
  ];
  for (const [agent, label] of [['codex', 'Codex'], ['claude', 'Claude Code']]) {
    lines.push('', '## ' + label);
    const stats = (work, round, price = 'observed') => math.previewStats(data, agent, work, round, price);
    for (const [price, title] of [['observed', 'Discounted cache reads'], ['cold', 'All input at full price']]) {
      lines.push('', '### ' + title, '',
        '| Repeat | Task | First passes | Attempts per setup | USD per pass | Manual → Read | Manual → Preview | Read → Preview |',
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
      '| Task | Manual → Read | Manual → Preview | Read → Preview |',
      '| --- | ---: | ---: | ---: |');
    for (const [work, task] of Object.entries(names)) {
      const { gained, lost } = stats(work, 0);
      lines.push('| ' + [task, ...gained.map((n, i) => n + ' / ' + lost[i])].join(' | ') + ' |');
    }
    lines.push('', '### File reads and saves', '',
      'Full reads count explicit full reads of the repair file, including rereads. A preview is timely if received by the call proposing the first accepted save. Calls to first save include that call and only trials with an accepted save. All model calls, including attempts without a save, enter costs above. Interrupted tool histories are unavailable.', '',
      '| Repeat | Setup | Full reads | Previews received / sent | Timely previews | Attempts with a save | Calls to first save | All metered repair calls |',
      '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const [round, name] of visits.entries()) {
      for (const [i, s] of stats('code', round).sides.entries()) {
        lines.push('| ' + [name, policies[i], s.fullReads, s.previewsSeen + ' / ' + s.listings, s.timelyPreviews,
          s.saves, s.toSave, s.calls].join(' | ') + ' |');
      }
    }
    lines.push('', '### Where the model calls went', '',
      'Every metered repair call appears once. Before counts calls preceding the one that proposed the first accepted edit. Later includes verification and subsequent edit attempts. Calls on attempts with no successful save have their own column. Interrupted sessions lack a complete tool history, so their known calls stay unassigned.', '',
      '| Repeat | Setup | Before | First edit | Later | No save | Unassigned |',
      '| --- | --- | ---: | ---: | ---: | ---: | ---: |');
    for (const [round, name] of visits.entries()) {
      for (const [i, t] of repairPhases(data, agent, round, 'observed').entries()) {
        lines.push('| ' + [name, policies[i], t.before, t.edit, t.later, t.noSave, t.unknown].join(' | ') + ' |');
      }
    }
    lines.push('', '### Repair outcomes', '',
      'Working code passes all ten tests. A passing final test report is a separate requirement. Starting reports can arrive with an approved listing or a read. The last column divides estimated repair spending with discounted cache reads by working files, regardless of missing test reports.', '',
      '| Repeat | Setup | Manual checks | Starting reports seen / sent | First-save reports seen / sent | Passed public only | Working code | Passing final reports | Verified repairs | USD per working file |',
      '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const [round, name] of visits.entries()) {
      for (const [i, s] of stats('code', round).sides.entries()) {
        lines.push('| ' + [name, policies[i], s.manual, s.seen + ' / ' + s.attached,
          s.savedSeen + ' / ' + s.savedChecks, s.publicOnly, s.executable, s.after, s.first, money(s.costPerWorkingFile)].join(' | ') + ' |');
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
      '| Project | Repeat | Manual | Read | Preview | Timely preview |',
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
