import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { readText } from '../eval/run.mjs';
import { practice } from '../eval/global/run.mjs';
import { results, summarize } from '../eval/global/report.mjs';

const read = file => readText(new URL('../eval/global/' + file, import.meta.url));
const rates = { input: 1, output: 4 };

export async function practiceData() {
  const groups = [];
  let digests;
  for (const [fixture, prefix] of [['practice', ''], ['international', 'international-']]) {
    const data = practice(await read(fixture + '.json'));
    const reports = await Promise.all(['coder', 'qwen3'].map(async key =>
      JSON.parse(await read(prefix + key + '.json'))));
    const checked = results(data, reports, rates);
    const lineup = checked.map(({ model, version, digest }) => ({ model, version, digest }));
    digests ??= lineup;
    assert.deepEqual(lineup, digests);
    for (const group of data.groups) {
      const matches = r => r.language === group.language && r.task === group.task;
      const scores = reports.map(({ model, rounds }) => {
        const series = [rounds.flat(), ...rounds].map(records => {
          const rows = records.filter(matches);
          const lost = rows.filter(r => r.baseline.correct && !r.candidate.correct).map(r => r.id);
          const gained = rows.filter(r => !r.baseline.correct && r.candidate.correct).map(r => r.id);
          return { ...summarize(rows, rates), lost, gained };
        });
        return { model, series };
      });
      groups.push({ ...group, scores });
    }
  }
  // Compare answer keys across both fixtures while keeping each run's original order.
  practice(JSON.stringify(groups));
  return groups;
}

export async function practiceScript() {
  const source = JSON.stringify(await practiceData()).replaceAll('<', '\\u003c');
  return 'globalThis.APE_PRACTICE = ' + source + ';\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await writeFile(new URL('../docs/languages/practice-data.js', import.meta.url), await practiceScript());
}
