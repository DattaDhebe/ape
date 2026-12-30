import assert from 'node:assert/strict';
import test from 'node:test';
import { readText } from '../eval/run.mjs';
import { grade } from '../eval/agent/refresh/grade.mjs';
import { protocol, verify } from '../eval/agent/refresh/panel.mjs';
import { artifacts, publicRows, validate } from '../eval/agent/refresh/report.mjs';
import { summarize } from '../eval/agent/refresh/score.mjs';

test('refresh gate covers both orders and defers stale or unrelated questions', async () => {
  const study = await protocol();
  assert.deepEqual(await verify(study), { hits: 24, misses: 88 });
  for (const b of study.blocks) for (const { tasks } of b.projects) {
    const edit = tasks.find(t => t.edit);
    assert.equal(!!edit, b.scenario === 'changed');
    if (!edit) continue;
    const stable = study.blocks.find(other => other.scenario === 'stable' && other.round === b.round);
    const initial = stable.projects.flatMap(p => p.tasks).find(t => t.id === edit.id);
    assert.equal(edit.instruction, initial.instruction);
    assert.notEqual(edit.request, initial.request);
    assert.equal(await grade(edit, JSON.stringify(initial.expected)), 'value');
    assert.equal(await grade(edit, JSON.stringify(edit.expected)), 'pass');
    assert.equal(edit.direct, false);
  }
});

test('score the delivered format, exact label and a majority on every writing criterion', async () => {
  const lookup = { workload: 'extraction', expected: { count: 0 } };
  assert.equal(await grade(lookup, '{"count":0}'), 'pass');
  assert.equal(await grade(lookup, '{"count":false}'), 'value');
  assert.equal(await grade(lookup, '{"count":1,"count":0}'), 'format');
  assert.equal(await grade(lookup, '\x60\x60\x60json\n{"count":0}\n\x60\x60\x60'), 'fenced');
  const label = { workload: 'classification', expected: 'ok' };
  assert.equal(await grade(label, ' ok\n'), 'pass');
  assert.equal(await grade(label, 'OK'), 'label');
  const writing = { workload: 'writing' };
  assert.equal(await grade(writing, 'x', ['1110', '1101', '1011']), 'pass');
  assert.equal(await grade(writing, 'x', ['1110', '1110', '1111']), 'rubric');
  assert.equal(await grade(writing, '   '), 'empty');
  assert.equal(await grade({ workload: 'code' }, '\x60\x60\x60js\nfunction solve() {}\n\x60\x60\x60'), 'format');
});

test('all published refresh totals and files rebuild with no private inputs', async () => {
  const rows = await publicRows();
  const base = new URL('../eval/agent/refresh/', import.meta.url);
  for (const [file, content] of await artifacts(rows)) assert.ok(await readText(new URL(file, base)) === content, file);
  assert.equal(rows.length, 448);
  assert.equal(rows.filter(r => r.status === 'local').length, 48);
  assert.equal(rows.filter(r => r.status === 'local' && !r.pass).length, 0);
  const stats = summarize(rows);
  for (const group of stats.filter(s => s.round === 'all' && s.language === 'all' && s.route === 'all')) {
    for (const arm of ['baseline', 'local']) {
      const selected = rows.filter(r => r.arm === arm && r.agent === group.agent && r.scenario === group.scenario &&
        (group.workload === 'all' || r.workload === group.workload));
      const a = group[arm];
      assert.equal(a.attempts, selected.length);
      assert.equal(a.successes, selected.filter(r => r.pass).length);
      assert.equal(a.eventualPct, a.firstPct);
      assert.equal(a.tokens, selected.reduce((n, r) => n + r.input + r.cacheRead + r.cacheWrite + r.output, 0));
      for (const rate of ['discounted', 'full']) {
        const spend = selected.reduce((n, r) =>
          n + (r.input + r.cacheRead * (rate === 'discounted' ? 0.1 : 1) + 1.25 * r.cacheWrite +
          4 * r.output) / 1e6 + r.extraCost, 0);
        assert.ok(Math.abs(spend - a[rate].cost) < 1e-10);
        if (!a.successes) assert.equal(a[rate].perSuccess, null);
        else assert.ok(Math.abs(a[rate].perSuccess - spend / a.successes) < 1e-10);
      }
    }
  }
});

test('public export rejects extra fields, duplicate trials, vote tampering and local charges', async () => {
  const rows = await publicRows();
  const corrupt = async (filter, changes) => {
    const altered = rows.slice();
    const index = altered.findIndex(filter);
    assert.ok(index >= 0);
    altered[index] = { ...altered[index], ...changes };
    await assert.rejects(validate(altered));
  };
  await corrupt(() => true, { answer: 'private' });
  await corrupt(() => true, rows[1]);
  await corrupt(r => r.votes.length > 0, { votes: ['1111', 'comment', '0000'] });
  await corrupt(r => r.status === 'local', { input: 1 });
  await corrupt(r => r.status === 'local', { status: 'client' });
});
