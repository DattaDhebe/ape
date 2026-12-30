const agents = { codex: 'Codex', claude: 'Claude Code' };
const languages = { en: 'English', es: 'Spanish', fr: 'French', ja: 'Japanese' };
const views = { original: 'Original', replicate: 'Repeat', raw: 'Installed raw', candidate: 'Delivered' };
const decisions = {
  below: 'Below target', inconclusive: 'Inconclusive', target: 'Met 30%', stretch: 'Met 50%',
};

const count = n => Number.isFinite(n) ? n.toLocaleString('en-US') : '—';
const percent = n => Number.isFinite(n) ? n.toFixed(2) + '%' : '—';
const money = n => Number.isFinite(n) ? '$' + n.toFixed(7) : '—';
const amount = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);
const prices = d => percent(d.discountedPct) + ' / ' + percent(d.fullPct);
const pairs = d => d.gained + ' / ' + d.lost;
const line = cells => '| ' + cells.join(' | ') + ' |';
const table = (columns, rows) => [
  line(columns), line(columns.map((_, i) => i ? '---:' : '---')), ...rows.map(line), '',
];

function failures(rows, arm) {
  const sample = rows.filter(r => r.arm === arm);
  const tally = (kind, code) => sample.filter(r => r.kind === kind && (code === undefined || r.code === code)).length;
  return [arm === 'installed' ? 'Installed raw' : views[arm], tally('plain', true), tally('plain', false),
    tally('fenced', true), tally('fenced', false), tally('other'), tally('empty')];
}

export function tables(rows, summaries) {
  const out = [
    '# JavaScript repair results', '',
    '[Study design](README.md) · [Download ' + count(rows.length) + ' attempts](attempts.csv)', '',
    'Original and Repeat ran the unchanged project independently. Installed raw and Delivered score the same ' +
      'installed reply before and after the local format check. Count that call and its cost once. ' +
      'Each task had one attempt per setup and round, so first and eventual passes coincide.', '',
    'Prices are estimates in USD per million tokens. Fresh input costs $1, output $4 and cache writes $1.25. ' +
      'Reads cost $0.10 or $1. Setup over 200 uses has zero provider fees. Cost per success divides all spend, ' +
      'including failures, by passes. A dash marks missing usage or a ratio that cannot be calculated. ' +
      'Cost per success is undefined when no attempt passed.', '',
  ];
  for (const [agent, name] of Object.entries(agents)) {
    const { all, rounds, byLanguage, supported, decision } = summaries[agent];
    const calls = rows.filter(r => r.agent === agent);
    const gains = calls.filter(r => r.arm === 'installed' && r.changed && r.delivered);
    const groups = [
      ['All', all], ...rounds.map((s, i) => ['Round ' + (i + 1), s]),
      ...Object.entries(byLanguage).map(([lang, s]) => [languages[lang] ?? lang, s]),
    ].filter(([, s]) => s.original.attempts > 0);

    out.push('## ' + name + ' · ' + decisions[decision], '',
      'The checks before pricing ' + (supported ? 'passed' : 'did not pass') + '. Of ' + calls.length +
        ' attempts, ' + calls.filter(r => !r.matched).length + ' lacked a match and ' +
        calls.filter(r => r.status === 'unknown').length + ' lacked usage. ' +
        'The filter changed ' + amount(all.changed, 'installed reply', 'installed replies') + '. ' +
        amount(all.wrong, 'changed reply', 'changed replies') + ' still failed. ' +
        'It recovered ' + amount(all.vsRaw.gained, 'pass', 'passes') + ' across ' +
        amount(new Set(gains.map(r => r.id)).size, 'distinct task') + ' and ' +
        amount(new Set(gains.map(r => r.round)).size, 'round') + '.', '',
      ...table(['Setup', 'Passes', 'Accuracy', 'Fresh input', 'Reads', 'Writes', 'Output', 'Tokens', 'Spend 10%', 'Spend full'],
        Object.entries(views).map(([key, label]) => {
          const a = all[key];
          return [label, a.successes + '/' + a.attempts, percent(a.accuracy), count(a.input), count(a.cacheRead),
            count(a.cacheWrite), count(a.output), count(a.tokens), money(a.discounted.cost), money(a.full.cost)];
        })),
      '### What the model returned', '',
      'Only plain functions passing the executable checks counted as raw successes. The two fenced columns ' +
        'separate working functions from replies that failed code checks. Other and empty replies also failed.', '',
      ...table(['Setup', 'Plain pass', 'Plain fail', 'Fenced pass', 'Fenced fail', 'Other', 'Empty'],
        ['original', 'replicate', 'installed'].map(arm => failures(calls, arm))),
      '### First passes and cost per success', '',
      'Rounds and languages each partition the same attempts. Both price columns include all failed attempts.', '',
      ...table(['Sample', 'Setup', 'Passes', 'Tokens', '10% reads', 'Full reads'],
        groups.flatMap(([label, sample]) => Object.entries(views).map(([key, title]) => {
          const a = sample[key];
          return [label, title, a.successes + '/' + a.attempts, count(a.tokens),
            money(a.discounted.perSuccess), money(a.full.perSuccess)];
        }))),
      '### Paired outcomes', '',
      'Each cell shows passes gained / lost for the same task and round. Original → Repeat measures variation ' +
        'with no intervention. Raw → Delivered isolates the format check.', '',
      ...table(['Sample', 'Original → Repeat', 'Original → Delivered', 'Repeat → Delivered', 'Raw → Delivered'],
        groups.map(([label, s]) => [label, pairs(s.variation), pairs(s.vsOriginal), pairs(s.vsReplicate), pairs(s.vsRaw)])),
      '### Savings', '',
      'Cost cells show savings per success at 10% / full read prices. Positive values mean lower cost. ' +
        'Token savings compare delivered replies with each original run. The format check itself uses zero tokens.', '',
      ...table(['Sample', 'Tokens vs original', 'Tokens vs repeat', 'Original → Repeat', 'Original → Delivered',
        'Repeat → Delivered', 'Raw → Delivered'], groups.map(([label, s]) =>
        [label, percent(s.vsOriginal.tokenPct), percent(s.vsReplicate.tokenPct), prices(s.variation),
          prices(s.vsOriginal), prices(s.vsReplicate), prices(s.vsRaw)])));
  }
  return out.join('\n');
}
