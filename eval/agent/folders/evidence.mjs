// Keep native messages, saved implementations, generated tests, free text
// and all tool arguments inside the ignored local trials folder.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readText } from '../../run.mjs';
import { local } from '../collect.mjs';
import { categories } from '../checked/diagnose.mjs';
import { blind } from '../report.mjs';
import { reviewPanel } from '../prefix/report.mjs';
import { protocol, readBlock, source } from './run.mjs';
import { summarize } from './report.mjs';
import { grade, writingRange } from './scoring.mjs';
import { wordCount, writingPass } from './content.mjs';

const forms = [1, 2, 3].map(n => join(local, 'folders-review-' + n + '.local.json'));
const integer = (n, limit) => Number.isSafeInteger(n) && n >= 0 && n <= limit;
const fields = (row, keys) => assert.deepEqual(Object.keys(row).sort(), keys.split(' ').sort());
function auditTools(list, n, code) {
  assert.ok(Array.isArray(list));
  let prev = 1;
  for (const t of list) {
    assert.ok(['list_files', 'read_file', 'search', 'write_file', 'check', 'invalid'].includes(t.tool));
    assert.equal(typeof t.ok, 'boolean');
    assert.ok(integer(t.bytes, 2 ** 20) && integer(t.at, n) && t.at >= prev);
    prev = t.at;
    let extra = '';
    if (t.ok && ['read_file', 'write_file'].includes(t.tool)) {
      extra = ' kind';
      assert.ok(['source', 'tests', 'reference', 'root'].includes(t.kind));
      if (t.tool === 'write_file') assert.ok(code && ['source', 'tests'].includes(t.kind));
    } else if (t.tool === 'check' && t.passes !== undefined) {
      assert.ok(code && integer(t.passes, 34) && integer(t.failed, 34));
      assert.ok(t.passes + t.failed >= 2 && t.passes + t.failed <= 34);
      assert.equal(t.ok, t.failed === 0);
      extra = ' passes failed';
      if (t.passes) {
        extra += ' received receivedAt';
        assert.equal(typeof t.received, 'boolean');
        assert.ok(t.received ? integer(t.receivedAt, n) && t.receivedAt > t.at : t.receivedAt === null);
      }
    } else if (t.tool === 'check' || t.tool === 'invalid') assert.equal(t.ok, false);
    fields(t, 'at tool ok bytes' + extra);
  }
}

export function verify(study, data) {
  fields(data, 'planSha256 rows');
  assert.equal(data.planSha256, study.planSha256);
  const results = summarize(data.rows, study.plan);
  let cursor = 0;
  const reviews = new Map();
  for (const { agent, arm, repeat, schedule } of study.blocks) {
    for (const { id } of schedule) {
      const row = data.rows[cursor++];
      const { calls, status, tools, pass } = row;
      assert.deepEqual([row.agent, row.arm, row.repeat, row.id], [agent, arm, repeat, id]);
      const item = study.items.find(t => t.id === id);
      const keys = 'agent arm repeat id status calls pass';
      if (status === 'unmetered') {
        fields(row, keys + ' problem');
        assert.ok(categories.includes(row.problem));
        continue;
      }
      auditTools(tools, calls.length, !!item.file);
      const delivered = status === 'complete';
      if (item.file) {
        fields(row, keys + ' tools working validTests coverage required added failed');
        const { working, validTests, coverage, required, added, failed } = row;
        assert.equal(typeof working, 'boolean');
        assert.equal(typeof validTests, 'boolean');
        assert.equal(required, id === 'code-06' ? 5 : 4);
        assert.ok(integer(coverage, required) && integer(failed, 34));
        assert.ok(validTests ? integer(added, 32) && added > 0 && failed <= added + 2 : added === null);
        const saved = kind => tools.some(t => t.kind === kind && t.ok && t.tool === 'write_file');
        if (working) assert.ok(saved('source'));
        if (validTests || coverage) assert.ok(saved('tests'));
        assert.equal(pass, delivered && working && validTests && coverage === required && failed === 0);
      } else if (item.workload === 'writing' && delivered) {
        fields(row, keys + ' tools words votes review');
        const [lo, hi] = writingRange(item);
        assert.ok(integer(row.words, 65536) && integer(row.review, 31));
        const value = { id, words: row.words, votes: row.votes };
        if (reviews.has(row.review)) assert.deepEqual(value, reviews.get(row.review));
        reviews.set(row.review, value);
        assert.equal(pass, writingPass(row.votes) && lo <= row.words && row.words <= hi);
      } else fields(row, keys + ' tools');
    }
  }
  assert.equal(cursor, data.rows.length);
  assert.deepEqual([...reviews.keys()].sort((a, b) => a - b), Array.from({ length: reviews.size }, (_, i) => i));
  return results;
}

