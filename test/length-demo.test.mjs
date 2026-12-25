import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { readText } from '../eval/run.mjs';
import { preview, measurements } from '../scripts/export-length.mjs';
import { protocol, screens, source } from '../eval/agent/length/run.mjs';
import { selectRange, lengthGuard } from '../profiles/word-budget.mjs';
import { countWords } from '../profiles/word-range.mjs';

const page = name => readText(new URL('../docs/length/' + name, import.meta.url));
const read = async name => JSON.parse(await source(name));
const plain = obj => JSON.parse(JSON.stringify(obj));

test('offline word-count preview matches the frozen check across all three independent panels', async () => {
  const script = await page('policy.js');
  assert.equal(script, await preview());
  const window = {};
  runInNewContext(script, { window }, { timeout: 2000 });
  const browser = window.apeLength;
  const options = { textOnly: true, allowRetry: true };
  for (const panel of ['audit', 'tasks', 'holdout', 'replication', 'screen', 'final', 'controls']) {
    for (const { request } of await read(panel + '.json')) {
      assert.deepEqual(plain(browser.selectRange(request)), selectRange(request));
      for (const answer of ['Hello from the workshop.', 'Done. '.repeat(207), 'Which meeting?', '']) {
        const check = browser.lengthGuard(request, options);
        assert.deepEqual(plain(check(answer)), lengthGuard(request, options)(answer));
        assert.equal(check('Too short.'), null);
      }
    }
  }
  const html = await page('index.html');
  const fields = [...html.matchAll(/<textarea .*?>(.*?)<\/textarea>/g)].map(m => m[1]);
  assert.equal(fields.length, 2);
  const [request, draft] = fields;
  assert.deepEqual(selectRange(request), [35, 45]);
  assert.equal(browser.countWords(draft), countWords(draft));
  assert.ok(lengthGuard(request, options)(draft));
  assert.match(html, /connect-src 'none'/);
  assert.doesNotMatch(await page('app.js'), /\b(?:fetch|innerHTML|localStorage|XMLHttpRequest|sendBeacon|sessionStorage)\b/);
});

test('word range selection preserves negative screens and all missed tasks', async () => {
  const { plan, items, blocks } = await protocol();
  assert.deepEqual(plan.screens, await screens());
  assert.deepEqual(plan.screens.map(s => [s.eligible, s.selected, s.controls, s.falsePositives, s.writing, s.active]),
    [[20, 7, 40, 2, 10, 0], [30, 8, 50, 2, 12, 0], [20, 15, 40, 1, 12, 4]]);
  assert.equal(blocks.length, 8);
  const expected = items.map(t => t.id).sort();
  for (const [index, block] of blocks.entries()) {
    assert.deepEqual(block.schedule.map(t => t.id).sort(), expected);
    assert.deepEqual(block.schedule, blocks[index ^ 1].schedule);
    assert.notEqual(block.arm, blocks[index ^ 1].arm);
  }
  assert.deepEqual(blocks[0].schedule, [...blocks.at(-1).schedule].reverse());
  assert.ok(items.filter(t => t.workload !== 'writing').every(t => !selectRange(t.request)));
});

test('public retry totals include every attempted revision on recognized requests only', async () => {
  const script = await page('results.js');
  assert.equal(script, await measurements());
  const window = {};
  runInNewContext(script, { window }, { timeout: 2000 });
  const { groups, audit } = window.apeResults;
  assert.equal(groups.length, 30);
  assert.equal(audit.falsePositives, 1);
  const { rows, reviews } = await read('evidence.json');
  const { items } = await protocol();
  assert.equal(rows.length, 144);
  for (const row of rows) {
    if (row.calls.length + Number(row.status === 'unmetered') < 2) continue;
    const item = items.find(t => t.id === row.id);
    assert.equal(row.arm, 'optimized');
    assert.deepEqual(selectRange(item.request), [item.lo, item.hi]);
    const first = reviews[row.reviews[0]];
    assert.ok(first.words > 0 && (first.words < item.lo || first.words > item.hi));
  }
  for (const r of groups) {
    assert.equal(r.baseline.retries, 0);
    if (!['writing', 'all'].includes(r.workload)) assert.equal(r.optimized.retries, 0);
    assert.equal(r.optimized.calls + r.optimized.missing, r.optimized.attempts + r.optimized.retries);
  }
});
