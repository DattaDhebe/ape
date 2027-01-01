import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { readText } from '../../run.mjs';
import * as dispatch from '../dispatch-fields/run.mjs';
import * as parcel from '../parcel-fields/run.mjs';

const output = new URL('../../../docs/row-hook/screens.mjs', import.meta.url);

async function checkPanel(panel, digest) {
  const study = await panel.protocol();
  assert.equal(study.planHash, digest);
  assert.equal(study.controls.length, 48);
  assert.equal(study.earlier.length, 72);
  assert.equal(study.tasks.filter(t => t.workload !== 'extraction').length, 9);
  // Each frozen screen owns its candidate and its historical comparators.
  const result = panel.screen(study);
  const eligible = panel.guard(result);
  assert.equal(eligible, false);
  return { result, eligible };
}

function counts({ selected, wrong, controls }) {
  assert.deepEqual(wrong, []);
  assert.deepEqual(controls, []);
  assert.equal(new Set(selected).size, selected.length);
  for (const id of selected) assert.match(id, /^(en|es|fr)-[1-4]$/);
  return ['en', 'es', 'fr'].map(lang => selected.filter(id => id.startsWith(lang + '-')).length);
}

export async function report() {
  const a = await checkPanel(dispatch, 'ded4ba20d580e6eaae8d8015efb5cf737145238330308c25fb3a21d8f59aa0f5');
  const b = await checkPanel(parcel, 'f5b6dc6c603f0a00fc6cb790999a86b9dc6cf2aac524050c92e3d47c32d833b5');
  const screens = {
    dispatch: { original: counts(a.result.earlier), dispatch: counts(a.result) },
    parcel: { original: counts(b.result.earlier), dispatch: counts(b.result.rejected), parcel: counts(b.result) },
  };
  return { screens, eligible: { dispatch: a.eligible, parcel: b.eligible } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2] ?? '--check';
  assert.ok(['--write', '--check'].includes(mode), 'Use --write or --check.');
  const { screens } = await report();
  const content = 'export const screens = ' + JSON.stringify(screens) + ';\n';
  if (mode === '--write') await writeFile(output, content);
  else assert.equal(await readText(output), content, 'Stale field selection counts.');
  console.log(mode === '--write' ? 'Wrote' : 'Verified', 'selection counts for two rejected panels.');
}
