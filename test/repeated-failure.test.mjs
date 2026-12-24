import assert from 'node:assert/strict';
import test from 'node:test';
import { advice, repeatedFailure } from '../profiles/repeated-failure.mjs';
import { exercise } from '../examples/retry-host.mjs';

const first = { turn: 1, revision: 0, command: 'node --unknown', message: 'node: bad option: --unknown',
  exit: 9, verified: true };
function session(options = { approved: true }) {
  const monitor = repeatedFailure(options);
  let seq = 0;
  return { ...monitor, add: props => monitor.observe({ ...first, sequence: ++seq, ...props }) };
}

test('the host must explicitly opt in and attest to each complete event', () => {
  for (const approved of [false, null, 'yes', 1, undefined]) {
    const m = session({ approved });
    for (let i = 0; i < 8; i++) assert.equal(m.add(), null);
  }
  for (const gap of [{ exit: null }, { exit: 0 }, { exit: 130 }, { verified: false }, { verified: 1 },
    { sequence: 2 }, { sequence: 7 }, { sequence: null }, { turn: -1 }, { turn: 2 }, { revision: 1 },
    { command: 'node --other' }, { exit: 1 }, { message: first.message + '.' }, { revision: NaN },
    { command: 'a'.repeat(4100) }, { message: first.message + 'x'.repeat(16400) },
    { command: 'node\n--unknown' }, { message: 'node: bad option: --unknown\u200b' }]) {
    const m = session();
    for (const event of [{}, {}, gap, {}, {}]) assert.equal(m.add(event), null);
  }
});

test('a repeated deterministic failure or a recurring sequence can advise once in a request', () => {
  for (const period of [1, 2, 3, 4]) {
    const m = session();
    const trigger = period === 1 ? 3 : 2 * period;
    for (let i = 1; i <= 2 * trigger; i++) {
      const result = m.add({ command: 'node --flag-' + i % period });
      assert.deepEqual(result, i === trigger ? { period, text: advice } : null);
    }
    m.reset();
    for (let i = 0; i < 4; i++) assert.equal(m.add(), null);
    for (let i = 1; i <= 3; i++) {
      const result = m.add({ turn: 2, message: 'python: No module named private_example' });
      assert.deepEqual(result, i === 3 ? { period: 1, text: advice } : null);
    }
    m.close();
    for (let i = 0; i < 6; i++) assert.equal(m.add({ turn: 3 }), null);
  }
});

test('a transient hint anywhere in a diagnostic or a progress signal clears the streak', () => {
  for (const detail of ['network disconnected', 'retry later', 'ECONNREFUSED', 'timeout', 'permission denied',
    'interrupted', 'out of memory', 'service unavailable', 'lock held', 'busy', 'resource limit']) {
    const m = session();
    for (let i = 0; i < 6; i++) assert.equal(m.add({ message: first.message + '\n' + detail }), null);
  }
  const m = session();
  m.add();
  m.add();
  m.reset();
  assert.equal(m.add(), null);
  assert.equal(m.add(), null);
  assert.deepEqual(m.add(), { text: advice, period: 1 });
});

test('the disposable practice tool reports a real diagnostic, preserves retries and only allows fixed options', () => {
  for (const enabled of [false, true]) {
    const host = exercise(enabled);
    const run = option => host.call('check_option', { option });
    for (let i = 1; i <= 4; i++) {
      const result = run('old');
      assert.equal(result.isError, true);
      assert.equal(result.content[0].text, 'node: bad option: --ape-obsolete' +
        (i === 3 && enabled ? '\n' + advice : ''));
    }
    assert.deepEqual(run('version'), { content: [{ type: 'text', text: process.version }], isError: false });
    for (const event of [run('version --invalid'), run('old; check'), run({}), run(null),
      host.call('other', { option: 'old' }), host.call('check_option', { option: 'old', more: true })]) {
      assert.equal(event.isError, true);
      assert.equal(event.content[0].text, 'The option check was unavailable.');
    }
    host.close();
  }
});
