import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../eval/run.mjs';
import { practice } from '../eval/global/run.mjs';
import { summarize, verify } from '../eval/global/report.mjs';

const planHash = '9e66b62af74e0c099f0885c36379c66cf1c6e0ec95743a14c185c8a9c3666c19';
const source = file => readText(new URL('../eval/global/' + file, import.meta.url));
const catalog = [
  ['coder.json', 'Qwen2.5 Coder 7B'],
  ['qwen3.json', 'Qwen3 4B Instruct'],
  ['deepseek.json', 'DeepSeek-R1 1.5B'],
  ['smollm2.json', 'SmolLM2 1.7B'],
  ['phi4-mini.json', 'Phi-4 Mini 3.8B'],
];
const languages = [
  { id:'en', name:'English' }, { id:'hi', name:'Hindi' },
  { id:'ja', name:'Japanese' }, { id:'es', name:'Spanish' },
];
const tasks = [{ id:'classification', name:'Classification' }, { id:'extraction', name:'Extraction' }];

function selections(report, rates) {
  const rows = [];
  for (const round of [0,1,2]) {
    const pairs = round === 0 ? report.rounds.flat() : report.rounds[round - 1];
    for (const language of ['all', ...languages.map(t => t.id)]) {
      for (const task of ['all', ...tasks.map(t => t.id)]) {
        const selected = pairs.filter(r => (language === 'all' || r.language === language) &&
          (task === 'all' || r.task === task));
        rows.push({ round, language, task, ...summarize(selected, rates) });
      }
    }
  }
  return rows;
}

// Calculate every view from the same measured pairs. This function accepts
// normalized text so the verifier can be tested without changing the files.
export async function compareReports(reports, hashes) {
  const raw = await source('model-check.json');
  assert.equal(sha256(raw), planHash, 'Changed practice comparison plan');
  const plan = JSON.parse(raw);
  const tags = [...plan.previous, ...plan.replications];
  assert.equal(tags.length, catalog.length);
  const files = catalog.map(([file]) => file).sort();
  assert.deepEqual(Object.keys(hashes).sort(), files, 'Expected exactly five file hashes');
  assert.deepEqual(Object.keys(reports).sort(), files, 'Expected exactly five reports');
  const fixture = practice(await source('practice.json'));
  for (const [file, hash] of Object.entries(plan.sources)) {
    const actual = file === 'practice.json' ? fixture.fixture : sha256(await source(file));
    assert.equal(actual, hash, 'Changed practice source ' + file);
  }
  const seen = new Set();
  const models = catalog.map(([file, name], i) => {
    assert.equal(sha256(reports[file]), hashes[file], 'Changed public report ' + file);
    const report = JSON.parse(reports[file]);
    assert.equal(report.model, tags[i], 'Wrong model for ' + file);
    assert.equal(report.version, plan.runtime, 'Wrong runtime for ' + file);
    verify(fixture, report);
    assert.ok(!seen.has(report.digest), 'Duplicate model digest');
    seen.add(report.digest);
    return { name, model:report.model, rows:selections(report, plan.rates) };
  });
  return { models, languages, tasks };
}

function pairedCsv(models) {
  // Only fixed names, verified tags, known selectors and numbers reach CSV.
  // Empty unit cost or savings cells mean the comparison is undefined.
  const columns = ['passes','accuracy','truncated','input','output','tokens','spend_usd','usd_per_pass'];
  const header = ['model','name','round','language','task','attempts_per_prompt','lost','gained',
    ...['original','shorter'].flatMap(side => columns.map(key => side + '_' + key)), 'savings_fraction'];
  const values = side => [side.passes, side.accuracy, side.truncated, side.input, side.output,
    side.tokens, side.spend, side.perSuccess];
  const lines = [header.join(',')];
  for (const { model, name, rows } of models) {
    for (const r of rows) {
      lines.push([model, name, r.round, r.language, r.task, r.baseline.attempts, r.lost, r.gained,
        ...values(r.baseline), ...values(r.candidate), r.saved].join(','));
    }
  }
  return lines.join('\n') + '\n';
}

export async function build() {
  const hashes = JSON.parse(await source('model-hashes.json'));
  const reports = Object.fromEntries(await Promise.all(catalog.map(async ([file]) => [file, await source(file)])));
  const study = await compareReports(reports, hashes);
  const script = "'use strict';\nconst modelStudy = " + JSON.stringify(study).replaceAll('<', '\\u003c') + ';\n';
  return { script, csv:pairedCsv(study.models), study };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { script, csv } = await build();
  await writeFile(new URL('../docs/languages/models-data.js', import.meta.url), script);
  await writeFile(new URL('../docs/languages/models.csv', import.meta.url), csv);
}
