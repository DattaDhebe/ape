import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readText } from '../eval/run.mjs';
import { buildExtra } from '../scripts/export-extra-clients.mjs';
import { publishedResults } from '../eval/agent/suite-feedback/summary.mjs';
import { comparison } from '../eval/agent/suite-feedback/views.mjs';

const read = file => readText(new URL('../' + file, import.meta.url));
const generated = await buildExtra();
const extra = vm.runInNewContext(generated.script + '\nextraClients');

test('the 72 additional receipts reproduce the CSV, all short request views and workload tables', async () => {
  assert.equal(await read('docs/reporter/clients-data.js'), generated.script);
  assert.equal(await read('docs/reporter/clients.csv'), generated.csv);
  assert.equal(await read('eval/agent/extra-clients/results.md'), generated.report);
  const [header, ...lines] = generated.csv.trimEnd().split('\n');
  assert.equal(lines.length, 72);
  assert.equal(new Set(lines.map(line => line.split(',').slice(0, 6).join(','))).size, 72);
  assert.equal(extra.pairs.length, 36);
  const records = JSON.parse(await read('eval/agent/extra-clients/evidence.json')).trials;
  let views = 0;
  for (const agent of ['pi', 'opencode', 'qwen'])
    for (const language of [undefined, 'en', 'es', 'fr'])
      for (const workload of [undefined, 'extraction', 'classification'])
        for (const repeat of [undefined, 1, 2])
          for (const price of ['observed', 'full']) {
            const v = comparison(extra, { agent, language, workload, repeat, price, after: 'counts' });
            for (const [arm, shown] of [['baseline', v.before], ['optimized', v.after]]) {
              const used = records.filter(row => row.agent === agent && row.arm === arm &&
                (!language || row.id.endsWith('-' + language)) && (!repeat || row.repeat === repeat) &&
                (!workload || row.id.startsWith(workload === 'classification' ? 'label-' : 'fields-')));
              assert.equal(shown.attempts, used.length);
              assert.equal(shown.first, used.filter(t => t.success).length);
              assert.equal(shown.tokens, used.reduce((s, t) => s + t.input + t.output, 0));
              assert.equal(shown.knownCost, used.reduce((s, t) => s + t.input + 4 * t.output, 0) / 1e6);
            }
            views++;
          }
  assert.equal(views, 216);
  for (const [i, row] of records.entries()) {
    const values = lines[i].split(',');
    assert.equal(values.length, header.split(',').length);
    assert.equal(values[2], row.id);
    assert.equal(values[5], row.arm === 'baseline' ? 'Original' : 'Guide only');
    assert.equal(values[6], row.status);
    assert.equal(Number(values[7]), Number(row.success));
    assert.equal(values[7], values[8]);
    assert.equal(Number(values[11]), (row.input + 4 * row.output) / 1e6);
  }
});

test('README and release figures follow the five client ledgers, including cost increases', async () => {
  const main = await publishedResults();
  const readme = await read('README.md');
  const notes = await read('releases/v0.8.0.md');
  const money = amount => '$' + amount.toFixed(6);
  const names = { codex: 'Codex', claude: 'Claude Code', opencode: 'OpenCode', qwen: 'Qwen Code', pi: 'Pi' };
  const change = (a, b, up = 'higher', down = 'lower') =>
    (100 * Math.abs(b / a - 1)).toFixed(1) + '% ' + (b > a ? up : down);
  for (const [agent, name] of Object.entries(names)) {
    const primary = ['codex', 'claude'].includes(agent);
    const { before, after } = comparison(primary ? main : extra, { agent, after: primary ? 'optimized' : 'counts' });
    const cells = [before, after];
    const pair = fn => cells.map(fn).join(' → ');
    const pass = pair(t => t.first + '/' + t.attempts);
    const row = [name, pass, pair(t => t.tokens.toLocaleString('en-US')), pair(t => money(t.knownCost)),
      pair(t => money(t.costPerSuccess))].join(' | ');
    assert.ok(readme.includes(row), name);
    const release = [name, pass, change(before.tokens, after.tokens, 'more', 'fewer'),
      change(before.knownCost, after.knownCost), change(before.costPerSuccess, after.costPerSuccess)];
    assert.ok(notes.includes('| ' + release.join(' | ') + ' |'), name);
  }
  assert.equal(main.release, false);
  assert.ok(readme.includes('benchmarks/?play=1#reporter') && readme.includes('benchmarks/?play=1#short'));
  assert.equal(new Set([...readme.matchAll(/src="\.\/docs\/reporter\/icons\/(.+?\.svg)"/g)].map(m => m[1])).size, 5);
});
