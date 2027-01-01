import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { local } from '../collect.mjs';
import { blind } from '../catalog/review.mjs';
import { grade, verify } from '../library/review.mjs';
import { protocol, readTrials } from './run.mjs';

export { grade, verify };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2];
  if (!['--blind', '--grade'].includes(mode)) throw Error('Use --blind or --grade.');
  const study = await protocol();
  const trials = await readTrials(study);
  const file = name => join(local, 'transit-' + name + '.json');
  const save = (name, data) => writeFile(file(name), JSON.stringify(data, null, 2) + '\n',
    { mode: 0o600, flag: 'wx' });
  const { items } = blind(trials, study.tasks);
  if (mode === '--blind') {
    await save('review', { items });
    console.log(items.length, 'unique writing replies ready for private review.');
  } else {
    const read = async name => JSON.parse(await readFile(file(name), 'utf8'));
    assert.ok(isDeepStrictEqual(await read('review'), { items }), 'Private review packet changed.');
    const ballots = await Promise.all([1, 2, 3].map(n => read('votes-' + n)));
    const result = grade(study, trials, ballots);
    await save('evidence', result);
    console.log(result.rows.length, 'graded trials. No raw replies in the public format.');
  }
}
