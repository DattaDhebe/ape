// Optional post-trial analysis. Test just one outer fence on complete
// failed deliveries. Never alter a score, expose a reply, or run prose.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { protocol, readBlock, arms } from './run.mjs';
import { published } from './report.mjs';
import { exact } from './grade.mjs';

const wrappers = {
  code: /^\x60{3}(?:js|javascript)?[ \t]*\r?\n([\s\S]+?)\r?\n\x60{3}$/i,
  extraction: /^\x60{3}(?:json)?[ \t]*\r?\n([\s\S]+?)\r?\n\x60{3}$/i,
  classification: /^\x60{3}(?:text)?[ \t]*\r?\n([^\r\n]+)\r?\n\x60{3}$/i,
};

export function inside(workload, text) {
  if (!Object.hasOwn(wrappers, workload) || typeof text !== 'string' || text.length > 65536) return null;
  const clean = text.trim();
  const match = wrappers[workload].exec(clean);
  if (match && !match[1].includes('\x60\x60\x60')) return match[1];
  if (workload === 'classification') {
    return /^(?:\x60([^\x60\r\n]+)\x60|\*\*([^*\r\n]+)\*\*)$/.exec(clean)?.slice(1).find(Boolean) ?? null;
  }
  return null;
}

async function diagnose() {
  const study = await protocol();
  const { trials } = await published();
  const stats = [];
  for (const agent of Object.keys(study.plan.agents)) for (const arm of arms) {
    for (const workload of Object.keys(wrappers)) {
      stats.push({ agent, arm, workload, misses: 0, wrapped: 0, correctInside: 0 });
    }
  }
  let i = 0;
  for (const b of study.blocks) for (const entry of await readBlock(study, b)) {
    const { id, agent, arm, first, status, workload, call } = trials[i++];
    assert.deepEqual([entry.id, b.agent, b.arm, entry.status, entry.usage], [id, agent, arm, status, call]);
    if (first || workload === 'writing') continue;
    const row = stats.find(s => s.agent === agent && s.arm === arm && s.workload === workload);
    row.misses++;
    if (status !== 'complete') continue;
    const body = inside(workload, entry.answer);
    if (!body) continue;
    row.wrapped++;
    if (await exact(study.items.find(t => t.id === id), body)) row.correctInside++;
  }
  for (const row of stats) console.log(row.agent, row.arm, row.workload, row.misses, row.wrapped, row.correctInside);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  diagnose().catch(() => { console.error('Check the private trial and public grades.'); process.exitCode = 1; });
}
