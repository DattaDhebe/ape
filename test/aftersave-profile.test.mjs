import assert from 'node:assert/strict';
import test from 'node:test';
import { confirmation, finishOnSave } from '../profiles/finish-save.mjs';
import { matchingSave } from '../eval/agent/aftersave/match.mjs';

const original = 'a'.repeat(64), current = 'b'.repeat(64), next = 'c'.repeat(64);
const saved = Object.freeze({ drained: true, singleSave: true, confirmed: true, revision: current });
const pass = total => ({ total, passed: total, failed: 0, skipped: 0, cancelled: 0, todo: 0 });
const fail = { ...pass(2), failed: 1, passed: 1 };
const replies = {
  en: 'Changes saved. Project tests passed (2/2). Additional regression checks passed (4/4).',
  es: 'Cambios guardados. Pruebas del proyecto superadas (2/2). Pruebas de regresión adicionales superadas (4/4).',
  fr: 'Modifications enregistrées. Tests du projet réussis (2/2). Tests de régression supplémentaires réussis (4/4).',
};

function host(changes = {}) {
  const calls = [];
  const step = (name, result) => (...args) => {
    calls.push([name, ...args]);
    return result;
  };
  const options = { approved: true, countsOnly: true, language: 'en', original,
    revision: step('revision', current), check: step('check', pass(2)), regression: step('regression', pass(4)),
    ...changes };
  return { options, calls, finish: finishOnSave(options) };
}

test('a verified save finishes once in the requested language with two independent passing suites', async () => {
  for (const [language, text] of Object.entries(replies)) {
    const { finish, calls } = host({ language, signal: new AbortController().signal });
    assert.equal(confirmation(language, pass(2), pass(4)), text);
    assert.deepEqual(await finish(saved), { text, suite: pass(2), regression: pass(4) });
    assert.equal(await finish({ ...saved, revision: next }), null);
    assert.deepEqual(calls, [['revision'], ['check'], ['revision'], ['regression'], ['revision']]);
  }
});

test('malformed approvals, unsupported locales and invalid or unchanged revisions never run a check', async () => {
  const invalid = [false, null, undefined, 'true', 1];
  const revisions = [undefined, 1, '', 'z'.repeat(64), 'b'.repeat(63), current.toUpperCase(), current + '\n'];
  const options = [
    ...['approved', 'countsOnly'].flatMap(key => invalid.map(value => ({ [key]: value }))),
    ...['check', 'regression', 'revision'].map(key => ({ [key]: true })),
    ...[null, { aborted: false }, Object.create(AbortSignal.prototype), AbortSignal.abort(),
      new Proxy(new AbortController().signal, {})].map(signal => ({ signal })),
    ...['constructor', '__proto__', 'EN', ['en'], null].map(language => ({ language })),
    ...revisions.map(original => ({ original })),
  ];
  for (const changes of options) {
    const { finish, calls } = host(changes);
    assert.equal(await finish(saved), null);
    assert.deepEqual(calls, []);
  }
  for (const event of [undefined, null, {}, ...[original, ...revisions].map(revision => ({ ...saved, revision })),
    ...['drained', 'singleSave', 'confirmed'].flatMap(key => invalid.map(value => ({ ...saved, [key]: value })))]) {
    const { finish, calls } = host();
    assert.equal(await finish(event), null);
    assert.deepEqual(calls, []);
  }
});

test('inherited, proxied and accessor-backed permissions cannot authorize a test run', async () => {
  let invoked = false;
  const malformed = (obj, key) => [null, undefined, Object.create(obj), new Proxy(obj, {}),
    Object.defineProperty({ ...obj }, key, { get() { invoked = true; return true; } })];
  const { options, calls } = host();
  for (const opts of malformed(options, 'approved')) assert.equal(await finishOnSave(opts)(saved), null);
  for (const event of malformed(saved, 'confirmed')) assert.equal(await finishOnSave(options)(event), null);
  assert.equal(invoked, false);
  assert.deepEqual(calls, []);
});

test('both suites require clean, complete counts without private details or skipped checks', async () => {
  let accessed = false;
  for (const counts of [null, pass(0), fail, { ...pass(2), passed: 3 }, { ...pass(2), log: 'private' },
    new Proxy(pass(3), {}), { ...pass(2), get total() { accessed = true; return 2; } },
    ...['skipped', 'cancelled', 'todo'].map(k => ({ ...pass(2), passed: 1, [k]: 1 }))]) {
    assert.equal(confirmation('en', counts, pass(4)), null);
    assert.equal(confirmation('es', pass(2), counts), null);
    for (const key of ['check', 'regression']) {
      const { finish, calls } = host({ [key]: () => counts });
      assert.equal(await finish(saved), null);
      if (key === 'check') assert.deepEqual(calls, [['revision']]);
    }
  }
  assert.equal(accessed, false);
});

test('a failed revision is checked at most once and a different save can still succeed', async () => {
  for (const failure of ['check', 'regression']) {
    let revision = current;
    const { finish, calls } = host({ revision: () => revision,
      [failure]: () => {
        calls.push([failure]);
        return revision === current ? fail : pass(failure === 'check' ? 2 : 4);
      } });
    assert.equal(await finish(saved), null);
    const before = calls.length;
    assert.equal(await finish(saved), null);
    assert.equal(calls.length, before);
    revision = next;
    assert.equal((await finish({ ...saved, revision })).text, replies.en);
  }
});

