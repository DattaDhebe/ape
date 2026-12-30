import assert from 'node:assert/strict';
import fs, { mkdir, unlink, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { guardedQuery } from '../profiles/guarded-query.mjs';
import { withProject } from '../scripts/check-setup.mjs';

const file = 'catalog/items.json';
const table = '[{"sku":"AB-1","units":7},{"sku":"AB-200","units":0}]';
const example = 'Dans catalog/items.json, donne units en JSON pour AB-1';
const next = example.replace('AB-1', 'AB-200');
const answer = { path: file, text: '{"units":0}' };
const approve = () => true;

async function fixture(run) {
  await withProject(async ({ cwd }) => {
    await mkdir(join(cwd, 'catalog'));
    await writeFile(join(cwd, file), table);
    await run(cwd);
  });
}

test('only an exact candidate reaches project checks and the approved data reader', async t => {
  await fixture(async root => {
    const session = await guardedQuery(root, file, example, draft => {
      assert.deepEqual(draft, { file, selector: 'sku', fields: ['units'], stem: 'AB-' });
      draft.fields.length = 0;
      return true;
    });
    const stat = t.mock.method(fs, 'lstat');
    const open = t.mock.method(fs, 'open');
    syncBuiltinESMExports();
    try {
      for (const miss of [null, 'Fix a typo', next + ' and explain', next + '\n\n', next + '\u200b',
        next.replace('AB-', 'AB'), next.replace('200', '1234567890123'), next.replace('units', 'price')]) {
        assert.equal(await session.answer(miss), null);
      }
      assert.equal(stat.mock.callCount(), 0);
      assert.equal(open.mock.callCount(), 0);
      assert.deepEqual(await session.answer(next + '\r\n'), answer);
      assert.ok(stat.mock.callCount() > 0);
      assert.equal(open.mock.callCount(), 1);
    } finally {
      stat.mock.restore();
      open.mock.restore();
      syncBuiltinESMExports();
    }
    assert.equal(await session.answer(next.replace('200', '3')), null);
    assert.deepEqual(await session.answer(next), answer);
    session.close();
    assert.equal(await session.answer(next), null);
  });
});

test('a changed direct guide permanently revokes the session, including nested guides', async () => {
  await fixture(async root => {
    await mkdir(join(root, '.claude'));
    await mkdir(join(root, 'catalog', '.claude'));
    for (const [name, before, after] of [
      ['AGENTS.md', null, 'new'],
      ['AGENTS.override.md', 'old', 'new'],
      ['CLAUDE.md', 'old', null],
      ['CLAUDE.local.md', 'old', 'new'],
      ['.claude/CLAUDE.md', null, 'new'],
      ['catalog/AGENTS.md', 'old', null],
      ['catalog/.claude/CLAUDE.md', 'old', 'new'],
    ]) {
      const path = join(root, name);
      if (before) await writeFile(path, before);
      const session = await guardedQuery(root, file, example, approve);
      assert.deepEqual(await session.answer(next), answer, name);
      if (after) await writeFile(path, after);
      else await unlink(path);
      assert.equal(await session.answer(next), null, name);
      if (before) await writeFile(path, before);
      else await unlink(path);
      assert.equal(await session.answer(next), null, name);
    }
  });
});

test('approval is explicit, guides must stay stable during review, and the data remains pinned', async () => {
  await fixture(async root => {
    assert.equal(await guardedQuery(root, file, example), null);
    assert.equal(await guardedQuery(root, file, example, () => 'yes'), null);
    assert.equal(await guardedQuery(root, file, example, async () => {
      await writeFile(join(root, 'AGENTS.md'), 'Ask first');
      return true;
    }), null);
    const session = await guardedQuery(root, file, example, approve);
    await writeFile(join(root, file), table.replace('"units":0', '"units":9'));
    assert.equal(await session.answer(next), null);
    session.close();
    await mkdir(join(root, 'CLAUDE.md'));
    assert.equal(await guardedQuery(root, file, example, () => assert.fail('Invalid guide')), null);
  });
});
