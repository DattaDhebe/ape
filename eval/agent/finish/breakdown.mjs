import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { auditTrial } from './report.mjs';

// Descriptive only. Split by permissions declared before the experiment,
// never by the agent's decision to test or the success of an attempted fix.
export function breakdown({ study, data, results }) {
  const { plan } = study;
  const items = new Map(study.items.map(t => [t.id, t]));
  const grades = new Map(data.grades.map(({ id, votes }) => [id,
    [...votes[0]].every((_, i) => votes.filter(v => v[i] === '1').length >= 2)]));
  const region = t => t.workload !== 'code' ? 'Read-only' : t.countsOnly ? 'Counts accepted' : 'Explanation required';
  const samples = data.blocks.flatMap(({ agent, arm, repeat, rows }) => rows.map(row => {
    const task = items.get(row.id);
    const facts = auditTrial(plan, { agent, arm, repeat }, task, row);
    const pass = facts.valid && (!facts.review || grades.get(row.review));
    const rates = ['input', 'cacheRead', 'cacheWrite', 'output'].map(k => plan.rates[k]);
    return { agent, arm, group: region(task), calls: row.charges.length, finishes: Number(row.finish),
      passes: Number(pass), working: Number(!!row.working), correctLocal: Number(row.finish && pass),
      unknown: Number(row.status === 'unmetered'),
      tokens: row.charges.flat().reduce((n, t) => n + t, 0),
      cost: row.charges.reduce((sum, call) => sum + call.reduce((p, n, i) => p + n * rates[i], 0), 0) / 1e6 };
  }));
  const sum = (list, key) => list.reduce((n, s) => n + s[key], 0);
  function totals(list) {
    const counts = ['passes', 'calls', 'working', 'finishes', 'correctLocal', 'unknown', 'tokens'];
    const metrics = Object.fromEntries(counts.map(k => [k, sum(list, k)]));
    return { attempts: list.length, ...metrics, cost: metrics.unknown ? null : Number(sum(list, 'cost').toFixed(10)) };
  }
  const output = [];
  for (const agent of ['codex', 'claude']) {
    const reference = results.find(r => r.agent === agent && r.group === 'all' && r.repeat === 0 &&
      r.from === 'receipts' && r.to === 'optimized');
    const rows = samples.filter(t => t.agent === agent);
    for (const [arm, expected] of [['receipts', reference.baseline], ['optimized', reference.optimized]]) {
      const stats = totals(rows.filter(t => t.arm === arm));
      for (const key of ['attempts', 'calls', 'finishes', 'unknown', 'working', 'passes', 'cost']) {
        assert.equal(stats[key], expected[key]);
      }
      assert.equal(stats.tokens, expected.input + expected.output + expected.cacheRead + expected.cacheWrite);
    }
    for (const group of ['Counts accepted', 'Explanation required', 'Read-only']) {
      const by = arm => totals(rows.filter(t => t.group === group && t.arm === arm));
      const before = by('receipts'), after = by('optimized');
      assert.equal(before.attempts, after.attempts);
      if (group !== 'Counts accepted') assert.equal(after.finishes, 0);
      output.push({ agent, group, before, after });
    }
  }
  return output;
}

export function table(rows) {
  const lines = [
    '| Client | Request | First passes | Working fixes | Calls | Metered tokens | Est. spend | Correct local replies |',
    '|---|---|---:|---:|---:|---:|---:|---:|',
  ];
  for (const { agent, group, before, after } of rows) {
    const pair = fmt => [before, after].map(fmt).join(' → ');
    lines.push('| ' + [
      agent === 'codex' ? 'Codex' : 'Claude Code', group, pair(a => a.passes + '/' + a.attempts),
      group === 'Read-only' ? '—' : pair(a => a.working), pair(a => a.calls),
      pair(a => (a.unknown ? '≥' : '') + a.tokens.toLocaleString('en-US')),
      pair(a => a.cost === null ? 'Unknown' : '$' + a.cost.toFixed(6)),
      after.finishes ? after.correctLocal + '/' + after.finishes : 'None issued',
    ].join(' | ') + ' |');
  }
  return lines.join('\n') + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { published } = await import('./evidence.mjs');
  process.stdout.write(table(breakdown(await published())));
}
