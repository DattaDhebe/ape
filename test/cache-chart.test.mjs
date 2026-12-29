import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { figures } from '../scripts/cache-art.mjs';
import { published as original, compare } from '../eval/agent/warm-path/report.mjs';
import { published as repeat } from '../eval/agent/cache-repeat/report.mjs';

const read = async path => (await readFile(new URL('../'+path,import.meta.url),'utf8')).replaceAll('\r\n','\n');
const delta = n => (n < 0 ? '−' : n > 0 ? '+' : '') + (100*Math.abs(n)).toFixed(2) + '%';
const change = n => (100*Math.abs(n)).toFixed(2) + '% ' + (n > 0 ? 'lower' : 'higher');

test('each README study shows its own pass counts, tokens and change at both prices', async () => {
  const files = await figures();
  const readme = await read('README.md');
  const goal = await read('GOAL.md');
  assert.equal(files.size,4);
  for (const [file,svg] of files) {
    assert.equal(await read('assets/'+file),svg);
    assert.ok(readme.includes('benchmarks/?play=1#repeat') && readme.includes('benchmarks/?play=1#first'));
    assert.ok(!readme.includes('./assets/'+file));
    assert.doesNotMatch(svg,/NaN|undefined|Infinity|<script|<foreignObject|href=/);
  }
  for (const [study,data] of [['First study',await original()],['Replication',await repeat()]]) {
    const totals = data.display.rows.filter(r => r.from === 'baseline' && r.to === 'optimized' &&
      !r.repeat && r.language === 'all' && r.workload === 'all');
    assert.equal(totals.length,2);
    for (const r of totals) {
      const name = r.agent==='codex' ? 'Codex' : 'Claude Code';
      const passes = r.baseline.first + ' → ' + r.optimized.first;
      const tokens = [r.baseline,r.optimized].map(s => s.tokens.toLocaleString('en-US')).join(' → ');
      const main = compare(r,data.rates);
      const full = compare(r,data.full);
      const cost = [main.a,main.b].map(c => '$'+c.perSuccess.toFixed(7)).join(' → ');
      const row = [name,passes,tokens,cost,change(main.savings),change(full.savings)].join(' | ');
      assert.ok(readme.includes(row),row);
      assert.ok(goal.includes(row),row);
      const desc = name + ', ' + study + '. Correct ' + passes + ' of ' + r.baseline.attempts +
        ', tokens ' + delta(r.optimized.tokens/r.baseline.tokens-1) +
        ', cost change with discounted reads ' + delta(-main.savings) +
        ', at full price ' + delta(-full.savings) + '.';
      for (const svg of files.values()) assert.ok(svg.includes(desc),desc);
    }
  }
});
