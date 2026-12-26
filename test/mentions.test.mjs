import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { realpath, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { protocol, source } from '../eval/agent/mentions/screen.mjs';
import { verify } from '../eval/agent/mentions/activation.mjs';
import { mention, sourceTurn } from '../profiles/mentions.mjs';
import { sha256 } from '../eval/run.mjs';
import { studyScript } from '../scripts/export-mentions.mjs';

const study = await protocol();
const observed = JSON.parse(await source('openings.json'));

test('both document selectors face the same unseen panel and preserve the dictation failure', () => {
  const { rows, prior, next } = verify(study, observed);
  assert.equal(prior.eligible, false);
  assert.equal(next.eligible, false);
  assert.ok(rows.every(r => r.prior === null));
  assert.deepEqual(rows.filter(r => r.next).map(r => r.id), [3, 5, 9, 11, 14, 29, 30, 35, 83]);
  assert.equal(next.missed.length, 28);
  assert.deepEqual(next.errors, [83]);
  assert.equal(rows[82].expected, null);
  assert.equal(rows[82].next, 'operations/loans.md');
  assert.equal(observed.rows[82].supplied - observed.rows[82].plain, 96);
  for (const [k, n] of Object.entries({ plain: 3383, supplied: 4280, added: 4035 })) {
    assert.equal(observed.rows.reduce((s, r) => s + r[k], 0), n);
  }
  for (const change of [d => d.rows[82].codex = null, d => d.rows[4].prior = d.rows[4].claude,
    d => d.rows[82].claude = 'visits.md', d => d.rows[28].added++, d => d.rows[1].supplied++,
    d => d.rows[2].raw = 'unexpected', d => d.digest = 'wrong', d => d.rows.shift()]) {
    const copy = structuredClone(observed);
    change(copy);
    assert.throws(() => verify(study, copy));
  }
});

test('a single fresh grant is bound to approved file bytes, including on misses and concurrent requests', async t => {
  const name = 'fixture.txt';
  const dir = await mkdtemp(join(await realpath(tmpdir()), 'ape-source-grant-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 4 }));
  const text = study.documents['visits.md'];
  await writeFile(join(dir, name), text);
  const options = { root: dir, approved: true, fresh: true, readOnly: true, reviewed: { [name]: sha256(text) } };
  const request = 'From fixture.txt, list the visiting hours. No markdown.';
  const unchanged = { request, source: null, added: 0 };
  const trap = t.mock.fn(() => { throw Error('Getter called'); });
  const unsafe = Object.defineProperty({}, name, { enumerable: true, get: trap });
  for (const reviewed of [unsafe, new Proxy(options.reviewed, { ownKeys: trap }), { [name]: sha256(text.trim()) },
    { ...options.reviewed, 'password.txt': sha256(text) }]) {
    assert.deepEqual(await sourceTurn({ ...options, reviewed })(request), unchanged);
  }
  assert.equal(trap.mock.callCount(), 0);
  for (const key of ['approved', 'fresh', 'readOnly']) {
    assert.deepEqual(await sourceTurn({ ...options, [key]: 1 })(request), unchanged);
  }
  const once = sourceTurn(options);
  assert.equal((await once('What time do you open?')).source, null);
  assert.deepEqual(await once(request), unchanged);
  const active = sourceTurn(options);
  const first = active(request);
  assert.deepEqual(await active(request), unchanged);
  const result = await first;
  assert.equal(result.source, name);
  assert.ok(result.request.endsWith('\n\n' + request));
  assert.deepEqual(JSON.parse(result.request.split('\n')[1]), { path: name, text });
  for (const control of ['Use only this chat, with document retrieval disabled. Did I paste the hours from fixture.txt?',
    'Read fixture.txt tomorrow and tell me the hours.', 'Read fixture.txt.bak and extract the date.',
    'From fixture.txt and outside.md, list visiting hours.', 'From ../fixture.txt, list the hours.',
    'Proofread "From fixture.txt, list the visiting hours."']) assert.equal(mention(control, [name]), null);
  await writeFile(join(dir, name), text + 'New hours.\n');
  assert.deepEqual(await sourceTurn(options)(request), unchanged);
});

const page = file => source('../../../docs/contextual/' + file);
const [script, html, viewer] = await Promise.all(['mentions-data.js', 'mentions.html', 'handbook.js'].map(page));
const data = JSON.parse(runInNewContext(script + '\nJSON.stringify(window.apeMentions)', { window: {} }));

function open(apeMentions, hash = '') {
  const element = () => ({
    children: [], append(e) { this.children.push(e); }, replaceChildren() { this.children = []; },
    addEventListener(event, fn) { this[event] = fn; },
  });
  const ui = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => [id, element()]));
  ui.study.hidden = true;
  ui.group.value = ui.outcome.value = 'all';
  runInNewContext(viewer, { window: { apeMentions, location: { hash } }, document: {
    getElementById: id => ui[id], createElement: element,
  } });
  return ui;
}

test('the viewer shows both decisions, including the unexpected file and correct token costs', async () => {
  assert.equal(script, await studyScript());
  assert.deepEqual(data.documents, study.documents);
  assert.equal(open().study.hidden, true);
  for (const change of [d => d.rows.pop(), d => d.rows[0].supplied++,
    d => d.rows[82].prior = 'visits.md', d => d.rows[82].selected = null,
    d => delete d.documents['visits.md']]) {
    const copy = structuredClone(data);
    change(copy);
    assert.equal(open(copy).study.hidden, true);
  }
  const ui = open(data, '#83');
  assert.equal(ui.case.value, '83');
  assert.equal(ui.explanation.hidden, false);
  assert.equal(ui.expected.textContent, 'None');
  assert.equal(ui.source.textContent, study.documents['operations/loans.md']);
  assert.equal(ui.added.textContent, '(+96)');
  const kind = r => r.next ? (r.next === r.expected ? 'match' : 'unwanted') : r.expected ? 'miss' : 'control';
  const { rows } = verify(study, observed);
  for (const group of ['all', ...new Set(rows.map(r => r.group))]) {
    for (const outcome of ['all', 'match', 'miss', 'unwanted', 'control']) {
      ui.group.value = group;
      ui.outcome.value = outcome;
      ui.group.change();
      const selected = rows.filter(r => (group === 'all' || r.group === group) &&
        (outcome === 'all' || kind(r) === outcome));
      assert.equal(ui.case.children.length, selected.length);
      assert.equal(ui.detail.hidden, !selected.length);
      for (const row of selected) {
        assert.equal(ui.case.value, String(row.id));
        assert.equal(ui.request.textContent, study.tasks[row.id - 1].request);
        assert.equal(ui.expected.textContent, row.expected ?? 'None');
        assert.equal(ui.selected.textContent, row.next ?? 'None');
        assert.equal(ui.prior.textContent, 'None');
        assert.equal(ui.source.textContent, study.documents[row.next ?? row.expected] ?? '');
        assert.equal(Number(ui.supplied.textContent), observed.rows[row.id - 1].supplied);
        assert.equal(ui.explanation.hidden, kind(row) !== 'unwanted');
        ui.next.click();
      }
    }
  }
  ui.jump.click();
  assert.equal(ui.case.value, '83');
});
