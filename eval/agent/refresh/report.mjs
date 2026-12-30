import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readText } from '../../run.mjs';
import { units, checkUsage } from '../recurring/protocol.mjs';
import { protocol } from './panel.mjs';
import { folder } from './run.mjs';
import { majority } from './grade.mjs';
import { summarize } from './score.mjs';

const pin = '8d999898e8306a2a124dcd06ae7ff5b13dc14bbcab667148ee22c32a0722a9b7';
const client = { codex: 'Codex', claude: 'Claude Code' };
const columns = ['agent', 'scenario', 'round', 'arm', 'id', 'language', 'workload', 'status', 'matched',
  'pass', 'reason', 'votes', ...units];
const reasons = {
  extraction: ['value', 'fenced', 'format'], code: ['format', 'tests'], writing: ['rubric'], classification: ['label'],
};
const path = name => new URL(name, import.meta.url);
const csvName = '../../../docs/fields/refresh.csv';
const pair = (a, b) => a + ' → ' + b;
const money = n => n === null ? '—' : '$' + n.toFixed(6);
const count = n => n === null ? '—' : n.toLocaleString('en-US');
const pct = n => n === null ? '—' : n.toFixed(2) + '%';
const encode = r => columns.map(k => k === 'votes' ? r.votes.join('/') : r[k]).join(',');

export async function publicRows() {
  const [header, ...lines] = (await readText(path(csvName))).trimEnd().split('\n');
  assert.equal(header, columns.join(','));
  return lines.map(line => {
    const cells = line.split(',');
    assert.equal(cells.length, columns.length);
    const row = Object.fromEntries(columns.map((k, i) => [k, cells[i]]));
    row.votes = row.votes ? row.votes.split('/') : [];
    for (const k of ['pass', 'matched']) row[k] = row[k] === 'true';
    for (const k of ['round', ...units]) row[k] = row[k] === '' ? null : Number(row[k]);
    assert.equal(encode(row), line);
    return row;
  });
}

// Validate against the fixed order. A private log, arbitrary text field or
// unexpected reviewer note must never make its way to the demo or CSV.
export async function validate(rows) {
  const study = await protocol();
  assert.equal(study.planHash, pin);
  assert.equal(rows.length, study.plan.attempts);
  let i = 0;
  for (const b of study.blocks) for (const { tasks } of b.projects) for (const t of tasks) {
    const r = rows[i++];
    assert.deepEqual(Object.keys(r).sort(), columns.slice().sort());
    for (const k of ['agent', 'scenario', 'round', 'arm']) assert.equal(r[k], b[k]);
    for (const k of ['id', 'language', 'workload']) assert.equal(r[k], t[k]);
    assert.equal(typeof r.matched, 'boolean');
    assert.equal(r.status === 'local', b.arm === 'local' && t.direct);
    if (r.status === 'local' || r.status === 'unknown') {
      for (const k of units) assert.equal(r[k], r.status === 'local' ? 0 : null);
      if (r.status === 'unknown') assert.equal(r.matched, false);
    } else {
      assert.ok(r.status === 'client' || r.agent === 'codex' && ['verified', 'metered-exit'].includes(r.status));
      checkUsage(r);
    }
    assert.ok(['empty', 'pass', ...reasons[t.workload]].includes(r.reason));
    if (['metered-exit', 'unknown'].includes(r.status)) assert.equal(r.reason, 'empty');
    assert.equal(r.pass, r.reason === 'pass');
    if (r.workload === 'writing' && r.reason !== 'empty') {
      assert.ok(Array.isArray(r.votes) && r.votes.length === 3);
      for (const v of r.votes) assert.match(v, /^[01]{4}$/);
      assert.equal(r.pass, majority(r.votes));
    } else assert.deepEqual(r.votes, []);
  }
  assert.equal(i, rows.length);
  return study;
}

