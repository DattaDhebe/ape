import assert from 'node:assert/strict';
import test from 'node:test';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { bindRequest, proposal } from '../docs/fields/repeat.mjs';
import { knownQuery } from '../profiles/known-query.mjs';
import { withProject } from '../scripts/check-setup.mjs';

const file = 'ports.json';
const rows = [
  { ref: 'R-01', dock: 'Umeå', open: true, size: 3 },
  { ref: 'R-02', dock: '東京', open: false, size: 0 },
];
const text = JSON.stringify(rows);
const first = 'For R-01 in ports.json I’d like dock and open as JSON.';
const next = first.replace('R-01', 'R-02');
const expected = '{"dock":"東京","open":false}';

test('a record is selected again by ID, preserving types and the exact request outside it', () => {
  for (const request of [first, 'ports.json でR-01のdockとopenをJSONにしてください。',
    'من ports.json، أريد dock وopen للسجل R-01 بصيغة JSON.'.replace('وopen','و open'),
    'Dans ports.json, pour R-01, copie dock et open en JSON.']) {
    const info = proposal(file, text, request);
    assert.deepEqual(info.fields, ['dock', 'open']);
    const lookup = bindRequest(request, info);
    const q = request.replace('R-01', 'R-02');
    assert.equal(lookup(q, text), expected);
    for (const change of [q + ' Extra', q.slice(1), q.replace('R-02', 'R-020'), q.replace('R-02', 'R-03'),
      q.replace(file, 'boats.json'), q.replace('dock', 'size'), q.replace('R-02', '../R-02'), q + '\u200b']) {
      assert.equal(lookup(change, text), null);
    }
  }
});

test('incomplete, duplicate, ambiguous and unsupported catalogues cannot create a proposal', () => {
  for (const bad of ['{}', '[]', text.replace('R-02', 'R-01'), text.replace('R-02', 'Z-02'),
    text.replace('"size":0', '"size":0,"size":0'), text.replace('Umeå', 'R-01'), text.replace('true', '{}'),
    text.replace('true', '1e-3'), text.replace('"dock"', '"other"')]) assert.equal(proposal(file, bad, first), null);
  for (const bad of [null, first + ' R-01', first + ' R-02', first + ' ports.json', first + ' dock',
    first.replace(file, 'ignored/' + file), first.replace(file, file + '.old'), first + '\nelse',
    first.replace('R-01', 'R-03'), first.replace('R-01', 'R-01x')]) assert.equal(proposal(file, text, bad), null);
});

test('a separate owner approval is mandatory, cannot mutate the binding and expires on close or file change', async () => {
  await withProject(async ({ cwd }) => {
    const path = join(cwd, file);
    await writeFile(path, text);
    assert.equal(await knownQuery(cwd, file, first), null);
    for (const approval of [false, 'yes', 1, undefined]) assert.equal(await knownQuery(cwd, file, first, () => approval), null);
    const session = await knownQuery(cwd, file, first, draft => {
      assert.deepEqual(draft, { file, selector: 'ref', fields: ['dock', 'open'], stem: 'R-' });
      draft.fields.push('size');
      return true;
    });
    assert.deepEqual(await session.answer(next), { path: file, text: expected });
    assert.equal(await session.answer(first + ' Also explain!'), null);
    const second = await knownQuery(cwd, file, first, () => true);
    session.close();
    assert.equal(await session.answer(next), null);
    await writeFile(path, text.replace('東京', '大阪'));
    assert.equal(await second.answer(next), null);
    second.close();
  });
});
