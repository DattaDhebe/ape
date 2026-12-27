import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { pairedExamples, preferred } from '../docs/languages/practice.js';
import { practiceScript } from '../scripts/export-practice.mjs';
import { fixture, practice, schedule } from '../eval/global/run.mjs';

const seed = await fixture();
const extension = await fixture(new URL('../eval/global/international.json', import.meta.url));
const groups = seed.groups.concat(extension.groups);
const values = g => [g.baseline, g.candidate, ...g.cases.map(c => c.input)];

test('ten languages preserve the same task IDs, machine answers and order codes', () => {
  assert.equal(extension.fixture, 'a8815551704f7b134763c4e74d0a303a77802a23793037ce940b0a0a9d7c6e91');
  assert.equal(schedule(practice(JSON.stringify(groups)).groups, 1).length, 80);
  const langs = [...new Set(groups.map(g => g.language))];
  assert.deepEqual(langs, ['en', 'es', 'hi', 'ja', 'ar', 'zh-Hans', 'sw', 'fr', 'pt-BR', 'de']);
  for (const group of groups.slice(2)) {
    const ref = groups.find(g => g.language === 'en' && g.task === group.task);
    const pair = pairedExamples({ ...ref, scores: ['never include in download'] }, group.language, values(group));
    assert.deepEqual(pair, [ref, group]);
    assert.equal(practice(JSON.stringify(pair)).groups.length, 2);
  }
});

test('language lookup respects scripts, region tags and custom drafts with Unicode', () => {
  assert.equal(preferred(['zh-CN']), 'zh-Hans');
  assert.equal(preferred(['sw', 'ar-EG']), 'sw');
  assert.equal(preferred(['<script>', 'de-DE']), 'de');
  assert.equal(preferred(['zh-TW', 'fr-CA']), 'fr');
  assert.equal(preferred(['pt-BR']), 'pt-BR');
  assert.equal(preferred(['ar-EG']), 'ar');
  assert.equal(preferred(['bad tag', 'is-IS']), 'en');
  const fields = values(groups[1]);
  fields[2] = '🚚 آرڈر ORD-0042، نمبر TRK-2156';
  const draft = pairedExamples(groups[1], 'ur-pk', fields);
  assert.equal(draft[1].language, 'ur-PK');
  assert.equal(draft[1].cases[0].input, fields[2]);
  for (const tag of ['en', 'EN', '../xx', 'en US', '']) {
    assert.throws(() => pairedExamples(groups[1], tag, fields), /tag/);
  }
  assert.throws(() => pairedExamples(groups[1], 'ur', fields.slice(1)), /both instructions/);
  assert.throws(() => pairedExamples(groups[1], 'ur', fields.with(1, fields[0])), /distinct wording/);
  assert.throws(() => pairedExamples(groups[1], 'ur', fields.with(0, 'a')), /Keep ORD-/);
  assert.throws(() => pairedExamples(groups[1], 'ur', fields.with(3, 'ORD-3710')), /repetitions/);
  assert.throws(() => pairedExamples(groups[1], 'ur', fields.with(2, 'TRK-2156 XORD-0042Z')), /tracking/);
  const invalid = values(groups[0]).map(s => s.replaceAll('other', 'mother'));
  assert.throws(() => pairedExamples(groups[0], 'ur', invalid), /Keep other/);
});

test('published practice results reproduce both models and all 640 measured calls', async () => {
  const script = await practiceScript();
  const read = file => readFile(new URL('../docs/languages/' + file, import.meta.url), 'utf8');
  assert.equal((await read('practice-data.js')).replaceAll('\r\n', '\n'), script);
  const study = JSON.parse(script.slice(script.indexOf('['), -2));
  assert.equal(study.length, 20);
  let calls = 0;
  for (const { scores, ...group } of study) {
    assert.deepEqual(group, groups.find(g => g.language === group.language && g.task === group.task));
    assert.deepEqual(scores.map(m => m.model), ['qwen2.5-coder:7b', 'qwen3:4b-instruct']);
    for (const { series } of scores) {
      assert.equal(series.length, 3);
      for (const side of ['baseline', 'candidate']) {
        const [total, first, second] = series.map(r => r[side]);
        assert.equal(total.attempts, 8);
        calls += total.attempts;
        for (const key of ['passes', 'truncated', 'input', 'output', 'tokens']) assert.equal(total[key], first[key] + second[key]);
        assert.equal(total.spend, (total.input + 4 * total.output) / 1e6);
      }
      for (const row of series) {
        assert.equal(row.candidate.passes - row.baseline.passes, row.gained.length - row.lost.length);
        assert.ok(row.gained.concat(row.lost).every(id => group.cases.some(c => c.id === id)));
      }
    }
  }
  assert.equal(calls, 640);
  assert.match(await read('practice.html'), /connect-src 'none'/);
  assert.doesNotMatch(await read('practice.js'), /innerHTML|fetch\(|localStorage|sessionStorage/);
});
