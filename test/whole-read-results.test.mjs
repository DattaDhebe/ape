import assert from 'node:assert/strict';
import test from 'node:test';
import { sha256 } from '../eval/run.mjs';
import { audit, inventory, source } from '../eval/agent/whole-read/screen.mjs';
import { answerSource } from '../profiles/reading.mjs';
import { wholeRead } from '../profiles/whole-read.mjs';

const plan = 'd96e61b5bcc4a39f65b3d6607da7fed63414b1a02fd38fbfb997a3391265895b';
const evidence = '8ee07c7f26573d24cabb4ad30e8273013c0afc5d82bcccda1834e50da4e95d01';

test('the frozen plan reproduces all 54 choices with only the request and approved paths', async () => {
  assert.equal(sha256(await source('screen.json')), plan);
  const saved = await source('selection.json');
  assert.equal(sha256(saved), evidence);
  const replay = await audit();
  assert.deepEqual(replay, JSON.parse(saved));
  assert.equal(replay.previous.ready, false);
  assert.equal(replay.candidate.ready, false);

  const { cases } = await inventory();
  assert.equal(new Set(replay.selections.map(s => s.id)).size, 54);
  for (const [i, item] of cases.entries()) {
    const row = replay.selections[i];
    assert.equal(row.expected, item.expectedPath ?? null);
    for (const [key, select] of [['previous', answerSource], ['candidate', wholeRead]]) {
      const paths = Object.freeze([...item.allowed].reverse());
      const path = select(item.request, paths);
      assert.equal(path, row[key]);
      if (path === null) continue;
      assert.ok(paths.includes(path));
      assert.equal(select(item.request, paths.filter(p => p !== path)), null);
    }
  }
});

test('four new correct choices also lost the earlier English classification', async () => {
  const { selections } = await audit();
  const needed = selections.filter(r => r.group === 'document');
  assert.equal(needed.length, 9);
  const ids = (before, after) => needed.filter(r =>
    (r.previous === r.expected) === before && (r.candidate === r.expected) === after).map(r => r.id);
  assert.deepEqual(ids(true, false), ['doc-classification-02']);
  assert.deepEqual(ids(false, true), ['doc-classification-03','doc-classification-04',
    'doc-writing-03','doc-writing-04']);
  assert.deepEqual(ids(true, true), []);
  assert.equal(ids(false, false).length, 4);
  for (const r of needed) {
    assert.ok(r.expected);
    assert.ok([null,r.expected].includes(r.previous));
    assert.ok([null,r.expected].includes(r.candidate));
  }
});

test('the attachment mistake disappeared but postponed and cancelled requests triggered two extra choices', async () => {
  const { selections } = await audit();
  const others = selections.filter(r => r.group !== 'document');
  assert.equal(others.length, 45);
  for (const language of ['en', 'es', 'fr']) {
    assert.deepEqual(['control','inline','repair'].map(group =>
      others.filter(r => r.language === language && r.group === group).length), [12,1,2]);
  }
  assert.ok(others.every(r => r.expected === null));
  assert.deepEqual(others.filter(r => r.previous || r.candidate).map(r => [r.id,r.previous,r.candidate]), [
    ['control-1',null,'photos/credits.md'],
    ['control-4','market/shifts.txt',null],
    ['control-15',null,'coro/salas.txt'],
  ]);
});
