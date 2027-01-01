import test from 'node:test';
import assert from 'node:assert/strict';
import { readText } from '../eval/run.mjs';
import { protocol } from '../eval/agent/catalog/run.mjs';
import { openingHash, variants } from '../eval/agent/catalog/project.mjs';
import { blind, grade, verify } from '../eval/agent/catalog/review.mjs';
import { artifacts, breakdown } from '../eval/agent/catalog/report.mjs';
import { summarize } from '../docs/catalog/score.mjs';

const study = await protocol();
function practice() {
  const trials = study.blocks.flatMap(({ agent, arm, round, schedule }) => schedule.map(task => {
    const { language, workload } = task, edit = workload === 'code';
    const calls = (edit ? ['edit', 'check', 'final'] : ['final']).map(action =>
      ({ action, input: 100, output: 8, cacheRead: 1, cacheWrite: 0, extraCost: 0 }));
    const answer = workload === 'writing' ? 'private practice ' + language : task.expected ?? 'fixed';
    return { agent, arm, round, language, workload, calls, answer, status: 'complete', missing: false,
      edited: edit, working: edit, firstWorking: edit, verified: edit, matched: true };
  }));
  const { items } = blind(trials, study.tasks);
  const ballots = ['1111', '1110', '1101'].map(v => Object.fromEntries(items.map(i => [i.id, v])));
  return { trials, ballots };
}

test('catalog holds out eight tasks and reverses task and arm order in round two', () => {
  assert.equal(study.blocks.length, 12);
  for (const agent of ['codex', 'claude']) {
    const ordered = n => study.blocks.filter(b => b.agent === agent && b.round === n)
      .flatMap(b => b.schedule.map(t => [b.arm, t.id]));
    assert.deepEqual(ordered(1), ordered(2).reverse());
  }
});

test('opening comparison removes just the single known guide in a copy of the actual input', async () => {
  for (const client of ['codex', 'claude']) {
    const body = guide => ({ input: [{ role: 'user', content: guide }], tools: ['check'] });
    const hashes = Object.values(study.guides).map(g => {
      const b = body(g);
      const hash = openingHash(client, b, g);
      assert.deepEqual(b, body(g));
      assert.notEqual(hash, openingHash(client, { ...b, tools: [] }, g));
      assert.throws(() => openingHash(client, body(g + g), g));
      assert.throws(() => openingHash(client, body('partial'), g));
      return hash;
    });
    assert.equal(new Set(hashes).size, 1);
  }
  await assert.rejects(variants('[]'));
});

test('writing review deduplicates within each task and counts the majority on each criterion', () => {
  const { trials, ballots } = practice();
  const { items } = blind(trials, study.tasks);
  assert.equal(items.length, 2);
  assert.ok(items.every(t => Object.keys(t).join() === 'id,request,rubric,answer'));
  assert.deepEqual(items, blind(trials.toReversed(), study.tasks).items);
  const data = grade(study, trials, ballots);
  assert.ok(data.rows.every(r => r.passed));
  assert.ok(!JSON.stringify(data).includes('private practice'));
  ballots[0].W01 = '1110';
  const changed = grade(study, trials, ballots);
  assert.equal(changed.rows.filter(r => !r.passed).length, 12);
  assert.throws(() => verify(data, study.planHash));
  ballots[0].W01 = '00000';
  assert.throws(() => grade(study, trials, ballots));
});

test('invalid, unverified, unsolicited and inexact answers cannot pass. Public schema excludes raw logs', async () => {
  const { trials, ballots } = practice();
  const [code, extraction, label, writing] = trials;
  code.verified = false;
  extraction.answer += '.';
  label.answer = 'The label is ' + label.answer;
  writing.status = 'exit';
  const other = trials.find(t => t !== extraction && t.workload === 'extraction');
  other.calls.unshift({ ...other.calls[0], action: 'edit' });
  other.edited = true;
  const data = grade(study, trials, ballots);
  assert.equal(data.rows.filter(r => !r.passed).length, 5);
  await artifacts(data);
  data.rows[0].calls[0].log = 'private';
  await assert.rejects(artifacts(data));
  delete data.rows[0].calls[0].log;
  data.rows.reverse();
  await assert.rejects(artifacts(data));
});

test('failed attempts overlap first and later charges, including fully failed groups', () => {
  const { trials, ballots } = practice();
  const rows = grade(study, trials, ballots).rows.map(t => ({ ...t, passed: false }));
  const total = breakdown(rows);
  assert.equal(total.calls, 144);
  assert.ok(total.later > 0);
  assert.ok(Math.abs(total.first + total.later - total.failed) < 1e-10);
  rows[0].missing = true;
  const unknown = breakdown(rows);
  assert.equal(unknown.calls, 145);
  assert.equal(unknown.failed, null);
  assert.equal(unknown.read, null);
});

test('published catalog tables, votes, counters and browser data rebuild from the frozen protocol', async () => {
  const base = new URL('../eval/agent/catalog/', import.meta.url);
  const data = JSON.parse(await readText(new URL('evidence.json', base)));
  const totals = summarize(data.rows).filter(r => !r.round && r.workload === 'all');
  const readme = await readText(new URL('../README.md', import.meta.url));
  const method = await readText(new URL('README.md', base));
  for (const [agent, label] of [['codex', 'Codex'], ['claude', 'Claude Code']]) {
    const [b, g, p] = totals.filter(r => r.agent === agent);
    const change = r => ((r.unit / b.unit - 1) * 100).toFixed(2) + '%';
    const beforeAfter = f => [b, p].map(f).join(' → ');
    const cells = [label, [b, g, p].map(t => t.passed).join(' → ') + ' of ' + p.attempts,
      beforeAfter(r => r.tokens.toLocaleString('en-US')), beforeAfter(r => '$' + r.unit.toFixed(7)),
      change(p) + ' higher'];
    assert.ok(readme.includes('| ' + cells.join(' | ') + ' |'));
    assert.ok(method.includes(change(g) + ' for ' + label));
  }
  assert.ok(readme.includes('all ' + data.rows.flatMap(r => r.calls).length + ' model calls'));
  for (const t of totals) {
    const b = breakdown(data.rows.filter(r => t.agent === r.agent && t.arm === r.arm));
    if (b.missing) assert.equal(t.spend, null);
    else {
      assert.equal(t.tokens, b.fresh + b.read + b.written + b.output);
      assert.ok(Math.abs(t.spend - b.first - b.later) < 1e-10);
      assert.ok(b.failed <= t.spend + 1e-10);
    }
  }
  for (const [name, text] of await artifacts(data)) {
    assert.ok(await readText(new URL(name, base)) === text, 'Stale ' + name);
  }
});