function results(rows, stats) {
  const md = [
    '# Results with current data attached', '',
    '[Back to the study](README.md) · [448 attempts](' + csvName + ') · ' +
      '[Compare the agents](https://dattadhebe.github.io/ape/fields/#mixed-tasks)', '',
    'Each pair shows agent alone → guarded lookup plus the same agent. Both ran the same 28 requests twice in each scenario. ' +
      'No second attempts. Eventual success equals first-pass success. A gain is a failure that became a pass. A loss is the reverse.', '',
    'Dollar amounts estimate provider-equivalent costs for local Qwen3 4B Instruct. Positive savings mean lower cost. ' +
      'A dash means unknown usage or an undefined ratio. The two read rates are $0.10 and $1 per million tokens. ' +
      'The stricter decision uses both rounds and both rates. See the [decision rule](plan.json) and [scoring code](score.mjs).', '',
  ];
  for (const agent of ['codex', 'claude']) for (const scenario of ['stable', 'changed']) {
    const block = stats.filter(s => s.agent === agent && s.scenario === scenario);
    const main = block.filter(s => s.language === 'all' && s.route === 'all');
    const pooled = main.filter(s => s.round === 'all');
    md.push('## ' + client[agent] + ' · ' + (scenario === 'stable' ? 'Original files' : 'Edited files'), '',
      '| Workload | Passes | Each | Gained / lost | Tokens | Token savings | Decision |',
      '|---|---:|---:|---:|---:|---:|---|');
    for (const { workload, baseline: a, local: b, delta: d } of pooled) {
      md.push(['', workload, pair(a.successes, b.successes), a.attempts, d.gained + ' / ' + d.lost,
        pair(count(a.tokens), count(b.tokens)), pct(d.tokenSavingsPct), d.decision, ''].join(' | ').trim());
    }
    md.push('', '### Cost per success and variation', '',
      '| Workload | Round | Passes | Each | 10% reads | Saved | Full reads | Saved |',
      '|---|---|---:|---:|---:|---:|---:|---:|');
    for (const { workload, round, baseline: a, local: b, delta: d } of main) {
      const price = k => pair(money(a[k].perSuccess), money(b[k].perSuccess));
      md.push(['', workload, round, pair(a.successes, b.successes), a.attempts,
        price('discounted'), pct(d.discountedPct), price('full'), pct(d.fullPct), ''].join(' | ').trim());
    }
    md.push('', '### Where the tokens went', '',
      '| Sample | Setup | New input | Cache reads | Writes | Output | Spend at 10% | Spend at full |',
      '|---|---|---:|---:|---:|---:|---:|---:|');
    for (const s of block.filter(s => s.language === 'all' && s.round === 'all' && s.workload === 'all')) {
      for (const k of ['baseline', 'local']) {
        const a = s[k];
        md.push(['', s.route, k, ...['input', 'cacheRead', 'cacheWrite', 'output'].map(f => count(a[f])),
          money(a.discounted.cost), money(a.full.cost), ''].join(' | ').trim());
      }
    }
    md.push('', '### Direct answers and fallbacks', '',
      'Each sample uses the same tasks on both sides. A direct answer skips a model call. A fallback sends the original request with the same attachment. The second ID has new data only in the edited scenario.', '',
      '| Sample | Passes | Each | Cost per success at 10% | Saved | Cost per success at full | Saved |',
      '|---|---:|---:|---:|---:|---:|---:|');
    const second = summarize(rows.filter(r => r.agent === agent && r.scenario === scenario && r.id.endsWith('-1')))
      .find(s => s.language === 'all' && s.round === 'all' && s.route === 'all' && s.workload === 'all');
    const routes = block.filter(s => s.language === 'all' && s.round === 'all' && s.route !== 'all' &&
      (s.workload === 'all' || s.workload === 'extraction' && s.route === 'fallback'));
    for (const s of [...routes, second]) {
      const { baseline: a, local: b, delta: d } = s;
      const label = s === second ? 'Second ID' : s.workload === 'all' ? s.route : 'Lookup fallback';
      const price = k => pair(money(a[k].perSuccess), money(b[k].perSuccess));
      md.push(['', label, pair(a.successes, b.successes), a.attempts,
        price('discounted'), pct(d.discountedPct), price('full'), pct(d.fullPct), ''].join(' | ').trim());
    }
    const fallback = routes.find(s => s.route === 'fallback' && s.workload === 'all');
    if (fallback.local.tokens !== null && fallback.baseline.tokens !== null) {
      const { baseline: a, local: b } = fallback;
      const diff = k => b[k].cost - a[k].cost;
      const credit = 0.9 * (a.cacheRead - b.cacheRead) / 1e6;
      assert.ok(Math.abs(diff('full') + credit - diff('discounted')) < 1e-10);
      const signed = n => (Math.abs(n) < 1e-10 ? '' : n < 0 ? '−' : '+') + '$' +
        (Math.abs(n) < 1e-10 ? 0 : Math.abs(n)).toFixed(7);
      md.push('', '**Fallback spend change** · ' + signed(diff('full')) + ' at full price, plus ' +
        signed(credit) + ' from the difference in cache discounts, gives ' + signed(diff('discounted')) +
        ' at 10% reads. Positive amounts cost more. This separates the price effect of cache hits from other charges. ' +
        'The first model call can move to a different task when a lookup skips inference.');
    }

    md.push('', '### Languages and failures', '',
      '| Language | Workload | Passes | Each | Gained / lost | Tokens | Saved at 10% | Saved at full |',
      '|---|---|---:|---:|---:|---:|---:|---:|');
    for (const { language, workload, baseline: a, local: b, delta: d } of block.filter(s =>
      s.language !== 'all' && s.route === 'all')) {
      md.push(['', language, workload, pair(a.successes, b.successes), a.attempts, d.gained + ' / ' + d.lost,
        pair(count(a.tokens), count(b.tokens)), pct(d.discountedPct), pct(d.fullPct), ''].join(' | ').trim());
    }
    md.push('');
    for (const arm of ['baseline', 'local']) {
      const sample = rows.filter(r => r.agent === agent && r.scenario === scenario && r.arm === arm);
      const tally = items => Array.from(Map.groupBy(items, r => r.reason), ([k, a]) => k + ' ' + a.length).join(', ');
      md.push('**' + (arm === 'baseline' ? 'Agent alone' : 'With lookup') + '** · ' +
        (tally(sample.filter(r => !r.pass)) || 'All passed') + '. ' + sample.filter(r => !r.matched).length +
        ' unmatched, ' + sample.filter(r => r.status === 'unknown').length + ' with unknown usage.', '');
    }
  }
  return md.join('\n');
}