test('revision changes or cancellation at any boundary prevent a stale confirmation', async () => {
  for (const boundary of [1, 2, 3]) for (const abort of [false, true]) {
    let index = 0;
    const controller = new AbortController();
    const { finish, calls } = host({ signal: controller.signal, async revision() {
      if (++index !== boundary) return current;
      if (abort) controller.abort();
      return abort ? current : next;
    } });
    assert.equal(await finish(saved), null);
    assert.equal(index, boundary);
    assert.deepEqual(calls, [['check'], ['regression']].slice(0, boundary - 1));
  }
});

test('overlapping saves and host errors disable completion for the rest of the task', async () => {
  for (const key of ['revision', 'check', 'regression']) {
    let revision = current, errors = 0;
    const { finish } = host({ revision: () => revision, [key]: async () => {
      errors++;
      throw new Error('private host failure');
    } });
    assert.equal(await finish(saved), null);
    revision = next;
    assert.equal(await finish({ ...saved, revision }), null);
    assert.equal(errors, 1);
  }
  const ready = Promise.withResolvers(), resume = Promise.withResolvers();
  const { finish, calls } = host({ check() { ready.resolve(); return resume.promise; } });
  const first = finish(saved);
  await ready.promise;
  assert.equal(await finish({ ...saved, revision: next }), null);
  resume.resolve(pass(2));
  assert.equal(await first, null);
  assert.equal(await finish(saved), null);
  assert.ok(!calls.some(([name]) => name === 'regression'));
});

test('receipts preserve the observed counts across later asynchronous host mutations', async () => {
  const project = pass(2), extra = pass(4);
  let index = 0;
  const { finish } = host({ check: () => project, regression: () => extra, async revision() {
    index++;
    if (index === 2) Object.assign(project, pass(13));
    if (index === 3) Object.assign(extra, fail);
    return current;
  } });
  const result = await finish(saved);
  project.total = extra.total = 9;
  assert.deepEqual(result, { text: replies.en, suite: pass(2), regression: pass(4) });
});

test('a count lost during snapshotting cannot become a passing receipt', async () => {
  for (const key of ['check', 'regression']) {
    const incomplete = Object.defineProperty(pass(2), 'total', { value: 2, enumerable: false });
    const { finish } = host({ [key]: () => incomplete });
    assert.equal(await finish(saved), null);
  }
});

const target = 'lib/cart.js';
const name = 'mcp__repo__write_file';
const args = { path: target, content: 'function solve() { return 0; }' };
for (const agent of ['codex', 'claude']) {
  const codex = agent === 'codex';
  const packet = (...events) => codex ? { input: events } : { messages: events };
  const call = (id, input = args, tool = name) => codex ?
    { type: 'function_call', call_id: id, name: tool, arguments: JSON.stringify(input) } :
    { role: 'assistant', content: [{ type: 'tool_use', id, name: tool, input }] };
  const result = (id, output = 'Saved.') => codex ?
    { type: 'function_call_output', call_id: id, output } :
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: output }] };
  const matches = (...events) => matchingSave(agent, packet(...events), target);

  test(agent + ' matches the most recent confirmed write with normal client wrapping', () => {
    const wrapped = codex ? 'Wall time: 0.25 seconds\nOutput:\nSaved.\n' : [{ type: 'text', text: 'Saved.\n' }];
    assert.equal(matches(call('id'), result('id')), true);
    assert.equal(matches(call('x'), result('x'), call('id'), result('id', wrapped)), true);
    for (const target of ['another.js', undefined, null, '']) {
      assert.equal(matchingSave(agent, packet(call('x'), result('x')), target), false);
    }
    assert.equal(matchingSave('other', packet(call('x'), result('x')), target), false);
  });

  test(agent + ' rejects stale, unrelated, malformed or ambiguous acknowledgments', () => {
    const quote = { role: 'user', content: JSON.stringify(packet(call('a'), result('a'))) };
    const failed = result('a');
    if (codex) failed.status = 'incomplete';
    else failed.content[0].is_error = true;
    for (const sequence of [
      [], [quote, result('a')], [call('a'), result('a'), quote],
      [call(0), result(0)], [call(' '), result(' ')], [call('a'), result('b')],
      [call('a'), result('a'), call('a'), result('a')], [call('a'), failed],
      [call('a', args, 'mcp__repo__read_file'), result('a')],
      [call('a', { ...args, content: ' ' }), result('a')], [call('a', null), result('a')],
      [call('a'), result('a', 'Saved. Other content')], [call('a'), result('a', null)],
      [{ ...call('a'), role: 'user' }, result('a')], [call('a'), { ...result('a'), role: 'assistant' }],
      [call('a'), result('a', [{ type: 'text', text: 'Saved.' }, { type: 'text', text: '' }])],
    ]) assert.equal(matches(...sequence), false);
    for (const body of [null, {}, packet(null), packet(null, call('a'), result('a'))]) {
      assert.equal(matchingSave(agent, body, target), false);
    }
    if (codex) {
      assert.equal(matches(call('b'), call('a'), result('a')), false);
      assert.equal(matches({ ...call('a'), arguments: '{bad' }, result('a')), false);
      for (const status of ['incomplete', 'failed', null, 0, '']) {
        assert.equal(matches({ ...call('a'), status }, result('a')), false);
        assert.equal(matches(call('a'), { ...result('a'), status }), false);
      }
    } else {
      const multiple = result('a');
      multiple.content.push(result('b').content[0]);
      assert.equal(matches(call('a'), multiple), false);
      for (const extra of [null, call('b').content[0]]) {
        const request = call('a');
        request.content.unshift(extra);
        assert.equal(matches(request, result('a')), false);
      }
    }
  });
}
