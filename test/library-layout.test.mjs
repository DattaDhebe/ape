import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { sizes } from '../docs/scope/library-layout.mjs';
import { layout, original, paths } from '../eval/agent/library/layout.mjs';
import { rule } from '../eval/agent/workspace/client.mjs';
import { restoreOverview } from '../profiles/overview-guide.mjs';

const read = name => readFileSync(new URL('../docs/scope/' + name, import.meta.url), 'utf8');

test('the handbook comparison maps each starting folder to its actual UTF-8 size', () => {
  const html = read('library.html');
  const folders = [...html.matchAll(/data-start="([a-z]+)"/g)].map(m => m[1]);
  assert.deepEqual(folders.sort(), ['root', ...paths.map(path => path.slice(9))].sort());
  assert.deepEqual(Object.keys(sizes), ['baseline', 'scoped', 'optimized']);
  for (const agent of ['codex', 'claude']) {
    for (const [arm, expected] of Object.entries(sizes)) {
      const { root, sections } = layout(agent, arm);
      const details = sections.map(s => [s.path.slice(9), Buffer.byteLength(s.text)]);
      assert.deepEqual({ root: Buffer.byteLength(root), ...Object.fromEntries(details) }, expected);
    }
    const { root, sections } = layout(agent, 'optimized');
    const file = agent === 'codex' ? 'AGENTS.md' : 'CLAUDE.md';
    assert.equal(restoreOverview(root, file, rule, path => sections.find(s => s.path === path).text), original);
    for (const path of paths) {
      const summary = original.split('## ' + path + '\n\n')[1].split('\n\n')[0];
      assert.ok(root.includes('## ' + path + '\n\n' + summary + '\n\n'));
      assert.ok(!layout(agent, 'scoped').root.includes(summary));
      assert.ok(sections.every(s => !s.text.includes(summary)));
    }
  }
});

test('the interactive study shows all six measures with offline evidence and motion controls', () => {
  const html = read('library.html');
  assert.deepEqual([...html.matchAll(/data-key="(\w+)"/g)].map(m => m[1]),
    ['unit', 'passed', 'tokens', 'spend', 'nCalls', 'references']);
  assert.ok(html.includes("connect-src 'none'"));
  assert.ok(html.includes('href="library.csv" download'));
  const js = read('library.mjs');
  for (const [, id] of js.matchAll(/\$\('([^']+)'\)/g)) assert.ok(html.includes('id="' + id + '"'), id);
  assert.match(js, /prefers-reduced-motion/);
  assert.doesNotMatch(js, /fetch\(|innerHTML|XMLHttpRequest|localStorage/);
});
