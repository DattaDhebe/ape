// Only the local collector reads replies. The published panel contains
// measurements, anonymous votes and score inputs with a strict schema.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { categories } from '../checked/diagnose.mjs';
import { gradeCode } from '../code-grade.mjs';
import { protocol, source } from './run.mjs';
import { readTrialBlock } from './recovery.mjs';

const localFile = name => join(local, 'deferred-' + name + '.json');
const read = async name => JSON.parse(await readFile(localFile(name), 'utf8'));
const itemFor = (study, id) => study.items.find(t => t.id === id);
const key = t => JSON.stringify([t.id, t.answer]);
const notice = t => t.status === 'complete' && t.id.endsWith('-writing') && t.answer.trim();
const integer = (value, max, min = 0) => assert.ok(Number.isSafeInteger(value) && value >= min && value <= max);
const fields = (obj, names) => assert.deepEqual(Object.keys(obj).sort(), names.split(' ').sort());

async function localPanel(study) {
  const trials = [], unique = new Map();
  for (const b of study.blocks) {
    const block = await readTrialBlock(study, b);
    for (const t of block.trials) {
      trials.push({ agent: b.agent, arm: b.arm, repeat: b.repeat, t });
      if (notice(t)) unique.set(key(t), t);
    }
  }
  const panel = [...unique.keys()].sort((a, b) => sha256(a).localeCompare(sha256(b))).map((k, i) => {
    const { id, answer } = unique.get(k);
    const { request, rubric } = itemFor(study, id);
    return { id: 'W' + (i + 1), request, rubric, answer };
  });
  return { panel, trials };
}

async function record(study, { panel, trials }) {
  assert.deepEqual(await read('panel'), panel, 'Review assignments changed.');
  const reviews = await Promise.all([1, 2, 3].map(i => read('votes-' + i)));
  for (const form of reviews) assert.deepEqual(Object.keys(form).sort(), panel.map(p => p.id).sort());
  const writing = panel.map(({ id, request, answer }) => ({
    id, task: study.items.find(t => t.request === request).id, words: answer.trim().split(/\s+/u).length,
    votes: reviews.map(form => form[id]),
  }));
  const rows = [];
  for (const { t, ...block } of trials) {
    const item = itemFor(study, t.id);
    const charges = t.calls.map(({ input, cacheRead, cacheWrite, output, ...rest }) => {
      assert.deepEqual(rest, { extraCost: 0 });
      return [input, cacheRead, cacheWrite, output];
    });
    const row = { ...block, id: t.id, status: t.status, charges };
    rows.push(row);
    if (t.status === 'interrupted') continue;
    if (t.status === 'unmetered') {
      row.problem = t.problem;
      continue;
    }
    row.lookup = t.consulted;
    row.reads = t.tools.filter(a => a.tool === 'read_file').length;
    row.searches = t.tools.filter(a => a.tool === 'search').length;
    if (item.workload === 'code') {
      const last = t.tools.findLastIndex(a => a.tool === 'write_file' && a.ok);
      row.saved = last < 0 ? null : t.tools[last].at;
      row.working = last >= 0 && await gradeCode(t.answer, [...item.publicTests, ...item.tests]);
      const receipt = last < 0 ? undefined : t.tools.slice(last + 1).find(a =>
        a.tool === 'check' && a.ok && !a.via && a.received && a.receivedAt > a.at && a.receivedAt <= charges.length);
      row.verified = receipt ? [receipt.at, receipt.receivedAt] : null;
    } else if (item.workload === 'writing') {
      row.notice = notice(t) ? panel.find(p => p.answer === t.answer && p.request === item.request).id : null;
    } else row.exact = t.answer.trim() === item.expected;
  }
  return { plan: study.planSha256, writing, rows };
}

