import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { verify } from '../eval/agent/handbook/activation.mjs';
import { checkChannels } from '../eval/agent/handbook/channels.mjs';
import { protocol, source } from '../eval/agent/handbook/screen.mjs';
import { studyScript } from '../scripts/export-handbook.mjs';

const study = await protocol();
const observed = JSON.parse(await source('openings.json'));
const read = ext => source('../../../docs/contextual/handbook' + ext);
const [html, script, viewer] = await Promise.all(['.html', '-data.js', '.js'].map(read));
const data = JSON.parse(runInNewContext(script + '\nJSON.stringify(window.apeHandbook)', { window: {} }));

test('the frozen document screen missed its minimum in every workload and attached no wrong document', () => {
  const { rows, positive, negative, eligible } = verify(study, observed);
  assert.equal(eligible, false);
  assert.deepEqual(rows.filter(r => r.selected).map(r => r.id), [3, 5, 6]);
  assert.deepEqual(Object.values(positive).map(r => r.correct), [3, 0, 0]);
  assert.deepEqual(Object.values(positive).map(r => r.unchanged), [9, 12, 12]);
  assert.equal(Object.values(negative).length, 6);
  for (const r of Object.values(negative)) assert.equal(r.unchanged, 12);
  assert.ok(rows.every(r => !r.selected || r.selected === r.expected));
  // Several controls never name one of the approved files. Count a final
  // full stop as punctuation but exclude lookalikes such as shipping.md.bak.
  const mentions = t => [...t.request.matchAll(/(?<![a-zA-Z0-9_./-])(?:notes\/show\.txt|rules\/priority\.txt|shipping\.md)(?![a-zA-Z0-9_/-]|\.\w)/g)].length;
  const controls = study.tasks.filter(t => !t.expected);
  assert.deepEqual(Object.keys(negative).map(k => controls.filter(t => t.group === k && mentions(t)).length),
    [8, 0, 12, 10, 7, 5]);
  assert.deepEqual([0, 1, 2].map(n => controls.filter(t => mentions(t) === n).length), [30, 41, 1]);
  const sum = k => observed.rows.reduce((s, r) => s + r[k], 0);
  assert.deepEqual(['plain', 'supplied', 'added'].map(sum), [2457, 2688, 1069]);
  for (const change of [d => d.digest = 'wrong', d => d.rows.pop(), d => d.rows[0].plain++,
    d => d.rows[2].added--, d => d.rows[2].claude = null, d => d.rows[1].prompt = 'Unexpected']) {
    const copy = structuredClone(observed);
    change(copy);
    assert.throws(() => verify(study, copy));
  }
});

test('the supplemental channel audit rejects extra documents, even when line endings or roles differ', () => {
  const text = study.documents['shipping.md'];
  const final = JSON.stringify({ text }) + '\nSample request';
  for (const agent of ['codex', 'claude']) {
    const key = agent === 'codex' ? 'input' : 'messages';
    const packet = { [key]: [{ role: 'user', content: [{ text: final }] }] };
    const check = data => checkChannels(data, agent, study.documents, final);
    check(packet);
    for (const extra of [{ system: text }, { instructions: text.replaceAll('\n', '\r\n') },
      { tools: [{ description: study.documents['notes/show.txt'].split('\n')[1] }] },
      { [key]: [{ role: 'developer', content: [{ text: JSON.stringify(text) }] }, ...packet[key]] },
      { [key]: [...packet[key], ...structuredClone(packet[key])] }]) {
      assert.throws(() => check({ ...packet, ...extra }), /outside the final user text/);
    }
  }
});

function open(apeHandbook) {
  const element = () => ({
    children: [], append(e) { this.children.push(e); }, replaceChildren() { this.children = []; },
    addEventListener(event, fn) { this[event] = fn; },
  });
  const ui = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => [id, element()]));
  ui.study.hidden = true;
  ui.group.value = ui.outcome.value = 'all';
  runInNewContext(viewer, { window: { apeHandbook }, document: {
    getElementById: id => ui[id], createElement: element,
  } });
  return ui;
}

test('only verified public fixtures enter the viewer and incomplete data keeps the fallback visible', async () => {
  assert.equal(script, await studyScript());
  assert.deepEqual(data.documents, study.documents);
  assert.doesNotMatch(viewer, /innerHTML|fetch\(|localStorage/);
  assert.equal(open().study.hidden, true);
  for (const change of [d => d.rows.pop(), d => d.rows[0].supplied++,
    d => d.rows[2].selected = 'shipping.md', d => d.rows[42].expected = 'shipping.md',
    d => delete d.documents['notes/show.txt']]) {
    const copy = structuredClone(data);
    change(copy);
    assert.equal(open(copy).study.hidden, true);
  }
});

test('each filter shows the recorded example, expected document, selected path and input sizes', () => {
  const ui = open(data);
  assert.equal(ui.study.hidden, false);
  const { tasks, documents } = study;
  for (const group of ['all', ...new Set(tasks.map(t => t.group))]) {
    for (const outcome of ['all', 'match', 'miss', 'control']) {
      ui.group.value = group;
      ui.outcome.value = outcome;
      ui.outcome.change();
      const subset = tasks.filter(t => (group === 'all' || t.group === group) &&
        (outcome === 'all' || outcome === (observed.rows[t.id - 1].claude ? 'match' : t.expected ? 'miss' : 'control')));
      assert.deepEqual(ui.case.children.map(x => Number(x.value)), subset.map(t => t.id));
      assert.equal(ui.empty.hidden, !!subset.length);
      assert.equal(ui.detail.hidden, !subset.length);
      for (const [index, task] of subset.entries()) {
        const row = observed.rows[task.id - 1];
        assert.equal(ui.request.textContent, task.request);
        assert.equal(ui.expected.textContent, task.expected ?? 'None');
        assert.equal(ui.selected.textContent, row.codex ?? 'None');
        assert.equal(ui.source.textContent, documents[task.expected] ?? '');
        assert.equal(ui.reference.hidden, !task.expected);
        assert.equal(ui.position.textContent, (index + 1) + ' of ' + subset.length);
        assert.equal(Number(ui.plain.textContent), row.plain);
        assert.equal(Number(ui.supplied.textContent), row.supplied);
        ui.next.click();
      }
    }
  }
  ui.reset.click();
  ui.browse.keydown({ key: 'ArrowLeft', preventDefault() {} });
  assert.equal(ui.case.value, '108');
  ui.case.value = '3';
  ui.case.change();
  assert.equal(ui.added.textContent, '(+75)');
  ui.prev.click();
  assert.equal(ui.case.value, '2');
});
