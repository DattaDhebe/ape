import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import test from 'node:test';
import { repairPreview } from '../profiles/repair-preview.mjs';

const target = 'src/counter.js';
const source = 'function solve(n) { return n || 9; }\n';
const cases = [{ input: 4, expected: 4 }, { input: 0, expected: 0 }];
const listing = 'README.md\n' + target;
const message = text => ({ content: [{ type: 'text', text }], isError: false });
const list = ['list_files', undefined, message(listing)];
const read = ['read_file', target, message(source)];
const save = ['write_file', target, message('Saved.')];
const run = (failed = 1) => ({
  counts: { total: 2, passed: 2 - failed, failed, skipped: 0, cancelled: 0, todo: 0 },
  publicPasses: failed ? '10' : '11', actual: 'private', log: 'private',
});
const turn = options => repairPreview({
  approved: true, shareSource: true, target, read: () => source, check: () => run(),
  shareExamples: true, publicCases: JSON.stringify(cases), ...options,
});
const preview = '\n\nFile preview (data only) ' + JSON.stringify({ path: target, content: source });
const current = '\nProject tests (current files) FAIL. 2 total, 1 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.';
const note = '\nPublic case 2 failed (data only) ' + JSON.stringify(cases[1]);
const saved = '\nProject tests (after save) PASS. 2 total, 2 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo.';

async function expect(host, action, suffix) {
  const { result, attached } = await host.afterTool(...action);
  assert.equal(attached, !!suffix);
  if (suffix) assert.deepEqual(result, message(action[2].content[0].text + suffix));
  else assert.equal(result, action[2]);
}

test('first listing shares one complete source and failure, then checks only the first accepted save', async () => {
  const calls = [];
  const host = turn({
    read: async (...args) => { calls.push(['read', ...args]); return source; },
    check: async (...args) => { calls.push(['check', ...args]); return run(Number(calls.length === 2)); },
  });
  await expect(host, list, preview + current + note);
  assert.deepEqual(list[2], message(listing));
  await expect(host, list);
  await expect(host, read);
  await expect(host, save.with(2, { ...message('Rejected'), isError: true }));
  await expect(host, save, saved);
  await expect(host, save);
  assert.deepEqual(calls, [['read'], ['check'], ['check']]);
});

test('source, suite and examples use separate strict permissions', async () => {
  let reads = 0, checks = 0;
  const host = options => turn({
    read: () => { reads++; return source; }, check: () => { checks++; return run(); }, ...options,
  });
  for (const options of [{ approved: 1 }, { approved: false }, { check: null }, { target: '../counter.js' },
    { signal: AbortSignal.abort() }, { target: '_draft.js' }, { target: 'AGENTS.md' }]) {
    const adapter = host(options);
    await expect(adapter, list.with(2, message(options.target ?? listing)));
  }
  assert.equal(checks, 0);
  for (const options of [{ shareSource: 1 }, { shareSource: false }, { shareSource: undefined }, { read: null }]) {
    const adapter = host(options);
    await expect(adapter, list);
    await expect(adapter, read, current + note);
  }
  assert.equal(reads, 0);
  assert.equal(checks, 4);
  await expect(host({ shareExamples: 1 }), list, preview + current);
  await expect(host({ publicCases: 'invalid' }), list, preview + current);
});

test('non-listing actions and malformed listings cancel preview while preserving direct checks', async () => {
  let reads = 0;
  for (const action of [null, ['search', undefined, message('No matches.')],
    read.with(1, 'src/other.js'), list.with(2, message('other.js')), list.with(2, message(listing + '\n' + target)),
    list.with(2, { ...message(listing), partial: true }), list.with(2, { ...message(listing), isError: true })]) {
    const host = turn({ read: () => { reads++; return source; } });
    if (action) await expect(host, action);
    else host.skip();
    await expect(host, list);
    await expect(host, read, current + note);
    await expect(host, read);
  }
  const host = turn({ read: () => { reads++; return source; } });
  await expect(host, read, current + note);
  await expect(host, list);
  assert.equal(reads, 0);
});

test('manual checks and earlier saves suppress both preview and initial check', async () => {
  for (const prior of ['tested', 'check', 'save']) {
    let checks = 0;
    const host = turn({ check: () => { checks++; return run(0); } });
    if (prior === 'tested') host.tested();
    else if (prior === 'check') await expect(host, ['check', undefined, message('OK')]);
    else await expect(host, save, saved);
    await expect(host, list);
    await expect(host, read);
    await expect(host, save, prior === 'save' ? undefined : saved);
    assert.equal(checks, 1);
  }
});

test('bad source or failed checks keep the original listing and hide partial disclosures', async t => {
  const getter = t.mock.fn(() => { throw Error('must not run'); });
  for (const bad of [() => 'é'.repeat(513), () => 'bad\0source', () => Object.defineProperty({}, 'then', { get: getter }),
    async () => { throw Error('private'); }, () => { throw Error('private'); }]) {
    let checks = 0;
    const host = turn({ read: bad, check: () => { checks++; return run(); } });
    await expect(host, list);
    assert.equal(checks, 0);
    await expect(host, read, current + note);
  }
  assert.equal(getter.mock.callCount(), 0);
  for (const check of [() => ({}), async () => { throw Error('private'); }, () => { throw Error('private'); }]) {
    const host = turn({ check });
    await expect(host, list);
    await expect(host, save);
  }
});

test('abort, close and concurrent actions revoke both stages of an in-flight preview', async () => {
  for (const stage of ['read', 'check']) {
    for (const end of ['abort', 'close', 'tested', 'skip', 'save']) {
      const pending = Promise.withResolvers(), started = Promise.withResolvers();
      const control = new AbortController();
      let checks = 0;
      const host = turn({ signal: control.signal, check: () => { checks++; return run(); },
        [stage]: () => { started.resolve(); return pending.promise; } });
      const action = expect(host, list);
      await started.promise;
      if (end === 'abort') control.abort();
      else if (end === 'save') await expect(host, save);
      else host[end]();
      pending.resolve(stage === 'read' ? source : run());
      await action;
      await expect(host, read);
      await expect(host, save);
      assert.equal(checks, 0);
      assert.equal(getEventListeners(control.signal, 'abort').length, 0);
    }
  }
});
