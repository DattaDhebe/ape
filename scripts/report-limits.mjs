import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { published as limits } from '../eval/agent/ceiling/report.mjs';
import { published as notes } from '../eval/agent/gloss/run.mjs';

const agents = { codex: 'Codex', claude: 'Claude Code' };
const languages = { all: 'All', en: 'English', ar: 'Arabic', sw: 'Kiswahili' };
const workloads = { all: 'Both tasks', classification: 'Classification', extraction: 'Extraction' };
const price = n => n === null ? '—' : n.toFixed(7);
const saving = n => n === null ? '—' : (n * 100).toFixed(2) + '%';
const number = n => n.toLocaleString('en-US');

export function tables(rows, gloss) {
  const lines = [
    '# ' + (gloss ? 'Kiswahili task note' : 'First response limit') + ' by workload and round',
    '',
    '[Read the study](README.md) · [Explore the comparison](https://dattadhebe.github.io/ape/languages/ceiling.html#' +
      (gloss ? 'gloss' : 'limits') + ') · [Download CSV](../../../docs/languages/' + (gloss ? 'gloss' : 'ceiling') + '.csv)',
    '',
    (gloss ? 'Arrows compare original → bilingual policy. Only Kiswahili receives the note.' :
      'Arrows compare 128 → 16 output tokens on the first call.') +
      ' Each row counts the same tasks on both sides. “Both” pools the rounds. Rows overlap.',
    '',
    'First and final count exact answers. Costs include failures and retries. USD per correct delivery uses discounted cache reads. The last column reprices all input equally. Negative savings mean higher cost. A dash means zero successes on at least one side.',
  ];
  for (const [agent, name] of Object.entries(agents)) {
    for (const [task, title] of Object.entries(workloads)) {
      lines.push('', '## ' + name + ' · ' + title, '',
        '| Language | Round | Tasks | First | Final | First lost / gained | Final lost / gained | Retries | Tokens | Est. USD | USD per success | Savings | Full |',
        '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
      for (const row of rows.filter(r => r.agent === agent && r.task === task)) {
        const pair = (key, print = number) => print(row.baseline[key]) + ' → ' + print(row.optimized[key]);
        lines.push('| ' + [languages[row.language], row.repeat || 'Both', row.baseline.attempts,
          pair('first'), pair('success'), row.firstLost + ' / ' + row.firstGained, row.lost + ' / ' + row.gained,
          pair('retries'), pair('tokens'), pair('spend', price), pair('perSuccess', price),
          saving(row.savings), saving(row.fullSavings)].join(' | ') + ' |');
      }
    }
  }
  return lines.join('\n') + '\n';
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  for (const [study, report] of [['ceiling', limits], ['gloss', notes]]) {
    await writeFile(new URL('../eval/agent/' + study + '/results.md', import.meta.url),
      tables(await report(), study === 'gloss'));
  }
}
