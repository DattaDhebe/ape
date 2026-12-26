import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { decisionSession } from '../../../profiles/verdict.mjs';
import { withProject } from '../../../scripts/check-setup.mjs';
import { decideLabel, parseDecision } from '../../../docs/fields/decision.mjs';
import { readText } from '../../run.mjs';

export const source = file => readText(new URL(file, import.meta.url));
async function route(files, requests) {
  const selected = Object.keys(files).filter(name => name.endsWith('.json'));
  if (!selected.length) return requests.map(() => null);
  let decisions;
  await withProject(async ({ cwd }) => {
    for (const name of selected) {
      assert.match(name, /^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.json$/);
      const file = join(cwd, name);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, files[name], { flag: 'wx' });
    }
    const session = await decisionSession(cwd, selected);
    decisions = [];
    for (const request of requests) decisions.push(session ? await session(request) : null);
  });
  return decisions;
}

export const decide = async ({ files, request }) => (await route(files, [request]))[0];


const build = '{"errors":1,"state":"ready","published":true,"owner":"Mila","jobs":[1,2,3]}';

export async function screen() {
  const tasks = JSON.parse(await source('decisions.json'));
  const decline = JSON.parse(await source('decline.json'));
  assert.equal(tasks.length, 12);
  assert.equal(decline.length, 80);
  assert.ok(decline.every(s => typeof s === 'string' && !!s.trim()));
  assert.equal(new Set([...decline, ...tasks.map(t => t.request)]).size, 92);
  const checks = await route({ 'build.json': build }, decline);
  const unwanted = checks.flatMap((r, i) => r === null ? [] : [i + 1]);
  const routed = new Map(), errors = [];
  for (const [index, item] of tasks.entries()) {
    assert.equal(item.id, 'verdict-classification-' + String(index + 1).padStart(2, '0'));
    assert.equal(item.workload, 'classification');
    assert.equal(item.inline, false);
    assert.equal(Object.keys(item.files).length, 4);
    assert.ok(Object.hasOwn(item.files, item.source));
    assert.match(item.expected, /^[A-Z][A-Z0-9_-]{1,23}$/);
    const result = await decide(item);
    if (!result) continue;
    const query = parseDecision(item.request);
    assert.equal(decideLabel(item.request, item.files[item.source]), result.text);
    if (item.source !== result.path || item.expected !== result.text) errors.push(index + 1);
    else routed.set(item.id, { ...result, type: typeof query.value });
  }
  return { tasks, decline, unwanted, routed, errors,
    ready: !unwanted.length && !errors.length && routed.size >= 4 };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { unwanted, errors, routed, ready } = await screen();
  const types = [...routed.values()].map(r => r.type);
  console.log('Local correct', routed.size, 'of 12', ...types);
  console.log('Wrong answers', errors, 'unwanted local answers', unwanted, 'of 80 negative controls.');
  console.log(ready ? 'Eligible for the native comparison.' : 'Do not enable. No inference on this panel.');
}
