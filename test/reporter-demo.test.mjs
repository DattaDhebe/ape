import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const html = read('docs/reporter/index.html');

test('the live download matches the packaged reporter with the project license', () => {
  assert.equal(read('docs/reporter/reporter.mjs'),
    read('reporter.mjs').trimEnd() + '\n\n/*\n' + read('LICENSE').trimEnd() + '\n*/\n');
  assert.equal(JSON.parse(read('package.json')).scripts['test:compact'],
    html.match(/id="command">([^<]+)</)[1]);
  assert.match(html, /href="reporter\.mjs" download/);
  assert.match(html, /connect-src 'none'/);
  assert.match(read('docs/index.html'), /ape\/reporter\//);
});

test('the live comparison reproduces the three paired counts and reductions for every case', () => {
  const data = runInNewContext(read('docs/reporter/results.js') + '\nreporterResults');
  const evidence = read('eval/reporter/README.md');
  const number = n => n.toLocaleString('en-US');
  assert.deepEqual(Array.from(data, r => r.node), ['v22.22.0', 'v24.22.3']);
  for (const { node, encoding, samples } of data) {
    assert.equal(encoding, 'o200k_base');
    assert.ok(html.includes('>' + node.slice(1) + '</option>'));
    assert.deepEqual(Object.keys(samples).sort(), ['broader', 'failure', 'focus', 'mixed']);
    for (const [key, runs] of Object.entries(samples)) {
      assert.ok(html.includes('value="' + key + '"'));
      assert.equal(runs.length, 3);
      const { pass, fail } = runs[0];
      assert.ok(runs.every(r => r.pass === pass && r.fail === fail && r.full >= r.compact &&
        Number.isSafeInteger(r.full) && Number.isSafeInteger(r.compact) && r.compact > 0));
      const sum = field => runs.reduce((n, r) => n + r[field], 0);
      const pct = (100 * (1 - sum('compact') / sum('full'))).toFixed(1);
      const values = field => runs.map(r => number(r[field])).join(' · ');
      assert.ok(evidence.includes('| ' + node.slice(1) + ' | ' + pass + ' / ' + fail + ' | ' +
        values('full') + ' | ' + values('compact') + ' | ' + pct + '% |'));
    }
  }
});
