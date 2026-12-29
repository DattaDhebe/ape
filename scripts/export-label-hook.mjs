import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { sha256 } from '../eval/run.mjs';
import { source, protocol } from '../eval/agent/label-hook/run.mjs';
import { coverage, silentCost } from '../eval/agent/label-hook/coverage.mjs';
import { screen } from '../eval/agent/choice-screen/screen.mjs';
import { verify } from '../eval/agent/label-hook/report.mjs';

const price = n => n === null ? '—' : '$' + n.toFixed(7);
const pct = n => n === null ? '—' : (100 * n).toFixed(2) + '%';
const format = n => n.toLocaleString('en-US');
const agents = { codex: 'Codex', claude: 'Claude Code' };
const languages = { all: 'All', en: 'English', es: 'Spanish', fr: 'French' };
const line = fields => '| ' + fields.join(' | ') + ' |';
const minimum = (v, value) => (v.unknown ? '≥' : '') + value;
const change = v => pct(v.savings) + (v.inconclusive ? ' †' : '');

function report({ rows }, bounds) {
  const costs = [], failures = [];
  for (const row of rows.filter(r => r.price === 'observed')) {
    const { agent, language, repeat, baseline: a, optimized: b } = row;
    const name = [agents[agent], languages[language], repeat || 'Both'];
    const pair = f => [a, b].map(f).join(' → ');
    const full = rows.find(v => v.agent === agent && v.language === language && v.repeat === repeat && v.price === 'full');
    costs.push(line([...name, a.attempts, row.selected, pair(v => v.first), row.lost + ' / ' + row.gained,
      pair(v => minimum(v, format(v.tokens))), pair(v => minimum(v, price(v.variableCost))),
      pair(v => price(v.costPerSuccess)), change(row), change(full)]));
    if (repeat) continue;
    for (const [setup, v] of [['Original', a], ['Hook', b]]) {
      failures.push(line([name[0], name[1], setup, v.attempts, v.first, v.wrong,
        v.wrappedCorrect, v.wrappedWrong, v.other, v.incomplete, v.unknown]));
    }
  }
  return [
    '# Single-label requests with the native project hook',
    '',
    '[Method](README.md) · [Filter results and try the local selector](https://dattadhebe.github.io/ape/languages/label-hook.html) · [192 attempts as CSV](../../../docs/languages/label-hook.csv)',
    '',
    'Arrows show original → hook. Each pair uses the same request, client and round. First and eventual pass counts coincide. Selected counts requests that actually received the reminder in the hook setup. All other requests remain in the denominator. Gains and losses compare individual tasks.',
    '',
    'Estimated USD includes all attempts at discounted cache rates. Savings compare cost per success. Negative savings mean a higher cost. Full price charges the fresh input rate for every input token on the same calls. A dash marks an undefined price or saving. A ≥ marks known minimum usage. A † marks an inconclusive result from missing costs, interrupted cache history or inconsistent decisions across rounds. The separate selector check must also pass.',
    '',
    '## First passes, usage and cost',
    '',
    '| Client | Language | Round | Pairs | Selected | Passes | Lost / gained | Tokens | Spend | USD per success | Savings | Full price |',
    '|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|', ...costs, '',
    '## Which requests could change?', '',
    'The next table separates matches from silence within the same paired run. The last column assumes all missed answers on selected attempts became correct at exactly the original spend, with all other answers unchanged. It measures how much accuracy alone could help under those assumptions. This bound is hypothetical.', '',
    '| Client | Selected | Passes on selected | Passes on unchanged | Selected misses | Savings at fixed spend |',
    '|---|---:|---:|---:|---:|---:|',
    ...bounds.map(v => line([agents[v.agent], v.active.attempts,
      v.active.first + ' → ' + v.active.withHook, v.silent.first + ' → ' + v.silent.withHook,
      v.recoverable, pct(v.unchangedSpend)])), '',
    '## Cost on requests without a reminder', '',
    'Each row includes only pairs where the hook stayed silent. These requests shared a cache with other requests in the same block. A change in their estimated spend can reflect earlier inputs. All prices include failed answers.', '',
    '| Client | Pairs | Estimated USD with discounted reads | Estimated USD at full input price |',
    '|---|---:|---:|---:|',
    ...bounds.map(({ agent }) => {
      const group = rows.filter(r => r.agent === agent && !r.repeat && r.language === 'all');
      const value = rate => {
        const { before, after } = group.find(r => r.price === rate).silent;
        return price(before) + ' → ' + price(after);
      };
      return line([agents[agent], group[0].silent.pairs, value('observed'), value('full')]);
    }), '',
    '## Failure categories',
    '',
    'Each attempt belongs to exactly one category from Correct through Incomplete. Wrong means another valid option. Wrapped replies have a single recognized Markdown wrapper. Other includes prose, wrong case and unrecognized answers. Missing usage is a subset of incomplete sessions.',
    '',
    '| Client | Language | Setup | Attempts | Correct | Wrong | Wrapped correct | Wrapped wrong | Other | Incomplete | Missing usage |',
    '|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|', ...failures, '',
  ].join('\n');
}

function csv(trials, rates) {
  const lines = ['client,round,language,id,setup,reminder,first_pass,final_pass,outcome,status,known_calls,known_input,known_cache_read,known_cache_write,known_output,known_extra_usd,known_usd,known_full_usd'];
  for (const t of trials) {
    const cost = (read, write) => ((rates.input * t.input + rates.output * t.output +
      read * t.cacheRead + write * t.cacheWrite) / 1e6 + t.extraCost).toFixed(8);
    lines.push([t.agent, t.repeat, t.language, t.id, t.arm, Number(t.selected), Number(t.first), Number(t.success),
      t.grade, t.status, t.calls, t.input, t.cacheRead, t.cacheWrite, t.output, t.extraCost,
      cost(rates.cacheRead, rates.cacheWrite), cost(rates.input, rates.input)].join(','));
  }
  return lines.join('\n') + '\n';
}

export async function build() {
  const study = await protocol();
  const raw = await source('evidence.json');
  if (sha256(raw) !== '2c58ae40592f425fbf4c4e75c1c14d9bf10cc84b9c7bd26548fa4067a9e98bd1') throw Error('Unexpected classification records.');
  const { trials, display } = verify(study, JSON.parse(raw));
  for (const row of display.rows) row.silent = silentCost(study, trials, row);
  // Reuse the pinned pure functions. Exclude Node imports and the stdin handler.
  const profile = await source('../../../profiles/label-hook.mjs');
  const pure = profile.slice(profile.indexOf('export const reminder'), profile.indexOf('export function submit'));
  const { hash, ready } = await screen();
  if (ready || hash !== '20d44397490078f75e0e9164245cbe15ec6e56c53ca309bd9888fa8d081ba9ce') throw Error('Screen changed.');
  const alternate = await source('../../../profiles/choice-request.mjs');
  const script = "// Generated by scripts/export-label-hook.mjs\n'use strict';\n" +
    pure.replaceAll('export ', '') + 'const choiceRequest = (() => {\n' +
    alternate.replace('export function choiceRequest', 'function choiceRequest') +
    'return choiceRequest;\n})();\nconst labelTrial = ' + JSON.stringify(display) + ';\n';
  return { script, attempts: csv(trials, study.plan.rates), results: report(display, coverage(study, trials)) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { script, attempts, results } = await build();
  await writeFile(new URL('../eval/agent/label-hook/results.md', import.meta.url), results);
  await writeFile(new URL('../docs/languages/label-hook-data.js', import.meta.url), script);
  await writeFile(new URL('../docs/languages/label-hook.csv', import.meta.url), attempts);
}
