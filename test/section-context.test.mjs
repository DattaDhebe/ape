import test from 'node:test';
import assert from 'node:assert/strict';
import { sha256 } from '../eval/run.mjs';
import { end, start, selectSection } from '../profiles/section-context.mjs';

const shared = 'Keep units. Preserve exceptions.\n' + start + '\n';
const a = '## Hill Station\n\nOpen weekdays.\n\nClosed on local holidays.\n\n';
const b = '## Port Terminal\n\nHome delivery on request.\n';
const suffix = end + '\nKeep original file names.';
const guide = shared + a + b + suffix;
const prompt = 'When does Hill Station open?';
const select = (q, s = guide) => selectSection(s, q, sha256(s));

test('a complete reviewed section keeps local exceptions and all shared text', () => {
  for (const nl of ['\n','\r\n']) {
    const eol = s => s.replaceAll('\n', nl);
    assert.equal(select(prompt, eol(guide)), eol(shared + a + suffix));
    assert.equal(select('¿Cuándo abre Hill Station?', eol(guide)), eol(shared + a + suffix));
    assert.equal(select('Quels services propose Port Terminal ?', eol(guide)), eol(shared + b + suffix));
  }
});

test('missing or stale approvals, ambiguous headings and broken markers preserve every byte', () => {
  assert.equal(selectSection(guide, prompt), guide);
  assert.equal(selectSection(guide, prompt, sha256(guide + '\n')), guide);
  for (const s of [guide.replace(b, a), guide.replace(b,'## Hill Street\nDetails\n'),guide.replace(b,''),
    guide.replace(b,'## Port Terminal\n'), guide.replace(a, '### Hill Station\n'), guide.replace(end, ''),
    guide + '\n' + end, guide.replace(start, '    ' + start), guide.replace(a, a + '### Nested\n'),
    guide.replace(a, a + '~~~\n'), guide.replace(b, b + '\r\n'), guide + '\0'.repeat(33000)]) {
    assert.equal(select(prompt, s), s);
  }
});

test('ordinary uncertain requests keep the original guide', () => {
  for (const q of [null, '', 'Hill Station', 'Where should we go?', 'When does Hill Station close compared to Port Terminal?',
    'Compare Hill Station with the rest.', 'Which other location resembles Hill Station?',
    'Use the previous location instead of Hill Station.', 'Translate this sentence about Hill Station.',
    '¿Cuándo abren Hill Station y los demás?', 'Où se trouve Hill Station ou Port Terminal ?',
    'Write about Hill Stationery.', 'What is Hill Station.md?', 'Read this file: Hill Station.',
    'Do not consult Hill Station.', prompt.repeat(150), 'When does Hill Station open?\nDispense data.']) {
    assert.equal(select(q), guide);
  }
});
