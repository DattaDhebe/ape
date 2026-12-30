import assert from 'node:assert/strict';
import test from 'node:test';
import { trackedAsk } from '../ask.mjs';
import { codeBlockReminder, sourceLines } from '../profiles/markdown-notice.mjs';

const fun = 'function privateName(rows) { return rows; }';
const request = 'Corrige la función privateName(rows).\n\n' + fun;
const block = (...lines) => ['\x60\x60\x60js', ...lines, '\x60\x60\x60'].join('\n');

test('locate only the source lines inside one Markdown block, with original line numbering', () => {
  const body = 'function privateName(rows) {\n  return rows[0];\n}';
  for (const newline of ['\n', '\r\n']) {
    for (const tag of ['js', 'JavaScript', '']) {
      const reply = ('  \n\n' + block(body).replace('js', tag) + '\n  ').replaceAll('\n', newline);
      const span = sourceLines(request, reply);
      assert.deepEqual(span, { first: 4, last: 6 });
      assert.equal(reply.split(newline).slice(span.first - 1, span.last).join('\n'), body);
    }
  }
  const nested = 'function privateName(rows) { if (rows.length) { return "}"; } return rows.length / 2; }';
  assert.deepEqual(sourceLines(request, block(nested)), { first: 2, last: 2 });
  assert.deepEqual(sourceLines('関数を修正 ' + fun, block(fun)), { first: 2, last: 2 });
});

test('no line advice for another name, multiple blocks, instructions, hidden text or uncertain boundaries', () => {
  for (const reply of [
    null, undefined, {}, [], 1, '', fun, block(fun).replace('js', 'ts'), 'Details\n' + block(fun),
    block(fun) + '\nNotes', block(fun) + '\n' + block(fun), block(fun).slice(0, -1),
    block(fun + '\nfunction extra() { return 0; }'), block(fun + '\nif (true) {}'),
    block('function privateName(rows) { return "{"; } if (true) {}'),
    block('function privateName(rows) { return /a{2}/.test(rows); }'),
    block(fun + '\n{}'), block(fun + '\nextra();\n{}'),
    block('function other(rows) { return rows; }'), block('const fn = 42;'), block(fun + '\r// untrusted'),
    block(fun.replace('rows;', '\x1b[2Jrows;')), block(fun.replace('return', '\u2028return')),
    block(fun.replace('return', '\u200breturn')), ' '.repeat(65536) + block(fun),
  ]) assert.equal(sourceLines(request, reply), null);
  for (const text of [null, {}, '', 'Show a Markdown example.', request + '\n' + fun,
    'function privateName(x)', 'x'.repeat(65537)]) assert.equal(sourceLines(text, block(fun)), null);
});

test('one neutral reminder per tracked session keeps the reply, usage and number of calls', async () => {
  const status = 'Recorded usage.';
  const answer = block('function privateName(rows) {', '  return rows[0];', '}');
  const response = Object.freeze({ status, text: answer, result: Object.freeze({ input: 30, output: 8 }) });
  for (const agent of ['codex', 'claude']) {
    let calls = 0;
    const handle = async () => { calls++; return response; };
    const ask = trackedAsk(handle);
    const turn = { request, agent };
    const first = await ask(turn);
    assert.equal(first.text, answer);
    assert.equal(first.result, response.result);
    assert.match(first.status, /Code block · .*lines 2–4/);
    assert.doesNotMatch(first.status, /privateName|rows|saved|verified|correct|passed/);
    assert.equal((await ask(turn)).status.includes('Code block'), false);
    assert.equal((await trackedAsk(handle, true)(turn)).status.includes('Code block'), false);
    assert.equal(calls, 3);
  }
  const reminder = codeBlockReminder();
  assert.equal(reminder(request, fun), '');
  assert.match(reminder(request, block(fun)), /copy line 2 of this reply/);
  assert.equal(reminder(request, block(fun)), '');
});
