import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { local } from '../collect.mjs';
import { score } from '../score.mjs';
import { singleLabel } from '../../../profiles/label-hook.mjs';
import { arms, audit, languages, outcome, protocol, readBlock, source } from './run.mjs';

const frozen = '4c5a9df85c0ada70742c77cb478416759ab677cb409ba247e09fe076d3d30b76';
const outcomes = ['correct', 'wrong', 'wrappedCorrect', 'wrappedWrong', 'other', 'incomplete'];
const fields = ['input', 'cacheRead', 'cacheWrite', 'output', 'extraCost'];
const count = n => Number.isSafeInteger(n) && n >= 0;
const keys = (obj, names) => assert.ok(obj && Object.getPrototypeOf(obj) === Object.prototype &&
  same(Object.keys(obj).sort(), [...names].sort()), 'Unexpected evidence fields.');
const list = arr => assert.ok(Array.isArray(arr) && Object.keys(arr).length === arr.length &&
  Object.keys(arr).every((k, i) => k === String(i)), 'Invalid list.');

async function record(study) {
  const raw = await readFile(join(local, 'label-hook-controls.local.json'), 'utf8');
  const { planSha256 } = study;
  const controls = { codex: 36, claude: 36 };
  assert.ok(same(JSON.parse(raw), { planSha256, controls }), 'Missing control checks.');
  const blocks = [];
  for (const b of study.blocks) {
    const { agent, repeat, arm } = b;
    const { trials } = await readBlock(study, b);
    const entries = trials.map(t => {
      const item = study.items.find(x => x.id === t.id);
      const selected = arm === 'optimized' && singleLabel(item.request);
      return { id: t.id, selected, status: t.status, grade: outcome(item, t), calls: t.calls };
    });
    blocks.push({ agent, repeat, arm, entries });
  }
  const evidence = { planSha256, controls, blocks };
  verify(study, evidence);
  return evidence;
}

function validate(study, data) {
  const { plan, items } = study;
  keys(data, ['planSha256', 'blocks', 'controls']);
  assert.equal(study.planSha256, frozen);
  assert.equal(data.planSha256, frozen);
  assert.deepEqual(data.controls, { codex: 36, claude: 36 });
  list(data.blocks);
  assert.equal(data.blocks.length, study.blocks.length);
  return data.blocks.flatMap((b, i) => {
    const { entries, ...header } = b;
    const { schedule, ...expected } = study.blocks[i];
    assert.deepEqual(header, expected);
    const { agent, repeat, arm } = b;
    list(entries);
    assert.equal(entries.length, schedule.length);
    return entries.map((entry, j) => {
      keys(entry, ['id', 'selected', 'status', 'grade', 'calls']);
      const { id, selected, status, grade, calls } = entry;
      assert.equal(id, schedule[j].id);
      const item = items.find(t => t.id === id);
      assert.equal(selected, arm === 'optimized' && singleLabel(item.request));
      assert.ok(['complete', 'exit', 'unmetered', 'limit'].includes(status));
      assert.ok(outcomes.includes(grade));
      assert.equal(grade === 'incomplete', status !== 'complete');
      list(calls);
      assert.ok(status === 'unmetered' ? calls.length < plan.limit : calls.length > 0 && calls.length <= plan.limit);
      if (status === 'limit') assert.equal(calls.length, plan.limit);
      for (const c of calls) {
        keys(c, fields);
        assert.ok(fields.every(k => count(c[k])) && c.extraCost === 0);
        const input = c.input + c.cacheRead + c.cacheWrite;
        assert.ok(input > 0 && c.output > 0 && c.output <= plan.output && input + c.output < plan.context);
      }
      const usage = Object.fromEntries(fields.map(k => [k, calls.reduce((n, c) => n + c[k], 0)]));
      const first = grade === 'correct';
      return { agent, language: item.language, arm, repeat, id, selected, grade, status,
        first, success: first, calls: calls.length, ...usage };
    });
  });
}

