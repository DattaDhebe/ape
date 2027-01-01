import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { metered } from '../../../docs/row-hook/coverage.mjs';
import { clients, labels, groups, languages, analyze, diagnostic, digits, money, cost,
  passes, percent } from '../../../docs/scope/contract-summary.mjs';
import { protocol, source } from './panel.mjs';
import { validate } from './review.mjs';

const web = '../../../docs/scope/contract';
const table = (header, rows) => [header, header.map(() => '---'), ...rows]
  .map(cells => '| ' + cells.join(' | ') + ' |').join('\n');
const name = row => [clients[row.agent], groups[row.workload]];
const headline = 'https://dattadhebe.github.io/ape/scope/contract.html';
const amounts = r => [passes(r), digits(r.tokens), money(r.spend), cost(r), cost(r, true)];
const columns = ['Pass', 'Tokens', 'Est. spend', 'Per pass', 'Full per pass'];
const subset = (rows, r) => rows.filter(t => t.agent === r.agent && t.arm === r.arm &&
  (!r.round || t.round === r.round) && (r.workload === 'all' || t.workload === r.workload));

function csv(rows, reviews) {
  const fields = ['agent','arm','round','id','workload','language','matched','status','kind','working','passed'];
  const counters = ['input','cacheRead','cacheWrite','output','extraCost'];
  return [[...fields, ...counters, 'review'], ...rows.map((r, i) => [
    ...fields.map(key => r[key]), ...counters.map(key => r.calls[0]?.[key] ?? ''), reviews[i] ?? '',
  ])].map(row => row.join(',')).join('\n') + '\n';
}

export function headlineTable(report) {
  const pooled = report.totals.filter(r => !r.round && r.workload === 'all');
  return table(['Client', 'Setup', ...columns, 'Passes by round'], pooled.map(r => {
    const rounds = report.totals.filter(t => t.agent === r.agent && t.workload === r.workload &&
      t.arm === r.arm && t.round);
    return [clients[r.agent], labels[r.arm], ...amounts(r), rounds.map(t => t.passed).join(' · ')];
  }));
}