function score(study, data) {
  fields(data, 'plan rows writing');
  assert.equal(data.plan, study.planSha256);
  assert.ok(Array.isArray(data.rows) && data.rows.length === 64 && Array.isArray(data.writing));
  const grades = new Map(), seen = new Set();
  for (const [i, w] of data.writing.entries()) {
    fields(w, 'id task words votes');
    assert.equal(w.id, 'W' + (i + 1));
    assert.equal(itemFor(study, w.task)?.workload, 'writing');
    integer(w.words, 65536, 1);
    assert.ok(Array.isArray(w.votes) && w.votes.length === 3);
    for (const vote of w.votes) assert.match(vote, /^[01]{6}$/);
    const pass = w.words <= 60 && [...w.votes[0]].every((_, n) => w.votes.filter(v => v[n] === '1').length >= 2);
    grades.set(w.id, { task: w.task, pass });
  }
  const rows = [];
  for (const { agent, arm, repeat, schedule } of study.blocks) {
    for (const { id } of schedule) {
      const r = data.rows[rows.length];
      const item = itemFor(study, id);
      assert.deepEqual([r.agent, r.arm, r.repeat, r.id], [agent, arm, repeat, id]);
      const unknown = r.status === 'unmetered' || r.status === 'interrupted';
      assert.ok(['complete', 'limit', 'exit', 'unmetered', 'interrupted'].includes(r.status) && Array.isArray(r.charges));
      integer(r.charges.length, study.plan.limit - Number(unknown), Number(!unknown));
      for (const charge of r.charges) {
        assert.ok(Array.isArray(charge) && charge.length === 4);
        for (const n of charge) integer(n, study.plan.context);
        integer(charge[3], study.plan.output, 1);
        integer(charge.reduce((sum, n) => sum + n), study.plan.context - 1, charge[3] + 1);
      }
      let valid = false;
      const common = 'agent arm repeat id status charges';
      if (r.status === 'interrupted') {
        fields(r, common);
        assert.deepEqual([agent, arm, repeat, id, r.charges.length], ['claude', 'baseline', 2, 'dependent-code', 6]);
        assert.deepEqual(r.charges.slice(-2).map(c => c[3]), [2048, 2048]);
      } else if (unknown) {
        fields(r, common + ' problem');
        assert.ok(categories.includes(r.problem));
      } else {
        const known = common + ' lookup reads searches';
        for (const n of [r.reads, r.searches]) integer(n, 10000);
        assert.equal(typeof r.lookup, 'boolean');
        if (r.lookup) assert.ok(arm === 'optimized' && item.section && r.reads + r.searches && r.charges.length > 1);
        if (item.workload === 'code') {
          fields(r, known + ' saved working verified');
          assert.equal(typeof r.working, 'boolean');
          if (r.saved !== null) integer(r.saved, r.charges.length, 1);
          if (r.working || r.verified !== null) assert.ok(r.saved);
          if (r.verified !== null) {
            assert.ok(Array.isArray(r.verified) && r.verified.length === 2);
            integer(r.verified[0], r.charges.length - 1, r.saved);
            integer(r.verified[1], r.charges.length, r.verified[0] + 1);
          }
          valid = r.working && r.verified !== null;
        } else if (item.workload === 'writing') {
          fields(r, known + ' notice');
          if (r.notice !== null) {
            assert.equal(r.status, 'complete');
            assert.equal(grades.get(r.notice)?.task, id);
            valid = grades.get(r.notice).pass;
            seen.add(r.notice);
          }
        } else {
          fields(r, known + ' exact');
          assert.equal(typeof r.exact, 'boolean');
          valid = r.exact;
        }
      }
      rows.push({ ...r, group: item.group, workload: item.workload, pass: r.status === 'complete' && valid });
    }
  }
  assert.equal(seen.size, grades.size);
  return rows;
}

const rates = ['input', 'cacheRead', 'cacheWrite', 'output'];
function summarize(trials, prices) {
  const charges = trials.flatMap(r => r.charges);
  const unknown = trials.filter(r => ['unmetered', 'interrupted'].includes(r.status)).length;
  const tokens = Object.fromEntries(rates.map((key, i) => [key, charges.reduce((sum, c) => sum + c[i], 0)]));
  function bill(cacheRead, cacheWrite) {
    if (unknown) return null;
    const rates = { ...prices, cacheRead, cacheWrite };
    return +((Object.entries(tokens).reduce((sum, [k, n]) => sum + rates[k] * n, 0) / 1e6).toFixed(10));
  }
  return {
    attempts: trials.length, passes: trials.filter(r => r.pass).length, calls: charges.length, unknown,
    lookups: trials.filter(r => r.lookup).length, eligible: trials.filter(r => r.group === 'dependent').length,
    cost: bill(prices.cacheRead, prices.cacheWrite), full: bill(prices.input, prices.input),
    working: trials.filter(r => r.working).length, ...tokens,
  };
}
export function savings(row, price) {
  const { baseline: a, optimized: b } = row;
  if (!a.passes || !b.passes || !a[price] || !b[price]) return null;
  return 1 - b[price] * a.passes / (a[price] * b.passes);
}

