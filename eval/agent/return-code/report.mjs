import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readText } from '../../run.mjs';
import { local } from '../collect.mjs';
import { units } from '../recurring/protocol.mjs';
import * as initial from './panel.mjs';
import * as structural from '../plain-reply/panel.mjs';
import { plainRepair } from '../../../profiles/plain-function.mjs';
import { replySignature } from '../../../profiles/function-reply.mjs';
import { validate, summarize } from './score.mjs';
import { tables } from './tables.mjs';

const studies = {
  'return-code': { panel: initial, match: plainRepair, pin: '01f7195c322443e3ee5d1dcad38877bafc335cee0b516dfc29a77d682d57961e' },
  'plain-reply': { panel: structural, match: replySignature, pin: 'fa3cc0079b8a55e52bb9839355687a4ad531eb7514f901467e143a8041672459' },
};
const file = (id, name) => new URL('../' + id + '/' + name, import.meta.url);
const fields = ['candidate', 'matched', 'code', 'passed', 'changed', 'delivered'];
const columns = ['agent', 'round', 'arm', 'id', 'status', 'kind', ...fields, ...units];
const line = r => columns.map(k => r[k]).join(',');

export async function publicRows(id) {
  assert.ok(Object.hasOwn(studies, id));
  const [header, ...lines] = (await readText(file(id, 'attempts.csv'))).trimEnd().split('\n');
  assert.equal(header, columns.join(','));
  return lines.map(text => {
    const cells = text.split(',');
    assert.equal(columns.length, cells.length);
    const row = Object.fromEntries(columns.map((k, i) => [k, cells[i]]));
    for (const k of fields) row[k] = row[k] === 'true';
    for (const k of ['round', ...units]) row[k] = row[k] === '' ? null : Number(row[k]);
    assert.equal(line(row), text);
    return row;
  });
}

function view(rows, sample) {
  const result = {};
  for (const name of ['original', 'replicate', 'raw', 'candidate']) {
    const a = sample[name];
    const arm = ['candidate', 'raw'].includes(name) ? 'installed' : name;
    const calls = rows.filter(r => r.arm === arm);
    assert.equal(calls.length, a.attempts);
    const working = calls.filter(r => r.code).length;
    const syntax = working - a.successes;
    const wrong = calls.length - working;
    const fenced = calls.filter(r => r.kind === 'fenced' && !r.code).length;
    const plain = calls.filter(r => r.kind === 'plain' && !r.code).length;
    assert.ok(syntax >= 0 && wrong >= fenced + plain);
    result[name] = { total: a.attempts, passes: a.successes, syntax, wrong, fenced, plain, tokens: a.tokens,
      reads: a.cacheRead, discounted: a.discounted, full: a.full };
  }
  return { ...result, wins: sample.vsOriginal.gained, losses: sample.vsOriginal.lost,
    repeatGains: sample.variation.gained, repeatLosses: sample.variation.lost, changed: sample.changed, failed: sample.wrong };
}

export async function artifacts(id, rows) {
  const { panel, match, pin } = studies[id];
  const study = await panel.protocol();
  assert.equal(study.planHash, pin);
  validate(study, rows);
  const screen = await panel.screen(study);
  const expected = new Map(study.tasks.map(t => [t.id, !!match(t.request)]));
  for (const row of rows) assert.equal(row.candidate, expected.get(row.id));
  const summaries = {}, clients = {};
  for (const agent of ['codex', 'claude']) {
    const subset = rows.filter(r => r.agent === agent);
    const summary = summarize(subset, screen);
    summaries[agent] = summary;
    const { all, rounds, byLanguage, decision, supported } = summary;
    const samples = { all: view(subset, all) };
    for (const [i, round] of rounds.entries()) samples[i + 1] = view(subset.filter(r => r.round === i + 1), round);
    for (const [lang, sample] of Object.entries(byLanguage)) {
      samples[lang] = view(subset.filter(r => r.id.startsWith(lang + '-')), sample);
    }
    clients[agent] = { samples, decision, supported };
  }
  const coverage = Object.fromEntries(['all', 'en', 'es', 'fr', 'ja'].map(lang => {
    const tasks = study.tasks.filter(t => lang === 'all' || t.language === lang);
    return [lang, [tasks.filter(t => expected.get(t.id)).length, tasks.length]];
  }));
  const data = { clients, coverage, unsafe: screen.unsafe };
  const demo = '// Generated from the public attempts by eval/agent/return-code/report.mjs.\n' +
    'export default ' + JSON.stringify(data) + ';\n';
  const files = new Map([
    ['attempts.csv', [columns.join(','), ...rows.map(line)].join('\n') + '\n'],
    ['results.md', tables(rows, summaries)],
    ['../../../docs/fields/' + id + '-data.mjs', demo],
  ]);
  return { files, summaries, screen };
}

async function main(id, action) {
  assert.ok(Object.hasOwn(studies, id) && ['--write', '--check'].includes(action));
  const write = action === '--write';
  const rows = write ? JSON.parse(await readFile(join(local, id, 'scores.json'), 'utf8')) : await publicRows(id);
  const { files, summaries } = await artifacts(id, rows);
  for (const [name, body] of files) {
    if (write) await writeFile(file(id, name), body);
    else assert.ok(await readText(file(id, name)) === body, name);
  }
  for (const [agent, { decision, supported, all: s }] of Object.entries(summaries)) {
    console.log(agent, decision, supported, s.original.successes, s.replicate.successes, s.raw.successes,
      s.candidate.successes, 'of', s.original.attempts, 'changed', s.changed, 'wrong', s.wrong);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main(...process.argv.slice(2));
