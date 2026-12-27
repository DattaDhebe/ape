import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { readText } from '../run.mjs';
import { parseRates } from '../../optimize.mjs';
import { fixture, schedule, settings } from './run.mjs';

const sides = ['baseline', 'candidate'];
const fields = (row, names) => assert.deepEqual(Object.keys(row).sort(), names.split(' ').sort());
const count = n => Number.isSafeInteger(n) && n > 0;

export function verify(data, report) {
  fields(report, 'model digest version fixture settings rounds');
  assert.match(report.model, /^[a-zA-Z0-9./_:-]+$/);
  assert.match(report.version, /^[a-zA-Z0-9.+_-]+$/);
  assert.match(report.digest, /^[a-f0-9]{64}$/);
  assert.equal(report.fixture, data.fixture, 'Results belong to a different fixture.');
  assert.deepEqual(report.settings, settings);
  assert.ok(Array.isArray(report.rounds) && report.rounds.length === 2);
  for (const [index, rows] of report.rounds.entries()) {
    const order = schedule(data.groups, index + 1);
    assert.ok(Array.isArray(rows) && rows.length === order.length);
    for (const [i, row] of rows.entries()) {
      fields(row, 'language task id baseline candidate');
      const { language, task, item } = order[i];
      assert.deepEqual([row.language, row.task, row.id], [language, task, item.id]);
      for (const side of sides) {
        const r = row[side];
        fields(r, 'input output reason correct');
        assert.ok(count(r.input) && count(r.output) && r.output <= settings.options.num_predict &&
          r.input + r.output <= settings.options.num_ctx, 'Incomplete token counts.');
        assert.ok(['stop', 'length'].includes(r.reason) && typeof r.correct === 'boolean');
        if (r.reason !== 'stop') assert.equal(r.correct, false);
      }
    }
  }
}

export function summarize(rows, rates) {
  assert.ok(rows.length > 0);
  function totals(side) {
    const sum = key => rows.reduce((n, row) => n + Number(row[side][key]), 0);
    const input = sum('input'), output = sum('output'), passes = sum('correct');
    const spend = (rates.input * input + rates.output * output) / 1e6;
    if (!Number.isFinite(spend) || spend < 0) throw Error('Invalid estimated spend.');
    const truncated = rows.filter(row => row[side].reason === 'length').length;
    return { passes, attempts: rows.length, accuracy: passes / rows.length, truncated,
      input, output, tokens: input + output, spend, perSuccess: passes ? spend / passes : null };
  }
  const baseline = totals('baseline'), candidate = totals('candidate');
  const saved = baseline.perSuccess && candidate.perSuccess !== null ?
    1 - candidate.perSuccess / baseline.perSuccess : null;
  const lost = rows.filter(r => r.baseline.correct && !r.candidate.correct).length;
  const gained = rows.filter(r => r.candidate.correct && !r.baseline.correct).length;
  return { baseline, candidate, lost, gained, saved };
}

export function results(data, reports, rates) {
  const seen = new Set();
  return reports.map(report => {
    verify(data, report);
    if (seen.has(report.digest)) throw Error('Choose distinct model digests. An alias repeats the same model.');
    seen.add(report.digest);
    const { rounds, model, version, digest } = report;
    const groups = [...data.groups.map(({ language, task }) => ({ language, task })), { language: 'all', task: 'all' }];
    const rows = [0, 1, 2].flatMap(round => {
      const records = round === 0 ? rounds.flat() : rounds[round - 1];
      return groups.map(({ language, task }, index) => ({
        language, task, round,
        ...summarize(index === data.groups.length ? records :
          records.filter(r => r.language === language && r.task === task), rates),
      }));
    });
    return { model, version, digest, rates, rows };
  });
}

export function markdown(models, both = false) {
  const usd = v => v === null ? '—' : '$' + v.toFixed(6);
  const lines = [];
  for (const { model, rows } of models) {
    lines.push('### ' + model, '',
      '| Language | Task | Round | Passes | Lost / gained | Truncated | Input | Output | Total tokens | Est. spend | Per success |',
      '|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|');
    for (const row of rows) {
      if (row.round && !both) continue;
      const pair = fmt => sides.map(k => fmt(row[k])).join(' → ');
      lines.push('| ' + [row.language, row.task, row.round || 'both',
        pair(a => a.passes + '/' + a.attempts), row.lost + ' / ' + row.gained,
        ...['truncated', 'input', 'output', 'tokens'].map(key => pair(a => a[key].toLocaleString('en-US'))),
        pair(a => usd(a.spend)), pair(a => usd(a.perSuccess))].join(' | ') + ' |');
    }
    lines.push('');
  }
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    cases: { type: 'string' }, rates: { type: 'string', default: '1,4' },
    rounds: { type: 'boolean' }, json: { type: 'boolean' },
  } });
  const files = positionals.length ? positionals :
    ['qwen3.json', 'coder.json'].map(f => new URL(f, import.meta.url));
  const reports = await Promise.all(files.map(async f => JSON.parse(await readText(f))));
  const models = results(await fixture(values.cases), reports, parseRates(values.rates));
  if (values.json) console.log(JSON.stringify(models, null, 2));
  else {
    console.log('Baseline → candidate. Estimated USD per million tokens at ' + values.rates +
      ' for input,output. A dash means no successful answer.\n');
    process.stdout.write(markdown(models, values.rounds));
  }
}