export function verify(study, data) {
  const rows = score(study, data);
  const results = [];
  for (const agent of ['codex', 'claude']) {
    const interrupted = rows.some(r => r.agent === agent && ['unmetered', 'interrupted'].includes(r.status));
    for (const group of ['all', 'ordinary', 'dependent', ...study.plan.workloads]) {
      for (const repeat of [0, 1, 2]) {
        const base = rows.filter(r => r.agent === agent && r.arm === 'baseline' && (!repeat || r.repeat === repeat) &&
          [r.group, r.workload, 'all'].includes(group));
        const opt = base.map(b => rows.find(r => r.agent === agent && r.arm === 'optimized' &&
          r.repeat === b.repeat && r.id === b.id));
        const lost = base.filter((b, i) => b.pass && !opt[i].pass).length;
        const gained = opt.filter((o, i) => o.pass && !base[i].pass).length;
        const lostFixes = base.filter((b, i) => b.working && !opt[i].working).length;
        const row = { agent, group, repeat, lost, gained, lostFixes,
          baseline: summarize(base, study.plan.rates), optimized: summarize(opt, study.plan.rates) };
        const qualify = threshold => !interrupted && !lost && !lostFixes &&
          row.optimized.lookups === row.optimized.eligible && ['cost', 'full'].every(price =>
            (savings(row, price) ?? -Infinity) >= threshold - 1e-12);
        results.push({ ...row, threshold: qualify(0.3), stretch: qualify(0.5) });
      }
    }
  }
  return results;
}

const moduleText = results => 'export const results = [\n' + results.map(r => '  ' + JSON.stringify(r)).join(',\n') + '\n];\n';
const publicText = data => '{\n  "plan": "' + data.plan + '",\n  "writing": ' + JSON.stringify(data.writing) +
  ',\n  "rows": [\n' + data.rows.map(r => '    ' + JSON.stringify(r)).join(',\n') + '\n  ]\n}\n';

export async function published() {
  const study = await protocol();
  const data = JSON.parse(await source('evidence.json'));
  const results = verify(study, data);
  assert.equal(await source('../../../docs/defer/results.mjs'), moduleText(results), 'Demo totals changed');
  return { data, results, study };
}

function print(results) {
  const percent = value => value === null ? 'undefined' : (100 * value).toFixed(1) + '%';
  for (const r of results.filter(r => !r.repeat)) {
    const a = r.baseline, b = r.optimized;
    const eligible = results.filter(o => o.agent === r.agent && o.group === r.group).every(o => o.threshold);
    console.log(r.agent, r.group, a.passes, 'to', b.passes, 'of', a.attempts, 'lost', r.lost, 'lookups',
      b.lookups + '/' + b.eligible, 'discounted', percent(savings(r, 'cost')), 'full', percent(savings(r, 'full')),
      eligible ? 'reached local thresholds' : 'not established');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const action = process.argv[2] ?? 'verify';
  if (action === 'verify') print((await published()).results);
  else if (['panel', 'export', 'replay'].includes(action)) {
    const study = await protocol();
    const batch = await localPanel(study);
    const create = { flag: 'wx', mode: 0o600 };
    if (action === 'panel') {
      await writeFile(localFile('panel'), JSON.stringify(batch.panel, null, 2) + '\n', create);
      console.log(batch.panel.length, 'unique writing responses for independent review in the ignored trials folder.');
    } else {
      const data = await record(study, batch);
      const results = verify(study, data);
      if (action === 'replay') assert.deepEqual(data, (await published()).data);
      else {
        await writeFile(localFile('evidence'), publicText(data), create);
        await writeFile(join(local, 'deferred-results.mjs'), moduleText(results), create);
      }
      print(results);
    }
  } else throw new Error('Choose panel, export, replay or verify.');
}