function results(evidence) {
  const { rows, ballots, reviews } = evidence;
  const report = analyze(rows);
  const { totals, differences, checks, cleared } = report;
  const pooled = totals.filter(r => !r.round);
  const all = pooled.filter(r => r.workload === 'all');
  const comparisons = differences.filter(d => !d.round);
  const byLanguage = [];
  for (const t of pooled.filter(r => r.workload !== 'all')) {
    for (const [language, label] of Object.entries(languages)) {
      const slice = subset(rows, t).filter(r => r.language === language);
      const { tokens, spend, fullSpend, missing } = metered(slice);
      const passed = slice.filter(r => r.passed).length;
      const known = n => missing ? null : n;
      const a = { attempts: slice.length, passed, tokens: known(tokens), spend: known(spend),
        unit: known(spend / passed), fullUnit: known(fullSpend / passed) };
      byLanguage.push([...name(t), label, labels[t.arm], ...amounts(a)]);
    }
  }
  const unique = Object.keys(ballots[0]);
  const split = unique.filter(id => new Set(ballots.map(b => b[id])).size > 1).length;
  const matches = rows.filter(r => r.matched).length;
  const known = metered(rows);
  return [
    '# Does a conditional summary help?',
    '[Explore all 512 replies](' + headline + ') · [Method](README.md) · [CSV](' + web +
      '.csv) · [Public measurements and ballots](evidence.json)',
    '**' + cleared + '/8 client and workload pairs qualified.** ' + matches + '/512 openings matched after removing only the added rule from a comparison copy. ' +
      known.measured + '/512 attempts had final usage. No retries. First and eventual pass counts are identical.',
    '## Four setups',
    'Each row contains 16 distinct requests repeated four times. The repeat uses an unchanged project. Current APE requests a brief summary. Conditional defers to the requested format. Every setup keeps the client role and existing project rules.',
    headlineTable(report),
    'Estimated USD per million tokens use $1 for input, $0.10 for cache reads, $1.25 for writes and $4 for output. Full pricing uses $1 for reads. Setup over 200 uses cost $0 in provider fees. There was no hosted bill. Spend includes failed attempts. Zero passes leave cost per success undefined. A missing charge makes totals unknown.',
    '## Decision by workload',
    'Both originals must clear the target in every round and pooled at both prices with no lost pass. The conditional guide must also keep every current pass and avoid increasing pooled unit cost versus current APE at either price. The final decision requires all eight rows.',
    table(['Client','Task','Original','Repeat','Current APE','Conditional','Decision'], checks.map(check => {
      const group = pooled.filter(r => r.agent === check.agent && r.workload === check.workload);
      return [...name(check), ...group.map(passes), check.reason];
    })),
    '## Paired changes',
    'Positive savings mean lower cost per success. The two percent columns use discounted and full-price cache reads. A dash means the ratio is unavailable. Gains and losses pair the same request and round. Pair decisions include the separate round checks. A comparison with current APE is diagnostic and has its own adoption rule above.',
    table(['Client','Task','From → to','Gained','Lost','Savings','Full','Pair decision'], comparisons.map(d =>
      [...name(d), labels[d.baseline] + ' → ' + labels[d.optimized], d.gained, d.lost,
        percent(d.saved), percent(d.fullSaved), d.decision])),
    '## Delivery and accuracy',
    'The two working-code columns count repairs that passed all ten tests. Only plain functions also satisfy the delivery requirement. Wrapped counts expected exact values inside one recognized wrapper. Repair output includes failed attempts with usage. An exit is a failed delivery. No missing charge counts as zero.',
    table(['Client','Setup','Delivered','Limit','Exit','Unknown usage','Plain replies','Working plain','Working fenced','Repair output tokens','Wrapped'], all.map(r => {
      const d = diagnostic(subset(rows, r));
      return [clients[r.agent], labels[r.arm], d.complete, d.limits, d.exits, d.missing,
        d.plain, d.correct, d.fenced, digits(d.generated), d.wrapped];
    })),
    reviews.filter(Boolean).length + ' delivered writing attempts produced ' + unique.length + ' unique responses. Three independent AI reviewers assessed each response without client, setup or round labels. They disagreed on at least one criterion for ' + split + ' responses. Each of the four criteria required two votes. Identical responses to the same question share one ballot set.',
    '## Usage by workload',
    'These are known subtotals. Read and write tokens are separate from fresh input. The first price discounts reads. Unknown charges are excluded here and block total comparisons above.',
    table(['Client','Task','Setup','Calls metered','Fresh','Read','Write','Output','Est. spend','Full spend'], pooled.map(r => {
      const m = metered(subset(rows, r));
      return [...name(r), labels[r.arm], m.measured + '/' + r.attempts,
        ...[m.input, m.read, m.write, m.output].map(digits), money(m.spend), money(m.fullSpend)];
    })),
    '## Rounds and pooled results',
    table(['Client','Task','Round','Setup', ...columns], totals.map(t =>
      [...name(t), t.round || 'All', labels[t.arm], ...amounts(t)])),
    '## Language breakdown',
    'Each row repeats a single question four times. The trials show variability on that question. They cannot characterize an entire language.',
    table(['Client','Task','Language','Setup',...columns], byLanguage),
  ].join('\n\n') + '\n';
}

export async function files() {
  const study = await protocol();
  const evidence = validate(study, JSON.parse(await source('evidence.json')));
  const { rows, reviews } = evidence;
  return {
    'results.md': results(evidence),
    [web + '.csv']: csv(rows, reviews),
    [web + '-data.mjs']: '// Generated by eval/agent/reply-contract/report.mjs from public scores only.\n' +
      'export default [\n' + rows.map(row => '  ' + JSON.stringify(row) + ',').join('\n') + '\n];\n',
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2];
  assert.ok(['--write', '--check'].includes(mode));
  for (const [name, text] of Object.entries(await files())) {
    if (mode === '--write') await writeFile(new URL(name, import.meta.url), text);
    else assert.ok(await source(name) === text, name + ' differs from the public evidence.');
  }
  console.log('Verified 512 graded replies, dashboard rows, tables and CSV.');
}
