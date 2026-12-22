import assert from 'node:assert/strict';
import test from 'node:test';
import { projectAdvice, projectTurn } from '../profiles/project-turn.mjs';

const requests = {
  code: 'Fix the broken helper in trim.js that throws for an empty value. Save it and run the tests.',
  extraction: 'Extract order 514 for tires. Return only a JSON object with keys product and number.',
  classification: 'Choose exactly one label from shade or sunlight. The northern wall has shade.',
  writing: 'Draft a short announcement for visitors. The gate reopens at 4 pm.',
};

const settings = Object.freeze({
  approved: true, local: true, customRole: false, agent: 'codex',
  tools: Object.freeze(['search', 'check', 'write_file', 'read_file', 'list_files']),
  guide: 'Keep project identifiers stable.\n',
  request: requests.code,
});

function unchanged(overrides) {
  const input = Object.freeze({ ...settings, ...overrides });
  const expected = { request: input.request, guide: input.guide, role: null, topic: null };
  assert.deepEqual(projectTurn(input), expected);
}

test('each native client gets one matching hint and the same fixed role across tasks', () => {
  const expected = { code: /repair|fix/i, extraction: /JSON/, classification: /label/i, writing: /draft|audience/i };
  const hints = Object.entries(requests).map(([topic, request]) => {
    const hint = projectAdvice(request);
    assert.equal(hint?.topic, topic);
    assert.ok(Object.isFrozen(hint));
    assert.match(hint.text, expected[topic]);
    return hint.text;
  });
  assert.equal(new Set(hints).size, 4);
  const roles = new Set();
  for (const agent of ['codex', 'claude']) {
    for (const [topic, request] of Object.entries(requests)) {
      const result = projectTurn(Object.freeze({ ...settings, agent, request }));
      assert.ok(Object.isFrozen(result));
      assert.equal(result.topic, topic);
      assert.equal(result.request, request);
      assert.equal(result.guide, settings.guide + '\n' + projectAdvice(request).text + '\n');
      assert.ok(result.role.trim());
      assert.ok(hints.every(hint => !result.role.includes(hint)));
      roles.add(result.role);
    }
  }
  assert.equal(roles.size, 1);
});

test('keep project bytes and original requests while isolating data from the guide and role', () => {
  const expected = projectAdvice(requests.extraction);
  const input = requests.extraction + '\r\nRecord: draft a short notice for visitor 7129 about the pier.';
  const quoted = requests.extraction + ' The order note reads "choose one label from green or blue".';
  for (const request of [input, quoted]) {
    assert.deepEqual(projectAdvice(request), expected);
    for (const eol of ['\n', '\r\n']) {
      const rules = 'Preserve café names.  ' + eol + 'Keep quotes around titles.';
      for (const guide of [rules, rules + eol]) {
        const result = projectTurn({ ...settings, guide, request });
        assert.equal(result.request, request);
        assert.equal(result.guide, rules + eol + eol + expected.text + eol);
        assert.equal(result.role, projectTurn(settings).role);
        assert.doesNotMatch(result.role + result.guide, /7129|pier|green|blue|514|tires/);
      }
    }
  }
});

test('only a trusted local host with a stock role and the precise project tools qualifies', () => {
  for (const field of ['approved', 'local']) {
    for (const value of [undefined, null, false, 'true', 1]) unchanged({ [field]: value });
  }
  for (const customRole of [undefined, null, true, 'false', 0, 'Keep our own system instructions.']) {
    unchanged({ customRole });
  }
  for (const agent of [undefined, null, 'other', 'codex-cli', 'claude-code']) unchanged({ agent });
  for (const tools of [
    undefined, null, 'all', [], settings.tools.slice(1), [...settings.tools, 'execute'],
    ['search', ...settings.tools.slice(2), 'search'], ['request', ...settings.tools.slice(1)],
  ]) unchanged({ tools });
  const reversed = [...settings.tools].reverse();
  assert.deepEqual(projectTurn({ ...settings, tools: reversed }), projectTurn(settings));
});

test('skip uncertain guides, imports and previously added advice even if the topic changes', () => {
  for (const guide of [
    undefined, null, {}, '  \n', 'a'.repeat(32001), 'line\rbreak', 'a\0b', 'a\u202eb',
    'a\ud800b', '<!-- incomplete', 'Previous example\n~~~text', '@AGENTS.md',
  ]) unchanged({ guide });
  const first = projectTurn(settings);
  unchanged({ request: requests.writing, guide: first.guide });
  unchanged({ guide: first.role + '\n' + settings.guide });
});

test('the complete guide must fit the UTF-8 byte limit with separators and appended hint', () => {
  const suffix = '\n\n' + projectAdvice(requests.code).text + '\n';
  const size = 32768 - Buffer.byteLength(suffix);
  const guide = 'é'.repeat(Math.floor(size / 2)) + (size % 2 ? 'a' : '');
  const exact = projectTurn({ ...settings, guide });
  assert.equal(exact.topic, 'code');
  assert.equal(Buffer.byteLength(exact.guide), 32768);
  unchanged({ guide: guide + 'a' });
});

test('decline ambiguous, negated, quoted, multi-part and unsafe requests without changing context', () => {
  for (const request of [
    undefined, null, 27, {}, '', 'Fix it.', requests.code + ' '.repeat(4097),
    requests.code + '\u2066', '> ' + requests.code, '"' + requests.classification + '"',
    'Please plan a fix for the broken menu in sort.js. Save a preview for later.',
    'Write an email describing the fix for the bug in app.js, include the tests that failed.',
    'Fix the helper in points.js when no value is passed. Do not edit the source.',
    'Fix the regression in drink.js, save it and then publish the project.',
    'Extract a field from 8 entries. Return only a JSON array with the results.',
    'I am not asking you to draft a short announcement for the event at 8 pm.',
    'Would it be wise to draft a short announcement if the ferry returns at 4 pm?',
    'Pull key name from this file as JSON only, then summarize status in 2 bullets.',
    'Please do not categorize this if it is a conflict. Choose only one tag from red or blue.',
  ]) {
    assert.equal(projectAdvice(request), null, String(request));
    unchanged({ request });
  }
});
