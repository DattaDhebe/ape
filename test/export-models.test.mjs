import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { readText, sha256 } from '../eval/run.mjs';
import { build, compareReports } from '../scripts/export-models.mjs';

const read = path => readText(new URL('../' + path, import.meta.url));
const source = file => read('eval/global/' + file);
const files = ['coder.json','qwen3.json','deepseek.json','smollm2.json','phi4-mini.json'];
const reports = async () => Object.fromEntries(await Promise.all(files.map(async file => [file,await source(file)])));

test('five pinned local model reports regenerate both public files without prompt or reply data', async () => {
  const { study, script, csv } = await build();
  assert.equal(await read('docs/languages/models-data.js'),script);
  assert.equal(await read('docs/languages/models.csv'),csv);
  assert.deepEqual(JSON.parse(runInNewContext(script + 'JSON.stringify(modelStudy)')),study);
  assert.deepEqual(study.models.map(m => m.name), [
    'Qwen2.5 Coder 7B','Qwen3 4B Instruct','DeepSeek-R1 1.5B','SmolLM2 1.7B','Phi-4 Mini 3.8B',
  ]);
  const plan = JSON.parse(await source('model-check.json'));
  assert.deepEqual(study.models.map(m => m.model),[...plan.previous,...plan.replications]);
  assert.deepEqual(study.languages.map(t => t.id).sort(),['en','es','hi','ja']);
  assert.deepEqual(study.tasks.map(t => t.id).sort(),['classification','extraction']);
  assert.doesNotMatch(script, /<|"(?:messages|request|answer|expected|content|prompt|response|digest)"\s*:/);
  assert.doesNotMatch(script + csv, /NaN|Infinity|undefined|\.agent-local|ORD-0042/);
});

test('every chart and CSV row prices all attempts and counts both gains and losses on matching pairs', async () => {
  const { study, csv } = await build();
  const [head,...lines] = csv.trimEnd().split('\n');
  assert.equal(lines.length,225);
  const keys = head.split(',');
  assert.equal(keys.length,new Set(keys).size);
  for (const [i,model] of study.models.entries()) {
    const report = JSON.parse(await source(files[i]));
    assert.equal(report.model,model.model);
    assert.equal(report.rounds.flat().length,64);
    assert.equal(model.rows.length,45);
    assert.equal(new Set(model.rows.map(r => [r.round,r.language,r.task].join('/'))).size,45);
    for (const r of model.rows) {
      const parts = lines.shift().split(',');
      assert.equal(parts.length,keys.length);
      const cells = Object.fromEntries(keys.map((key,j) => [key, parts[j]]));
      assert.deepEqual([cells.model,cells.name,+cells.round,cells.language,cells.task],
        [model.model,model.name,r.round,r.language,r.task]);
      const records = report.rounds.flatMap((rows,k) => r.round && r.round !== k+1 ? [] : rows)
        .filter(t => (r.language === 'all' || t.language === r.language) && (r.task === 'all' || t.task === r.task));
      const attempts = 4 * (r.round ? 1 : 2) * (r.language === 'all' ? 4 : 1) * (r.task === 'all' ? 2 : 1);
      assert.equal(records.length,attempts);
      assert.equal(+cells.attempts_per_prompt,attempts);
      assert.equal(r.lost,records.filter(t => t.baseline.correct && !t.candidate.correct).length);
      assert.equal(r.gained,records.filter(t => !t.baseline.correct && t.candidate.correct).length);
      assert.deepEqual([+cells.lost,+cells.gained],[r.lost,r.gained]);
      for (const [key,prefix] of [['baseline','original_'],['candidate','shorter_']]) {
        const side = records.map(t => t[key]);
        const sum = field => side.reduce((n,t) => n+t[field],0);
        const passes = side.filter(t => t.correct).length;
        const truncated = side.filter(t => t.reason === 'length').length;
        const input = sum('input'), output = sum('output');
        const spend = (input + 4*output) / 1e6;
        const perSuccess = passes ? spend / passes : null;
        assert.deepEqual(r[key],{ attempts, passes, truncated, input, output, tokens:input+output,
          spend, perSuccess, accuracy:passes/attempts });
        for (const metric of ['passes','accuracy','truncated','input','output','tokens']) {
          assert.equal(cells[prefix+metric],String(r[key][metric]));
        }
        assert.equal(cells[prefix+'spend_usd'], String(spend));
        assert.equal(cells[prefix+'usd_per_pass'], String(perSuccess ?? ''));
      }
      const expected = r.baseline.passes && r.candidate.passes ?
        1 - r.candidate.perSuccess / r.baseline.perSuccess : null;
      assert.equal(r.saved,expected);
      assert.equal(cells.savings_fraction,String(expected ?? ''));
    }
  }
});

test('the exporter rejects unapproved files, changed reports and inconsistent evidence even with recalculated hashes', async () => {
  const originals = await reports();
  const hashes = JSON.parse(await source('model-hashes.json'));
  await assert.rejects(compareReports({ ...originals, 'extra.json':'{}' }, hashes),/exactly five reports/);
  const partial = { ...hashes };
  delete partial['coder.json'];
  await assert.rejects(compareReports(originals,partial),/exactly five file hashes/);
  await assert.rejects(compareReports({ ...originals, 'coder.json':'{}' },hashes),/Changed public report/);
  const other = JSON.parse(originals['coder.json']);
  for (const edit of [
    r => r.digest = other.digest,
    r => r.model = other.model,
    r => r.version = '0.0.0',
    r => r.settings.options.temperature = 1,
    r => r.rounds[0].pop(),
    r => r.rounds[1].reverse(),
    r => r.rounds[0][0].baseline.output = 0,
    r => r.rounds[0][0].candidate.content = 'extra',
  ]) {
    const report = JSON.parse(originals['qwen3.json']);
    edit(report);
    const changed = JSON.stringify(report);
    await assert.rejects(compareReports({ ...originals, 'qwen3.json':changed },
      { ...hashes, 'qwen3.json':sha256(changed) }));
  }
});
