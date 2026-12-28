import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { published as limits } from '../eval/agent/ceiling/report.mjs';
import { published as notes } from '../eval/agent/gloss/run.mjs';

const read = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
const integer = n => n.toLocaleString('en-US');
const rows = text => text.split(/\r?\n/).filter(line => line.startsWith('| ')).map(line => line.split(' | ').slice(1));

test('GOAL and README totals reflect both trials and count all initial calls and retries', async () => {
  const [goal, readme] = await Promise.all(['GOAL.md', 'README.md'].map(read));
  const goalRows = rows(goal);
  const mainRows = rows(readme);
  let initial = 0, retries = 0;
  for (const published of [limits, notes]) {
    const report = await published();
    for (const row of report.filter(r => r.task === 'all' && r.language === 'all' && !r.repeat)) {
      const { baseline: a, optimized: b } = row;
      initial += a.attempts + b.attempts;
      retries += a.retries + b.retries;
      const compare = (key, print = integer) => print(a[key]) + ' → ' + print(b[key]);
      const name = row.agent === 'codex' ? 'Codex' : 'Claude Code';
      const common = [name, compare('first'), compare('success')];
      const end = (row.savings * 100).toFixed(2) + '% |';
      assert.ok(goalRows.some(r => r.join('|') === [...common, compare('retries'), end].join('|')));
      assert.ok(mainRows.some(r => r.join('|') === [...common, compare('tokens'),
        compare('perSuccess', n => n.toFixed(7)), end].join('|')));
      assert.equal(row.target, false);
    }
  }
  for (const page of [goal, readme]) {
    assert.ok(page.includes(initial + ' ') && page.includes(retries + ' retries'));
    assert.match(page, /two (?:previously correct )?final (?:answers|passes)/);
  }
});

test('overview and project goal both point to the label checker instructions', async () => {
  const tools = await read('docs/tools.md');
  assert.match(tools, /^## Check a label or ID before retrying$/m);
  for (const page of ['README.md', 'GOAL.md']) assert.ok((await read(page)).includes('docs/tools.md#check-a-label-or-id-before-retrying'));
  for (const sample of ['--label "access/billing/display"', '--id "PK-/4/NONE"']) {
    assert.equal(tools.split(sample).length, 3);
  }
});
