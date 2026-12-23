import { readText } from '../../run.mjs';
import { referencePrompt } from '../../../profiles/reference.mjs';
import { pathToFileURL } from 'node:url';

const read = async name => JSON.parse(await readText(new URL(name + '.json', import.meta.url)));

// Synthetic data only. All public snapshots in each project have explicit
// host approval, including the distractors and the controls. The selector
// receives neither the expected path nor the workload or test assertions.
export function compose({ request, files }) {
  const entries = Object.entries(files).filter(([path]) => /^public\/[a-z0-9-]+\.txt$/.test(path));
  return referencePrompt(request, Object.fromEntries(entries));
}

function count(rows) {
  const totals = { expected: 0, matched: 0, missed: 0, wrong: 0, controls: 0, unwanted: 0 };
  for (const { request, files, source } of rows) {
    const res = compose({ request, files });
    if (source) {
      totals.expected++;
      if (!files[source]) throw new Error('Missing authorized source.');
      if (!res.source) totals.missed++;
      else if (res.source === source) totals.matched++;
      else totals.wrong++;
    } else {
      totals.controls++;
      if (res.source) totals.unwanted++;
    }
    if (!res.source ? res.request !== request :
      !res.request.endsWith('\n\n' + request) || res.added !== Buffer.byteLength(res.request) - Buffer.byteLength(request)) {
      throw new Error('Unexpected rewrite.');
    }
  }
  return totals;
}

export async function audit() {
  const { files, cases } = await read('controls');
  const projects = [...await read('repairs'), ...await read('tasks')];
  if (Object.keys(files).length !== 3 || projects.length !== 18 || cases.length !== 48 ||
      new Set([...cases, ...projects].map(t => t.request)).size !== 66 ||
      cases.filter(c => c.source === null).length !== 32 ||
      cases.filter(c => c.source && c.request.includes(c.source)).length !== 8) {
    throw new Error('Unexpected selection inventory.');
  }
  const controls = count(cases.map(t => ({ ...t, files })));
  const main = count(projects);
  const byWorkload = Object.fromEntries(['code', 'extraction', 'classification', 'writing'].map(k =>
    [k, count(projects.filter(t => t.workload === k))]));
  const byForm = Object.fromEntries(['path', 'title'].map(k =>
    [k, count(cases.filter(t => t.source && t.request.includes(t.source) === (k === 'path'))
      .map(t => ({ ...t, files })))]));
  const eligible = main.expected === 9 && main.controls === 9 && !main.wrong && !main.unwanted &&
    main.matched >= 5 && ['extraction', 'classification', 'writing'].every(k => byWorkload[k].matched > 0);
  return { controls, byForm, main, byWorkload, eligible,
    safeForComparison: eligible && !controls.unwanted && !controls.wrong };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(await audit());
