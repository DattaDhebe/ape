import assert from 'node:assert/strict';
import test from 'node:test';
import { readText } from '../eval/run.mjs';
import { origin } from '../eval/agent/return-code/origin.mjs';
import { publicRows, artifacts } from '../eval/agent/return-code/report.mjs';
import { summarize, validate } from '../eval/agent/return-code/score.mjs';
import * as wording from '../eval/agent/return-code/panel.mjs';
import * as structural from '../eval/agent/plain-reply/panel.mjs';
import { replySignature, deliverFunction } from '../profiles/function-reply.mjs';
import wordDemo from '../docs/fields/return-code-data.mjs';
import structureDemo from '../docs/fields/plain-reply-data.mjs';

test('the earlier failures remain scored as delivered even when a lone fence contained working code', async () => {
  const rows = await origin();
  for (const [agent, plain, recovered] of [['codex', 0, 24], ['claude', 25, 2]]) {
    const sample = rows.filter(t => t.agent === agent);
    assert.equal(sample.length, 32);
    assert.equal(sample.filter(t => t.pass).length, plain);
    assert.equal(sample.filter(t => t.reason === 'format' && t.code).length, recovered);
    assert.equal(sample.filter(t => t.code).length, plain + recovered);
    assert.equal(sample.filter(t => t.note).length, recovered);
    assert.ok(sample.every(t => !t.note || t.code && !t.pass));
  }
});

const source = 'function cap(n) { return n; }';
const fixed = 'function cap(n) { return Math.min(100, n); }';
const wrap = code => '\x60\x60\x60js\n' + code + '\n\x60\x60\x60';

test('structure requires an explicit output request and preserves the matching code bytes', () => {
  const direction = 'Adjust the limit to 100. Return only the function, no Markdown.';
  const request = direction + '\n' + source;
  assert.equal(replySignature(request), 'cap(n)');
  assert.equal(deliverFunction(request, wrap(fixed)), fixed);
  for (const text of [fixed, wrap(fixed.replace('cap', 'floor')), wrap(fixed.replace('(n)', '(m)')),
    wrap('function cap(n) { return'), wrap(fixed + '\n' + source), wrap(fixed) + ' Done', wrap(fixed) + wrap(source),
    wrap(fixed + '\nconsole.log(0);'), 'I changed it.\n' + wrap(fixed), null, '']) {
    assert.equal(deliverFunction(request, text), text);
  }
  for (const text of ['Adjust the limit to 100.', 'Review the implementation. Return only the function, no Markdown.',
    'Adjust the limit. Please return only the function.', direction + ' Explain the fix.',
    'Adjust the limit and write a file. Return only code without fences.', direction + ' Do not change it.',
    'Fix the limit. /* Return only the code, no Markdown. */', 'Fix the limit. "Return only code, no Markdown."',
    direction.replace('limit', 'li\u200bmit')]) {
    assert.equal(replySignature(text + '\n' + source), null);
    assert.equal(deliverFunction(text + '\n' + source, wrap(fixed)), wrap(fixed));
  }
  assert.equal(replySignature('Fix the limit.\nfunction cap(n) { /* ' + direction + ' */ return n; }'), null);
});

for (const [id, panel, demo, eligible] of [['return-code', wording, wordDemo, 1], ['plain-reply', structural, structureDemo, 3]]) {
  test(id + ' tables, gates, usage and demo rebuild from the public CSV', async () => {
    const rows = await publicRows(id);
    const { files, summaries, screen } = await artifacts(id, rows);
    const root = new URL('../eval/agent/' + id + '/', import.meta.url);
    for (const [name, body] of files) assert.ok(await readText(new URL(name, root)) === body, name);
    assert.equal(screen.unsafe, 0);
    assert.equal(screen.coverage, eligible);
    assert.equal(screen.selected, 4);
    for (const [agent, report] of Object.entries(summaries)) {
      const sample = rows.filter(r => r.agent === agent);
      const detail = demo.clients[agent];
      assert.equal(detail.decision, report.decision);
      assert.equal(detail.supported, report.supported);
      for (const [key, s] of Object.entries(detail.samples)) {
        const slice = sample.filter(r => key === 'all' || r.id.startsWith(key + '-') || String(r.round) === key);
        for (const [kind, name] of [['original', 'original'], ['replicate', 'replicate'], ['raw', 'installed'], ['candidate', 'installed']]) {
          const calls = slice.filter(t => t.arm === name);
          const v = s[kind];
          assert.equal(v.total, calls.length);
          assert.equal(v.passes, calls.filter(t => kind === 'candidate' ? t.delivered : t.passed).length);
          assert.equal(v.passes + v.syntax, calls.filter(t => t.code).length);
          assert.equal(v.passes + v.syntax + v.wrong, calls.length);
          assert.equal(v.tokens, calls.reduce((n, t) => n + t.input + t.cacheRead + t.cacheWrite + t.output, 0));
          for (const [price, rate] of [['discounted', 0.1], ['full', 1]]) {
            const cost = calls.reduce((n, t) => n + t.extraCost +
              (t.input + rate * t.cacheRead + 1.25 * t.cacheWrite + 4 * t.output) / 1e6, 0);
            assert.ok(Math.abs(v[price].cost - cost) < 1e-10);
            if (!v.passes) assert.equal(v[price].perSuccess, null);
            else assert.ok(Math.abs(v[price].perSuccess - cost / v.passes) < 1e-10);
          }
        }
        assert.equal(s.raw.tokens, s.candidate.tokens);
        assert.equal(s.candidate.passes - s.raw.passes, s.changed - s.failed);
      }
    }
    const study = await panel.protocol();
    const corrupt = edits => assert.throws(() => validate(study, [{ ...rows[0], ...edits }, ...rows.slice(1)]));
    corrupt({ reply: 'private' });
    corrupt({ input: -1 });
    corrupt({ passed: !rows[0].passed });
    corrupt({ id: rows[1].id });
    assert.throws(() => validate(study, rows.slice(1)));
  });
}

test('a bad unwrapping, missing usage or weak repeat blocks the decision', () => {
  const list = [];
  for (const round of [1, 2, 3]) for (const arm of ['original', 'replicate', 'installed']) {
    for (const id of ['en-1', 'ja-1', 'es-1']) {
      const changed = arm === 'installed' && id !== 'es-1';
      const passed = id === 'es-1';
      list.push({ id, round, arm, matched: true, passed, changed, delivered: passed || changed,
        status: 'client', input: 100, cacheRead: 100, output: 10, cacheWrite: 0, extraCost: 0 });
    }
  }
  const result = rows => summarize(rows, { eligible: true });
  assert.equal(result(list).decision, 'stretch');
  assert.equal(result(list.map(r => r.arm === 'replicate' && r.round === 2 ? { ...r, passed: true } : r)).decision, 'below');
  const wrong = result(list.map(r => r.changed && r.round === 2 ? { ...r, delivered: false } : r));
  assert.equal(wrong.supported, false);
  assert.equal(wrong.all.wrong, 2);
  const missing = result([{ ...list[0], status: 'unknown', matched: false }, ...list.slice(1)]);
  assert.equal(missing.decision, 'inconclusive');
  assert.equal(missing.all.original.tokens, null);
  assert.equal(missing.all.original.discounted.perSuccess, null);
  assert.equal(result(list.map(r => r.arm === 'original' ? { ...r, passed: false } : r)).decision, 'inconclusive');
});