function demo(rows, stats) {
  const samples = stats.filter(s => s.language === 'all' && s.route === 'all');
  const data = samples.map(s => {
    const { agent, scenario, workload, round, baseline, local, delta } = s;
    const direct = rows.filter(r => r.agent === agent && r.scenario === scenario && r.status === 'local' &&
      (workload === 'all' || r.workload === workload) && (round === 'all' || r.round === round)).length;
    return { agent, scenario, workload, round, direct, baseline, local, delta };
  });
  const route = {};
  for (const scenario of ['stable', 'changed']) {
    route[scenario] = {};
    for (const round of [1, 2]) {
      const slices = rows.filter(r => r.scenario === scenario && r.round === round && r.arm === 'local');
      const sequence = slices.map(r => [r.id.slice(3), r.status === 'local']);
      route[scenario][round] = sequence.slice(0, 7);
      for (let i = 7; i < sequence.length; i += 7) assert.deepEqual(sequence.slice(i, i + 7), route[scenario][round]);
    }
  }
  return '// Generated by eval/agent/refresh/report.mjs from the validated public CSV.\n' +
    'export const route = ' + JSON.stringify(route) + ';\nexport const samples = [\n' +
    data.map(s => '  ' + JSON.stringify(s) + ',').join('\n') + '\n];\n';
}

export async function artifacts(rows) {
  await validate(rows);
  const stats = summarize(rows);
  return new Map([
    [csvName, [columns.join(','), ...rows.map(encode)].join('\n') + '\n'],
    ['results.md', results(rows, stats)],
    ['../../../docs/fields/refresh-data.mjs', demo(rows, stats)],
  ]);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const write = process.argv[2] === '--write';
  if (!write && process.argv[2] !== '--check') throw Error('Use --write or --check.');
  const rows = write ? JSON.parse(await readFile(join(folder, 'results.json'), 'utf8')) : await publicRows();
  for (const [name, body] of await artifacts(rows)) {
    if (write) await writeFile(path(name), body);
    else assert.ok(await readText(path(name)) === body, name);
  }
  console.log(rows.length, 'attempts', write ? 'exported' : 'verified');
}
