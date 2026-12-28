import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { compare, encoding, modes, summary } from './measure.mjs';

const read = filename => readFileSync(new URL('../../../docs/reporter/' + filename, import.meta.url), 'utf8');
const source = read('regression-data.js');
export const recorded = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

export function csv(rows) {
  const flags = ['independent', ...modes, 'ranExtra'];
  const sizes = ['bytes', 'tokens'];
  return [['language', 'revision', ...flags, ...sizes.flatMap(unit => modes.map(k => k + '_' + unit))],
    ...rows.map(r => [r.language, r.revision, ...flags.map(k => Number(r[k])),
      ...sizes.flatMap(unit => modes.map(k => r[unit][k]))])].map(r => r.join(',')).join('\n') + '\n';
}

export function check(rows, exact) {
  // Other Node versions and platforms can render different filenames,
  // symbols and stack frames. Require identical outcomes everywhere.
  const flags = ({ bytes, tokens, ...outcome }) => outcome;
  assert.deepEqual(rows.map(flags), recorded.map(flags));
  if (exact) assert.deepEqual(rows, recorded);
  assert.equal(csv(recorded), read('regression.csv').replaceAll('\r\n', '\n'));
  const stats = summary(rows);
  return { stats, eligible: rows.every(r => r.installed === r.both && r.ranExtra === r.focused &&
    !(r.independent && r.focused && !r.installed)) && stats.installed.falsePass < stats.focused.falsePass };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const folder = process.argv[2];
  const exact = folder && process.version === 'v24.22.3' && process.platform === 'win32';
  const rows = await compare(folder ? encoding(folder) : undefined);
  const { stats, eligible } = check(rows, exact);
  for (const project of ['en', 'es', 'fr']) {
    console.log(project, summary(rows.filter(r => r.language === project)));
  }
  console.log('All 18 revisions', stats);
  console.log('Outcomes reproduced twice.' + (exact ? ' Published token and byte counts reproduced.' :
    ' Use Windows, Node 24.22.3 and the optional tokenizer to verify published sizes.'));
  console.log('Eligible for explicit opt-in only:', eligible);
}
