// Retrospective only. Public tool traces contain neither permission to end
// the task early nor a measure of what an alternative ending would cost.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { published as boundary } from '../boundary/evidence.mjs';
import { published as edges } from '../edges/evidence.mjs';

// Tool turns are one-based. The call that requested the tool is already
// spent. Include only later calls, even when two tools share a turn.
export function suffixes(row, total) {
  const saved = ([name, , ok]) => name === 'write_file' && ok;
  const first = row.tools.findIndex(saved);
  if (first < 0) return {};
  const last = row.tools.findLastIndex(saved);
  const pass = ([name, , ok, count]) => name === 'check' && ok && count === total;
  const check = row.tools.find((tool, i) => i > first && pass(tool));
  // The more generous bound includes the call requesting the check.
  // Require a known public pass on the last saved version. No use of
  // independent grades or retrospective credit for untested versions.
  const final = row.status === 'complete' && row.user?.[1]?.[1] === total &&
    row.tools.some((tool, i) => i > last && pass(tool));
  return {
    afterCheck: check && row.charges.slice(check[1]),
    afterSave: final ? row.charges.slice(row.tools[last][1]) : undefined,
  };
}

function sum(groups) {
  let tokens = 0, units = 0, full = 0;
  const charges = groups.flat();
  for (const [input, read, write, output] of charges) {
    tokens += input + read + write + output;
    // Integer units of $0.05 per million avoid rounding individual calls.
    units += 20 * input + 2 * read + 25 * write + 80 * output;
    full += input + read + write + 4 * output;
  }
  return { attempts: groups.length, calls: charges.length, tokens, cost: units / 20e6, full: full / 1e6 };
}

function shares(part, whole) {
  const ratio = key => whole[key] ? part[key] / whole[key] : null;
  return { tokens: ratio('tokens'), cost: ratio('cost'), full: ratio('full') };
}

export function opportunity(name, { study, data, results }) {
  assert.deepEqual(study.plan.rates, { input: 1, output: 4, cacheRead: 0.1, cacheWrite: 1.25 });
  const suites = new Map();
  for (const item of study.items.filter(t => t.workload === 'code')) {
    assert.ok(['focus', 'green'].includes(item.report));
    suites.set(item.id, item.report === 'focus' ? 8 : 57);
  }
  const output = [];
  for (const agent of ['codex', 'claude']) for (const repeat of [0, 1, 2]) {
    const rows = data.blocks.filter(b => b.arm === 'baseline' && b.agent === agent &&
      (!repeat || b.repeat === repeat)).flatMap(b => b.rows);
    assert.ok(rows.every(r => r.status !== 'unmetered'), 'Missing baseline usage.');
    const repairs = rows.filter(t => suites.has(t.id));
    function denominator(group, trials) {
      const totals = sum(trials.map(t => t.charges));
      const { baseline: b } = results.find(r => r.agent === agent && r.group === group && r.repeat === repeat);
      assert.deepEqual(totals, { attempts: b.attempts, calls: b.calls, tokens: b.input + b.cacheRead +
        b.cacheWrite + b.output, cost: b.cost, full: b.full });
      return totals;
    }
    const all = denominator('all', rows);
    const code = denominator('code', repairs);
    const tails = repairs.map(t => suffixes(t, suites.get(t.id)));
    for (const stage of ['afterCheck', 'afterSave']) {
      const amount = sum(tails.map(t => t[stage]).filter(Boolean));
      output.push({ study: name, agent, repeat, stage, ...amount, all: shares(amount, all), code: shares(amount, code) });
    }
  }
  return output;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = [...opportunity('edges', await edges()), ...opportunity('boundary', await boundary())];
  console.log('Agent alone. Recorded shares only. No evidence of authorization to end early or of realized savings.');
  console.log('AfterCheck starts after the first passing project check following a save.');
  console.log('AfterSave starts after the last save with a recorded final public pass. The two windows overlap.');
  console.log('Each share column shows tokens / estimated spend with discounted reads / spend at full input price.');
  const percent = s => [s.tokens, s.cost, s.full].map(x => x === null ? '—' : (100 * x).toFixed(2) + '%').join(' / ');
  console.table(rows.map(({ repeat, code, all, ...row }) => ({
    ...row, round: repeat || 'both', all: percent(all), repairs: percent(code),
  })));
}
