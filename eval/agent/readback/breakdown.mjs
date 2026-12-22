import { pathToFileURL } from 'node:url';
import { protocol, source } from './run.mjs';
import { verify } from './report.mjs';

const saved = a => a.tool === 'write_file' && a.ok;
const count = (rows, predicate) => rows.filter(predicate).length;

// Include all receipts here, even if a late receipt could not earn credit.
// Derive mutually exclusive reasons why a working repair fell short.
export function details(rows) {
  const known = rows.filter(t => t.status !== 'unmetered');
  const actions = known.flatMap(t => t.tools);
  const reports = actions.filter(a => a.tool === 'check' && a.received);
  const multiple = known.filter(t => count(t.tools, saved) > 1);
  // Post-save replies are a fixed acknowledgment plus counts. Repeated
  // counts can mask different failures and say nothing about code equality.
  const ambiguous = known.flatMap(t => t.tools.filter(a => a.via === 'save' && !a.received &&
    t.tools.some(other => other !== a && other.via === 'save' && other.passes === a.passes)));
  const working = known.filter(t => t.executable && t.status === 'complete');
  const before = t => {
    const write = t.tools.findIndex(saved);
    return /[246]$/.test(t.id) || write > 0 && t.tools.slice(0, write)
      .some(a => a.tool === 'check' && !a.ok && a.received && a.receivedAt <= t.tools[write].at);
  };
  const after = t => t.tools.slice(t.tools.findLastIndex(saved) + 1)
    .some(a => a.tool === 'check' && a.ok && a.received);
  return {
    delivered: reports.length, failed: count(reports, a => !a.ok),
    lines: reports.reduce((n, a) => n + a.passes, 0),
    reportBytes: reports.reduce((n, a) => n + a.bytes, 0),
    sessions: count(known, t => t.tools.some(a => a.received)),
    multiple: multiple.length, multiplePassed: count(multiple, t => t.pass),
    multipleCalls: multiple.reduce((n, t) => n + t.calls.length, 0),
    multipleLimits: count(multiple, t => t.status === 'limit'),
    ambiguousSaves: ambiguous.length,
    finishedWorking: working.length,
    missedStart: count(working, t => !before(t)),
    missedEnd: count(working, t => before(t) && !after(t)),
    verified: count(working, t => before(t) && after(t)),
    publicOnly: count(known, t => t.publicPassed && !t.executable),
  };
}

export function breakdown(study, data) {
  const report = verify(study, data);
  for (const band of Object.values(report.results)) {
    for (const [agent, workloads] of Object.entries(band)) {
      for (const [name, group] of Object.entries(workloads)) {
        const ids = new Set(study.items.filter(t => t.workload === name).map(t => t.id));
        for (const row of [group, ...group.byRepeat]) {
          for (const arm of ['baseline', 'optimized']) {
            const records = data.blocks.filter(b => b.agent === agent && b.arm === arm &&
              (row === group || row.repeat === b.repeat)).flatMap(b => b.trials).filter(t => ids.has(t.id));
            const r = row[arm], d = details(records);
            if (r.attempts !== records.length || r.delivered + r.late !== d.delivered ||
                r.ready !== d.sessions || name === 'code' && (d.verified !== r.first ||
                d.verified + d.missedStart + d.missedEnd !== d.finishedWorking)) {
              throw new Error('Unreconciled delivery or completion counts.');
            }
            Object.assign(r, d);
          }
        }
      }
    }
  }
  return report;
}

export async function published() {
  const study = await protocol();
  return breakdown(study, JSON.parse(await source('evidence.json')));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { results } = await published();
  for (const [price, band] of Object.entries(results)) {
    for (const [agent, { code }] of Object.entries(band)) {
      for (const fee of [0, 0.0005, 0.001, 0.005, 0.01]) {
        const perPass = r => r.first && !r.unknownCalls ? (r.variableCost + fee * r.checks) / r.first : null;
        const a = perPass(code.baseline), b = perPass(code.optimized);
        console.log(agent, price, 'USD per test request', fee, 'per repair', a, b,
          'savings', a && b !== null ? 1 - b / a : 'undefined');
      }
    }
  }
}
