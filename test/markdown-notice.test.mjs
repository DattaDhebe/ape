import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { trackedAsk } from '../ask.mjs';
import { markdownReminder, wrappedValue } from '../profiles/markdown-notice.mjs';

const request = 'Select Balance, Actif or Terminé.';
const ticks = String.fromCharCode(96);
const fence = ticks.repeat(3);

test('notice requires exactly one wrapped, case-sensitive word present in the request', () => {
  for (const token of ['Café', 'تم', '合格', 'elevado_02', 'हाँ', 'A-4']) {
    for (const reply of [ticks + token + ticks, '**' + token + '**', fence + 'text\r\n' + token + '\r\n' + fence]) {
      assert.equal(wrappedValue('Pick ' + token + ' or Z.', ' \n' + reply + '\t'), true);
      for (const suffix of ['D', '_log', '2', '-beta', '\u200b', '\u0300']) {
        assert.equal(wrappedValue('Pick ' + token + suffix, reply), false);
        assert.equal(wrappedValue('Pick ' + suffix + token, reply), false);
      }
    }
  }
  for (const value of [null, 5, {}, '', 'Actif', '**Actif**.', '**actif**', '**Absent**', '**Actif** is right',
    '**Actif Terminé**', '**Actif** **Actif**', '** Actif **', '**Actif**\u200d', '**Actif**\u00a0',
    fence + 'js\nActif\n' + fence, ' '.repeat(65537) + '**Actif**']) {
    assert.equal(wrappedValue(request, value), false);
  }
  assert.equal(wrappedValue(null, '**Actif**'), false);
  assert.equal(wrappedValue('Actif'.repeat(20000), '**Actif**'), false);
});

test('tracking keeps one call, exact output and usage and offers advice once per session', async () => {
  const usage = Object.freeze({ input: 123, cacheRead: 456, output: 45 });
  const response = Object.freeze({ status: 'Measured.', result: usage, text: '**Actif**' });
  let calls = 0;
  const handle = async () => { calls++; return response; };
  for (const agent of ['codex', 'claude']) {
    const ask = trackedAsk(handle);
    const turn = { agent, request };
    assert.equal(await ask({ agent, request: 'Nothing listed.' }), response);
    const first = await ask(turn);
    assert.equal(first.result, usage);
    assert.equal(first.text, response.text);
    assert.match(first.status, /Measured\.\nMarkdown · .*verify the value/);
    assert.doesNotMatch(first.status, /Actif|Balance|Terminé|saved|correct/);
    assert.equal(await ask(turn), response);
    assert.equal(await trackedAsk(handle, true)(turn), response);
    await assert.rejects(trackedAsk(async () => { throw Error('stopped'); })(turn), /stopped/);
  }
  assert.equal(calls, 8);
  const advise = markdownReminder();
  assert.ok(advise(request, response.text));
  assert.equal(advise(request, '**Balance**'), '');
});

test('the packaged tracker includes the notice and leaves experimental selectors out', async () => {
  const { files } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.ok(files.includes('profiles/markdown-notice.mjs'));
  assert.ok(!files.some(p => /label-hook|choice-request|choice-screen/.test(p)));
});
