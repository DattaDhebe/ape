import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { figures } from '../scripts/benchmark-art.mjs';
import { published } from '../eval/agent/patch-search/report.mjs';

const read = async file => (await readFile(new URL('../'+file,import.meta.url),'utf8')).replaceAll('\r\n','\n');

test('README repair charts retain matched losses and the missing Codex charge', async () => {
  const readme = (await read('README.md')).split('### Can APE suggest a tested fix before the agent edits?')[1].split('<details>')[0];
  const { rows } = await published();
  const totals = rows.filter(r => !r.repeat && r.language === 'all' && r.filter === 'all');
  const files = await figures();
  assert.equal(totals.length, 2);
  assert.equal(files.size, 4);
  for (const [file, svg] of files) {
    assert.equal(await read('assets/'+file),svg);
    assert.ok(readme.includes('benchmarks/?play=1#repairs'));
    assert.ok(!readme.includes('./assets/'+file));
    assert.doesNotMatch(svg,/NaN|undefined|Infinity|<script|<foreignObject|href=/);
    for (const {agent, primary:p} of totals) {
      const name = agent === 'codex' ? 'Codex' : 'Claude Code';
      const pair = fn => [p.a, p.b].map(fn).join(' → ');
      const verified = pair(t => t.first);
      assert.ok(svg.includes(name+' '+verified+' of '+p.a.attempts+' verified, '+p.gained+' gained and '+p.lost+' lost.'));
      const change = p.savings === null ? 'Cost change unknown' :
        (100*Math.abs(p.savings)).toFixed(2)+'% '+(p.savings>0?'lower':'higher');
      assert.ok(svg.includes(change));
      const cells = [name, pair(t => t.working), verified,
        pair(t => (t.missing?'at least ':'')+t.tokens.toLocaleString('en-US')),
        pair(t => t.perSuccess === null ? 'unknown' : '$'+t.perSuccess.toFixed(6))];
      assert.ok(readme.includes(cells.join(' | ')+(p.savings===null?'':' ('+change+')')));
    }
  }
});