// All scheduled attempts enter the denominator, including requests on
// which the hook stayed silent. Reprice the same calls at both rates.
function compare(plan, trials, agent, language, price) {
  const client = trials.filter(t => t.agent === agent);
  const interrupted = new Set(client.filter(t => t.status === 'unmetered').map(t => t.repeat));
  const group = client.filter(t => language === 'all' || t.language === language);
  const ids = [...new Set(group.map(t => t.id))];
  const { uses, repeats } = plan;
  const rates = price === 'observed' ? plan.rates : { ...plan.rates, cacheRead: plan.rates.input, cacheWrite: plan.rates.input };
  const result = score({ ids, uses, repeats, rates, setup: { baseline: 0, optimized: 0 } }, group);
  const views = [result, ...result.byRepeat].map(({ baseline, optimized, repeat = 0, savings }) => {
    const picked = group.filter(t => !repeat || t.repeat === repeat);
    const sides = { baseline, optimized };
    const keys = rows => new Set(rows.filter(t => t.first).map(t => t.id + '/' + t.repeat));
    const [before, after] = arms.map(arm => {
      const attempts = picked.filter(t => t.arm === arm);
      const v = sides[arm];
      v.tokens = v.input + v.cacheRead + v.cacheWrite + v.output;
      v.calls = attempts.reduce((n, t) => n + t.calls, 0);
      v.unknown = attempts.filter(t => t.status === 'unmetered').length;
      if (v.unknown) v.costPerSuccess = v.projectedCost = savings = null;
      for (const grade of outcomes.slice(1)) v[grade] = attempts.filter(t => t.grade === grade).length;
      return keys(attempts);
    });
    const lost = [...before].filter(k => !after.has(k)).length;
    const gained = [...after].filter(k => !before.has(k)).length;
    const gap = repeat ? interrupted.has(repeat) : interrupted.size > 0;
    const selected = picked.filter(t => t.selected).length;
    return { agent, language, repeat, price, selected, ...sides, lost, gained, savings,
      interrupted: gap, inconclusive: gap || savings === null,
      meets: !gap && savings !== null && savings >= 0.3 && !lost };
  });
  const [total, ...rounds] = views;
  total.inconclusive ||= rounds.some(r => r.inconclusive || r.meets !== total.meets);
  total.meets &&= !total.inconclusive;
  return views;
}

export function verify(study, data) {
  const trials = validate(study, data);
  const rows = [];
  for (const agent of Object.keys(study.plan.agents)) {
    for (const language of ['all', ...languages]) for (const price of ['observed', 'full']) {
      rows.push(...compare(study.plan, trials, agent, language, price));
    }
  }
  const { selected, falsePositives } = audit(study);
  const eligible = selected.every(n => n >= 4) && falsePositives.every(n => n === 0) && rows.every(r => r.meets);
  return { trials, display: { rows, selected, falsePositives, eligible } };
}

export async function published() {
  return verify(await protocol(), JSON.parse(await source('evidence.json')));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const action = process.argv[2];
  if (action === 'record' || action === 'replay') {
    const data = await record(await protocol());
    if (action === 'record') {
      await writeFile(new URL('evidence.json', import.meta.url), JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
    } else if (!same(data, JSON.parse(await source('evidence.json')))) throw Error('Private replay mismatch.');
  } else if (action !== 'verify') throw Error('Use record, replay or verify.');
  const { trials, display } = await published();
  console.log(trials.length, 'attempts', trials.reduce((s, t) => s + t.calls, 0), 'metered calls', 'eligible', display.eligible);
  for (const row of display.rows.filter(r => !r.repeat && r.price === 'observed')) {
    console.log(row.agent, row.language, row.baseline.first, row.optimized.first, 'of', row.baseline.attempts,
      'lost / gained', row.lost, row.gained, 'saved', row.savings, row.inconclusive ? 'inconclusive' : '');
  }
}
