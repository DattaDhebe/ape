import { pathToFileURL } from 'node:url';
import { readText } from '../../run.mjs';
import { artifacts } from './report.mjs';
import { summarize } from './score.mjs';

const read = async file => JSON.parse(await readText(new URL(file, import.meta.url)));
const clients = { codex: 'Codex', claude: 'Claude Code' };

// Use the scorer's disjoint token categories and both published read prices.
// Only whole, fully metered attempts enter these descriptive subsets.
function usage(rows, { rates, fullCacheRead }) {
  const calls = rows.flatMap(row => row.calls);
  const sum = key => calls.reduce((n, call) => n + call[key], 0);
  let tokens = 0, cost = sum('extraCost'), fullCost = cost;
  for (const [key, rate] of Object.entries(rates)) {
    const total = sum(key);
    tokens += total;
    cost += total * rate / 1e6;
    fullCost += total * (key === 'cacheRead' ? fullCacheRead : rate) / 1e6;
  }
  return { attempts: rows.length, calls: calls.length, tokens, cost, fullCost };
}

function group(rows, totals, summary, output) {
  // Interrupted rows can contain placeholder zeroes for edits and grades.
  const metered = rows.filter(r => r.status !== 'unmetered');
  const saved = metered.filter(r => r.edits > 0);
  const unchanged = metered.filter(r => r.edits === 0);
  const finished = unchanged.filter(r => r.status === 'complete');
  const delivered = totals.reduce((n, v) => n + v.successes, 0);
  const statuses = Object.fromEntries(Object.keys(totals[0].statuses).map(key =>
    [key, totals.reduce((n, v) => n + v.statuses[key], 0)]));
  const all = usage(metered, summary), noSave = usage(unchanged, summary);
  return {
    starts: rows.length, delivered, failures: rows.length - delivered, statuses,
    saved: saved.length, hinted: saved.filter(r => r.hints > 0).length,
    failedGrade: saved.filter(r => !r.working).length, working: saved.filter(r => r.working).length,
    verified: saved.filter(r => r.verified).length,
    workingWithoutReceipt: saved.filter(r => r.working && !r.verified).length,
    completeNoSave: finished.length,
    atCeiling: finished.filter(r => r.calls.at(-1).output === output).length,
    all, noSave,
    share: all.cost ? noSave.cost / all.cost : null,
    fullShare: all.fullCost ? noSave.fullCost / all.fullCost : null,
  };
}

export async function timing(evidence) {
  // Reuse the public report's protocol, schema and usage checks without writing files.
  await artifacts(evidence);
  const { runtime, output } = await read('plan.json');
  const summary = summarize(evidence.rows);
  const groups = {};
  for (const agent of Object.keys(clients)) {
    const rows = evidence.rows.filter(r => r.agent === agent);
    const { baseline, nearby } = summary[agent].pooled;
    groups[agent] = {
      baseline: group(rows.filter(r => r.arm === 'baseline'), [baseline], summary, output),
      nearby: group(rows.filter(r => r.arm === 'nearby'), [nearby], summary, output),
      both: group(rows, [baseline, nearby], summary, output),
    };
  }
  return { model: runtime.model, output, groups, rates: summary.rates, fullCacheRead: summary.fullCacheRead };
}

const usd = (v, key, price = 'cost') => v.all.attempts ? '$' + v[key][price].toFixed(7) : 'undefined';
const percent = n => n === null ? 'undefined' : (100 * n).toFixed(1) + '%';
const pair = (v, key) => v.noSave[key].toLocaleString('en-US') + '/' + v.all[key].toLocaleString('en-US');

export function markdown({ model, output, groups, rates, fullCacheRead }) {
  const lines = [
    '# Did the agent save a source change?',
    '',
    'Local ' + model + ' repair sessions, both rounds. The public ledger counts saved source changes per session. It has no first-save timestamp or call index. A session with no save may still have attempted an edit.',
  ];
  function table(headers, values) {
    lines.push('', '| Client | Setup | ' + headers.join(' | ') + ' |', '|---|---|' + '---:|'.repeat(headers.length));
    for (const [agent, name] of Object.entries(clients)) {
      for (const [arm, v] of Object.entries(groups[agent])) {
        lines.push('| ' + [name, arm, ...values(v)].join(' | ') + ' |');
      }
    }
  }
  lines.push('', '## All starts', '',
    'Delivery requires a completed response, a working change and a passing test receipt after the last save. Incomplete usage counts as a failed delivery.');
  table(['Starts', 'Complete', 'Exit', 'Limit', 'Invalid', 'Unmetered', 'Delivered', 'Failed'], v => [
    v.starts, v.statuses.complete, v.statuses.exit, v.statuses.limit, v.statuses.invalid,
    v.statuses.unmetered, v.delivered, v.failures,
  ]);
  lines.push('', '## Fully metered sessions', '',
    'The remaining tables exclude sessions marked unmetered. The grader checks the final saved source against three public and eight independent cases. A receipt covers only the public cases. Hint and receipt columns count sessions.');
  table(['Metered', 'No save', 'Saved', 'Hinted', 'Failed grade', 'Working', 'Receipt', 'Working without receipt'], v => [
    v.all.attempts, v.noSave.attempts, v.saved, v.hinted, v.failedGrade, v.working, v.verified, v.workingWithoutReceipt,
  ]);
  lines.push('', 'The last column counts completed responses without a save whose final call recorded exactly ' +
    output + ' output tokens. Reaching that ceiling alone cannot establish truncation or explain a failure.');
  table(['Complete', 'Complete without save', 'Of those, at ceiling'], v => [v.statuses.complete, v.completeNoSave, v.atCeiling]);
  lines.push('', '## Usage in sessions without a save', '',
    'Calls and tokens show no-save usage / all fully metered usage. Each share uses the corresponding fully metered total. These figures cannot establish a bill, avoidable spend or savings.',
    '',
    'Estimated prices per million tokens are $' + rates.input + ' for fresh input, $' + rates.output +
    ' for output, $' + rates.cacheWrite + ' for cache writes and $' + rates.cacheRead +
    ' for cache reads. Full pricing uses $' + fullCacheRead + ' for cache reads.');
  table(['Calls', 'Tokens', 'No save USD', 'Total USD', 'Share', 'No save USD (full)', 'Total USD (full)', 'Share (full)'], v => [
    pair(v, 'calls'), pair(v, 'tokens'), usd(v, 'noSave'), usd(v, 'all'), percent(v.share),
    usd(v, 'noSave', 'fullCost'), usd(v, 'all', 'fullCost'), percent(v.fullShare),
  ]);
  return lines.join('\n') + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 2) throw Error('Usage: node eval/agent/nearby/timing.mjs');
  process.stdout.write(markdown(await timing(await read('evidence.json'))));
}
