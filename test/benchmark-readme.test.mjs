import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { benchmarkFiles } from '../scripts/export-benchmark.mjs';
import { perSuccess, published, saving } from '../eval/agent/constrained/report.mjs';
import { mix } from '../eval/agent/constrained/summary.mjs';

const read = async path => (await readFile(new URL('../' + path, import.meta.url), 'utf8')).replaceAll('\r\n', '\n');
const usd = n => '$' + n.toFixed(6);
const accuracy = a => (100 * a.passes / a.attempts).toFixed(1) + '%';
const tokens = a => a.tokens.toLocaleString('en-US');
const cost = a => usd(perSuccess(a, 'discounted'));

test('README shows both clients and the paired totals before the setup instructions', async () => {
  const rows = await published();
  const readme = await read('README.md');
  const section = readme.split('## `// START_HERE`')[0].split('## Agent benchmark\n')[1];
  assert.ok(section);
  const groups = rows.filter(r => !r.repeat);
  assert.ok(section.includes(groups.filter(r => r.target).length + ' of ' + groups.length));
  assert.match(section, /languages\/constraints\.html/);
  assert.match(section, /languages\/constraints\.csv/);
  for (const row of mix(rows).filter(row => row.task === 'all')) {
    const name = row.agent === 'codex' ? 'Codex' : 'Claude Code';
    const fields = [a => a.passes + '/' + a.attempts, tokens, a => usd(a.discounted), cost];
    const cells = fields.map(f => [row.baseline, row.optimized].map(f).join(' → '));
    assert.ok(section.includes('| ' + [name, ...cells].join(' | ') + ' |'));
    assert.ok(section.includes((100 * saving(row, 'discounted')).toFixed(1) + '% in ' + name));
  }
});

test('light and dark chart exports for desktop and mobile reproduce the verified ledger', async () => {
  const files = await benchmarkFiles();
  const readme = await read('README.md');
  const data = await published();
  const rows = mix(data).filter(row => row.task === 'all');
  assert.equal(files.size, 8);
  assert.ok(readme.includes('benchmarks/?play=1#format'));
  assert.ok(readme.includes('languages/constraints.html'));
  for (const [file, svg] of files) {
    assert.equal(await read('assets/' + file), svg);
    assert.ok(!readme.includes('./assets/' + file));
    assert.match(svg, /aria-labelledby="title desc"/);
    assert.doesNotMatch(svg, /<(script|image|foreignObject)|href=|url\(|NaN|Infinity/i);
    if (file.startsWith('accuracy-')) {
      assert.match(svg, /<desc id="desc">Correct out of 10/);
      const counts = data.filter(r => !r.repeat).map(r => r.baseline.passes + ' → ' + r.optimized.passes);
      const labels = Array.from(svg.matchAll(/>(\d+ → \d+)<\/text>/g), m => m[1]);
      assert.deepEqual(labels, counts);
      continue;
    }
    assert.match(svg, /<desc id="desc">Before uses plain text/);
    for (const row of rows) for (const a of [row.baseline, row.optimized]) {
      for (const metric of [accuracy, tokens, cost]) assert.ok(svg.includes('>' + metric(a) + '</text>'));
    }
  }
});
