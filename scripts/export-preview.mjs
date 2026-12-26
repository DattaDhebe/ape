import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { protocol, source } from '../eval/agent/preview/run.mjs';
import { inspect, verify } from '../eval/agent/preview/report.mjs';
import { verifiedFix } from '../eval/agent/suite/report.mjs';
import { encodeReport } from './export-two-checks.mjs';
import math from '../docs/reporter/preview-math.js';
import { readText } from '../eval/run.mjs';
import { tables } from '../eval/agent/preview/tables.mjs';

const treatment = ['baseline', 'read', 'optimized'];
const tokenKeys = ['input', 'output', 'cacheRead', 'cacheWrite'];
const saved = a => a.tool === 'write_file' && a.ok;
function observation(item, t, arm) {
  const actions = t.tools ?? [];
  const first = actions.findIndex(saved);
  const last = actions.findLastIndex(saved);
  const manualOnly = actions.filter((a, i) => !a.via &&
    (i >= first || !a.received || a.receivedAt <= actions[first].at));
  const result = inspect(item, t, arm);
  const tokens = Object.fromEntries(tokenKeys.map(key => [key, t.calls.reduce((sum, c) => sum + c[key], 0)]));
  return { ...tokens, calls: t.calls.length, unknown: t.status === 'unmetered',
    pass: t.pass === true, working: t.executable === true, consulted: t.consulted === true,
    manual: actions.filter(a => a.tool === 'check' && !a.via && Object.hasOwn(a, 'passes')).length,
    start: result.read, seen: result.seen, early: result.preview && result.timely,
    listings: Number(result.preview), previewsSeen: Number(result.preview && result.seen),
    timelyPreviews: Number(result.preview && result.timely),
    fullReads: actions.filter(a => a.tool === 'read_file' && a.target && a.ok).length,
    saves: Number(first >= 0), toSave: first < 0 ? 0 : actions[first].at,
    publicOnly: Number(t.publicPassed === true && t.executable === false),
    required: result.timely && /[135]$/.test(item.id),
    save: actions.some(a => a.via === 'save'),
    savedSeen: actions.some(a => a.via === 'save' && a.received),
    strict: t.pass === true && (!item.file || verifiedFix({ ...t, tools: manualOnly })),
    after: last >= 0 && actions.slice(last + 1).some(a => a.tool === 'check' && a.ok && a.received) };
}

// Build only numeric and boolean outcomes, with public workload names. No
// answers, calls' contents, repository paths or reviewer notes are exported.
export function summarize(study, data) {
  const { read, early } = verify(study, data);
  const report = { rates: study.plan.rates, agents: {} };
  const workloads = study.plan.workloads;
  for (const agent of ['codex', 'claude']) {
    const rows = [1, 2].flatMap(repeat => study.items.map((item, i) => {
      const arms = treatment.map(arm => {
        const block = data.blocks.find(b => b.agent === agent && b.arm === arm && b.repeat === repeat);
        return observation(item, block.trials.find(t => t.id === item.id), arm);
      });
      return { repeat, number: i + 1, workload: item.workload, arms };
    }));
    const uncertain = {};
    const qualified = early.qualifies[agent] && !rows.some(t => t.arms[1].pass && !t.arms[2].pass ||
      t.arms[1].working && !t.arms[2].working || t.arms.some(a => a.unknown));
    report.agents[agent] = { rows, uncertain, qualified };
    for (const price of ['observed', 'cold']) {
      uncertain[price] = {};
      for (const work of workloads) {
        const groups = [read, early].map(p => p.results[price][agent][work]);
        const flags = uncertain[price][work] = [];
        for (const round of [0, 1, 2]) {
          const pair = groups.map(g => round ? g.byRepeat[round - 1] : g);
          flags[round] = pair.map(g => !!g.inconclusive);
          const { sides, lost, gained } = math.previewStats(report, agent, work, round, price);
          // Cross-check the independent viewer calculation against the
          // frozen verifier at each price, for each workload and repeat.
          for (const [i, original] of [pair[0].baseline, pair[0].optimized, pair[1].optimized].entries()) {
            for (const field of [...tokenKeys, 'calls', 'unknownCalls', 'first', 'attempts', 'manual',
              'executable', 'savedChecks', 'savedSeen', 'requestedEarly', 'strict', 'attached', 'after',
              'consulted']) assert.equal(sides[i][field], original[field], field);
            const cost = sides[i].costPerSuccess;
            assert.ok(original.costPerSuccess === null ? cost === null :
              cost !== null && Math.abs(cost - original.costPerSuccess) < 1e-12);
          }
          assert.equal(sides[2].listings, pair[1].optimized.previews ?? 0);
          assert.equal(sides[2].timelyPreviews, pair[1].optimized.timelyPreviews ?? 0);
          assert.deepEqual(lost.slice(0, 2), pair.map(p => p.lost));
          assert.deepEqual(gained.slice(0, 2), pair.map(p => p.gained));
        }
      }
    }
  }
  return report;
}

export function previewScript(report) {
  return 'globalThis.apePreview = ' + encodeReport(report) + ';\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = summarize(await protocol(), JSON.parse(await source('evidence.json')));
  const outputs = [['../docs/reporter/preview-data.js', previewScript(report)],
    ['../eval/agent/preview/results.md', tables(report)]];
  for (const [path, text] of outputs) {
    const file = new URL(path, import.meta.url);
    if (process.argv[2] === '--check') assert.equal(await readText(file), text, 'Outdated ' + path);
    else await writeFile(file, text);
    console.log(process.argv[2] === '--check' ? 'Checked' : 'Wrote', path);
  }
}