async function record(study, runs, panel) {
  const rows = [];
  for (const [i, { trials }] of runs.entries()) {
    const { agent, arm, repeat } = study.blocks[i];
    for (const trial of trials) {
      const { id, status, calls, problem, tools, answer } = trial;
      const item = study.items.find(t => t.id === id);
      const row = { agent, arm, repeat, id, status, calls };
      if (status === 'unmetered') row.problem = problem;
      else row.tools = tools;
      let votes;
      if (status === 'complete' && item.workload === 'writing') {
        row.review = panel.findIndex(p => p.request === item.request && p.answer === answer);
        assert.ok(row.review >= 0);
        votes = panel[row.review].votes.map(v => Array.from(v, bit => bit === '1'));
      }
      rows.push({ ...row, ...await grade(item, trial, votes) });
    }
  }
  return { planSha256: study.planSha256, rows };
}

export async function published() {
  return verify(await protocol(), JSON.parse(await source('evidence.json')));
}

async function main(action) {
  if (action === 'verify') {
    const pct = x => x === null ? 'undefined' : (100 * x).toFixed(1) + '%';
    for (const r of await published()) {
      const { agent, workload, repeat, baseline: a, optimized: b } = r;
      console.log(agent, workload, repeat, 'passes', a.passes, b.passes, 'of', a.attempts,
        'paired losses', r.lost, 'discounted', pct(r.savings), 'full', pct(r.fullSavings),
        r.inconclusive ? 'inconclusive' : r.meetsTarget ? 'meets local gate' : 'below gate');
    }
    return;
  }
  if (!['blind', 'record', 'replay', 'replicate'].includes(action)) throw new Error('Use blind, record, replay, replicate or verify.');
  const study = await protocol();
  const runs = await Promise.all(study.blocks.map(b => readBlock(study, b)));
  const original = blind(study.items, runs.map(({ trials }) => ({
    trials: trials.filter(t => t.status === 'complete'),
  }))).map(row => ({ ...row, words: wordCount(row.answer) }));
  const create = { flag: 'wx', mode: 0o600 };
  if (action === 'blind') {
    for (const path of forms) await writeFile(path, JSON.stringify(original, null, 2) + '\n', create);
    console.log(original.length, 'distinct writing responses for blinded review.');
    return;
  }
  const votes = await Promise.all(forms.map(async path => JSON.parse(await readText(path))));
  const data = await record(study, runs, reviewPanel(original, votes));
  verify(study, data);
  if (action === 'replay') {
    assert.deepEqual(JSON.parse(await source('evidence.json')), data);
    console.log('Reproduced all 144 graded attempts and usage records.');
    return;
  }
  const path = action === 'record' ? new URL('evidence.json', import.meta.url) : join(local, 'folders-replication.local.json');
  const text = '{\n  "planSha256": "' + data.planSha256 + '",\n  "rows": [\n    ' +
    data.rows.map(r => JSON.stringify(r)).join(',\n    ') + '\n  ]\n}\n';
  assert.deepEqual(JSON.parse(text), data);
  await writeFile(path, text, create);
  console.log(data.rows.length, 'anonymous attempts recorded.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2]);
