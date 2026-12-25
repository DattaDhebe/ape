// The original workspace validator accepts any read as a lookup and
// disallows passing tests on read-only projects. This study instead requires
// a receipt for the specified source and offers tests on every project.
// Adapt only the grading copy. Keep the frozen protocol and all raw actions.
import { isDeepStrictEqual as same } from 'node:util';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { local } from '../collect.mjs';
import { readText } from '../../run.mjs';
import { blind } from '../report.mjs';
import { reviewPanel } from '../prefix/report.mjs';
import { protocol, readBlock, source } from './run.mjs';
import { trial, record as grade, verify as validate } from './report.mjs';

function project(study, blocks, scored) {
  const items = new Map(study.items.map(item => [item.id, item]));
  return blocks.map((b, i) => ({ ...b, trials: b.trials.map(t => {
    const item = items.get(t.id);
    if (!item || t.status === 'unmetered') return t;
    if (item.file) {
      if (scored) {
        const last = t.tools.findLastIndex(a => a.tool === 'write_file' && a.ok);
        if (last >= 0 && t.tools.slice(last + 1).some(a =>
          a.via === 'save' && a.ok !== t.publicPassed)) throw new Error('Contradictory last save check.');
      }
      return t;
    }
    // Validate the *original* control receipts before projecting them.
    trial(t, item, study.blocks[i].arm, scored);
    if (!Array.isArray(t.tools) || Array.isArray(t)) throw new Error('Invalid control.');
    const tools = t.tools.map(a => {
      if (a.tool === 'check' && a.ok) {
        // A valid check has no bearing on the requested document.
        const { tool, at, ok, bytes, passes, received, receivedAt } = a;
        if (!Number.isSafeInteger(bytes) || bytes <= 0 ||
            !same(a, { tool, at, ok, bytes, passes, received, receivedAt })) throw new Error('Invalid control check.');
        return { tool: 'check', at: a.at, ok: false, bytes: a.bytes };
      }
      if (item.source && !t.consulted && ['read_file', 'search'].includes(a.tool)) {
        if (!Number.isSafeInteger(a.bytes) || a.bytes < 0) throw new Error('Invalid control read.');
        return { ...a, bytes: 0 };
      }
      return a;
    });
    return { ...t, tools };
  }) }));
}

export function verify(study, data) {
  const blocks = project(study, data.blocks, true);
  const report = validate(study, { ...data, blocks });
  // The projection affects diagnostic counters only. Rebuild these from
  // actual tool histories. Prices always come from metered model calls.
  for (const band of Object.values(report.results)) {
    for (const [agent, groups] of Object.entries(band)) {
      for (const [workload, group] of Object.entries(groups)) {
        if (workload === 'code') continue;
        const items = study.items.filter(t => t.workload === workload);
        for (const row of [group, ...group.byRepeat]) {
          for (const arm of ['baseline', 'optimized']) {
            const trials = data.blocks.filter(b => b.agent === agent && b.arm === arm &&
              (row === group || b.repeat === row.repeat)).flatMap(b => b.trials)
              .filter(t => t.tools && items.some(item => item.id === t.id));
            const actions = trials.flatMap(t => t.tools);
            const read = t => t.tools.some(a => a.ok && a.bytes > 0 && ['read_file', 'search'].includes(a.tool));
            const bytes = actions.reduce((sum, a) => sum + a.bytes, 0);
            if (!Number.isSafeInteger(bytes)) throw new Error('Invalid tool sizes.');
            Object.assign(row[arm], {
              bytes, toolFailures: actions.filter(a => !a.ok).length,
              modelReads: trials.filter(read).length,
              noLookup: trials.filter(t => items.some(item => item.id === t.id && !item.inline) && !read(t)).length,
              manual: actions.filter(a => a.tool === 'check' && Object.hasOwn(a, 'passes')).length,
              delivered: actions.filter(a => a.received).length,
            });
          }
        }
      }
    }
  }
  return report;
}

export async function record(study, runs, panel) {
  const data = await grade(study, project(study, runs, false), panel);
  for (const [i, b] of data.blocks.entries()) {
    for (const [j, t] of b.trials.entries()) {
      if (t.status !== 'unmetered') t.tools = structuredClone(runs[i].trials[j].tools);
    }
  }
  verify(study, data);
  return data;
}

export async function published() {
  return verify(await protocol(), JSON.parse(await source('evidence.json')));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2];
  if (mode === 'verify') {
    const { results, qualifies } = await published();
    for (const [agent, groups] of Object.entries(results.observed)) {
      console.log(agent, 'all workloads qualified', qualifies[agent]);
      for (const [key, g] of Object.entries(groups)) {
        const { baseline: a, optimized: b } = g;
        const pct = n => n === null ? 'undefined' : (100 * n).toFixed(1) + '%';
        const full = results.cold[agent][key];
        console.log(key, 'passes', a.first, b.first, 'of', a.attempts, 'calls', a.calls, b.calls,
          'unknown', a.unknownCalls, b.unknownCalls, 'savings', pct(g.savings), 'full input', pct(full.savings),
          g.inconclusive || full.inconclusive ? 'inconclusive' :
            g.meetsTarget && full.meetsTarget ? 'meets local threshold' : 'target missed');
      }
    }
  } else {
    if (!['record', 'replicate', 'replay'].includes(mode)) throw new Error('Unknown analysis mode.');
    const study = await protocol();
    const runs = await Promise.all(study.blocks.map(b => readBlock(study, b)));
    const original = blind(study.items, runs.map(b => ({ trials: b.trials.filter(t => t.status !== 'unmetered') })));
    const forms = await Promise.all([1, 2, 3].map(async i =>
      JSON.parse(await readText(join(local, 'two-checks-review-' + i + '.local.json')))));
    const data = await record(study, runs, reviewPanel(original, forms));
    if (mode === 'replay') {
      if (!same(data, JSON.parse(await source('evidence.json')))) throw new Error('Replay mismatch.');
      console.log('Reproduced all anonymous observations.');
    } else {
      const file = mode === 'record' ? new URL('evidence.json', import.meta.url) :
        join(local, 'two-checks-replication.local.json');
      const blocks = data.blocks.map(({ trials, ...header }) => JSON.stringify(header).slice(0, -1) +
        ',"trials":[\n      ' + trials.map(t => JSON.stringify(t)).join(',\n      ') + '\n    ]}');
      const text = '{\n  "blocks": [\n    ' + blocks.join(',\n    ') + '\n  ],\n  "reviews": ' +
        JSON.stringify(data.reviews) + '\n}\n';
      if (!same(data, JSON.parse(text))) throw new Error('Lossy serialization.');
      await writeFile(file, text, { flag: 'wx', mode: 0o600 });
      console.log('Recorded', blocks.length, 'blocks.');
    }
  }
}
