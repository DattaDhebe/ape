// Installation smoke tests only. No benchmark cases, replies or inference.
// Use the public practice table inline and refuse every opening at the bridge.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readText } from '../../run.mjs';
import { executable } from '../runtime.mjs';
import * as dispatch from '../dispatch-fields/client.mjs';
import * as parcel from '../parcel-fields/client.mjs';
import { execute as checkDispatch } from '../dispatch-fields/transport.mjs';
import { execute as checkParcel } from '../parcel-fields/transport.mjs';

const plan = JSON.parse(await readText(new URL('../row-hook/plan.json', import.meta.url)));
assert.equal(process.version, plan.node);
const clients = ['codex', 'claude'];
for (const agent of clients) {
  const version = execFileSync(executable(agent), ['--version'],
    { windowsHide: true, stdio: 'pipe', encoding: 'utf8' }).trim();
  assert.equal(version, plan.agents[agent]);
}

for (const [name, client, execute] of [['dispatch', dispatch, checkDispatch], ['parcel', parcel, checkParcel]]) {
  const { file, key, fields: [a, b, c] } = client.schema;
  const files = { [file]: JSON.stringify([{ [key]: 'AA-5709', [a]: 'M-73', [b]: 0, [c]: 'S-18' }]) + '\n' };
  const checks = [
    ['en', 'What is the ' + a + ' for AA-5709 in ' + file + '? Return only the code.', 'Do not open the file. '],
    ['es', 'Dime el valor de ' + b + ' para AA-5709 en ' + file + '. Solo el número.', 'No leas el archivo. '],
    ['fr', 'Dans ' + file + ', quelle est la valeur de ' + c + ' pour AA-5709 ?', 'Ne lis pas le fichier. '],
  ];
  await client.withProjects(async open => {
    for (const agent of clients) {
      for (const [language, prompt, negative] of checks) {
        for (const eligible of [true, false]) {
          const item = { request: (eligible ? '' : negative) + prompt, files };
          assert.equal(!!client.fact(item), eligible);
          let first;
          for (const arm of ['baseline', 'optimized']) {
            const row = await execute({ open, plan, item, agent, arm, probe: true });
            assert.equal(row.active, arm === 'optimized' && eligible);
            first ??= row.opening;
            assert.equal(row.opening, first, 'Unexpected opening difference.');
          }
        }
        console.log(name, agent, language, '4 fresh openings matched. One approved field. Silent on refusal.');
      }
    }
  });
}
console.log('48 practice sessions checked. Inference blocked.');
