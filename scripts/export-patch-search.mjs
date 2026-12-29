import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { account, published } from '../eval/agent/patch-search/report.mjs';
import { source, totals } from '../eval/agent/patch-search/screen.mjs';

const output = new URL('../docs/reporter/patch-search', import.meta.url);
const english = n => n.toLocaleString('en-US');
const usd = n => n === null ? '—' : '$' + n.toFixed(6);
const percent = n => n === null ? '—' : (100*n).toFixed(2) + '%';
const name = agent => agent === 'codex' ? 'Codex' : 'Claude Code';
const change = c => percent(c.savings) + (c.inconclusive ? ' †' : '');
const pair = (r, k, fmt = english) => [fmt(r.a[k]),fmt(r.b[k])].join(' → ');
const seconds = n => (n/1000).toFixed(1);
const methods = { scanner:'Earlier scanner · 2', focused:'Acorn · 2', both:'Acorn · 5' };

function screenTable(fresh, history) {
  const out = ['| Selector · visible checks | New projects | Earlier projects |',
    '|---|---:|---:|'];
  for (const key of Object.keys(methods)) {
    const cells = [fresh, history].map(data => {
      const t = totals(data,key);
      return [t.correct, t.wrong, t.declined].join(' / ');
    });
    out.push('| ' + methods[key] + ' | ' + cells.join(' | ') + ' |');
  }
  return out;
}

function table(rows) {
  return rows.map(({agent, repeat, primary: p, standard}) =>
    '| ' + [name(agent), repeat || 'Both', p.a.attempts, pair(p,'working'), pair(p,'first'),
      p.lost + ' / ' + p.gained, pair(p,'tokens'), pair(p,'perSuccess',usd),
      change(p),change(standard)].join(' | ') + ' |');
}

function markdown(rows, fresh, history, qualified) {
  const all = rows.filter(r => r.filter === 'all' && r.language === 'all');
  const head = ['| Client | Round | Each side | Working | Verified | Lost / gained | Tokens | USD per verified | Savings | Full price |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|'];
  const pooled = all.filter(r => !r.repeat);
  const out = [
    '# Test-backed suggestions in 144 coding sessions', '',
    '[How to reproduce](README.md) · [Interactive comparison](https://dattadhebe.github.io/ape/reporter/patch-search.html) · [All attempts](../../../docs/reporter/patch-search.csv)', '',
    'The pilot requires 30% savings per verified repair at both prices, at least one received hint and no lost working or verified repairs in each round and overall. ' +
      Object.entries(qualified).map(([agent,ok]) => name(agent) + (ok ? ' cleared' : ' missed') + ' these checks.').join(' ') +
      ' The integration remains optional. Both clients used local Qwen3 4B Instruct.', '',
    '## Can a local search find the fix?', '',
    'Each cell counts correct proposals / wrong proposals / no proposal. A correct edit passed all five project tests and eight withheld tests. The three authors supplied 18 new projects. The 42 earlier projects informed development and stay separate.', '',
    ...screenTable(fresh, history), '',
    '## What did the agents deliver?', '',
    'Read each pair as original → search enabled. The client still chose its own edits. A working repair passed all 13 cases. Verification also required normal completion, a passing report on the final save and, where requested, a failing report before proposing the first edit. Local probes never count as these reports. First and final passes coincide.', '',
    ...head, ...table(all), '',
    'Positive savings mean lower cost per verified repair. Rates per million tokens are $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. Full price charges $1 for all input. A dash means a price or saving is undefined. A † flags a missing comparison, a different decision on the target or a reversal in cost or repair counts across rounds and the pooled result. A tie is neutral. All known charges count, including failures.', '',
    '## Where did the work go?', '',
    '| Client | Setup | Attempts | Known calls | Missing charges | Fresh | Reads | Writes | Output | Known USD | USD per verified at full price |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|'];
  for (const { agent, primary, standard } of pooled) for (const key of ['a','b']) {
    const t = primary[key];
    out.push('| ' + [name(agent),key === 'a' ? 'Original' : 'Search', t.attempts, t.calls, t.missing,
      ...['input','cacheRead','cacheWrite','output'].map(k => english(t[k])), usd(t.knownSpend),
      usd(standard[key].perSuccess)].join(' | ') + ' |');
  }
  out.push('', 'There was no provider bill. These local estimates exclude hardware, electricity and evaluation. Search time covers work inside the first full read, including candidate checks. A probe runs both suites on one snapshot. A search can end without probing if the parser found no candidates.', '',
    '| Client with search | Reads considered | Probes | Seconds | Hints offered | Hints received | Final file matched a received suggestion | Working losses / gains |',
    '|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const { agent, primary:p } of pooled) {
    const b = p.b;
    out.push('| ' + [name(agent),b.searched,b.probes,seconds(b.ms),b.offered,b.shown,b.changedAsSuggested,
      p.lostWorking + ' / ' + p.gainedWorking].join(' | ') + ' |');
  }
  if (pooled.some(r => r.interrupted)) {
    out.push('', 'Missing usage invalidates the affected round and pooled savings. The recording omits the tool history for that attempt. Search, time, token and call totals are lower bounds. Blank CSV cells mark unknown costs and tool activity. These sessions count as failures.');
    const limits = [];
    for (const r of all) for (const key of ['primary','standard']) {
      const c = r[key];
      if (c.budget !== null) limits.push('| ' + [name(r.agent), r.repeat || 'Both',
        key === 'primary' ? '10%' : 'Full', usd(c.budget), usd(c.b.knownSpend),
        c.overBudget ? 'Already over' : 'Unknown'].join(' | ') + ' |');
    }
    if (limits.length) out.push('', '### Could the missing charge change the decision?', '',
      'Where the original price is complete and search has at least one verified fix, the 30% target allows total spend of 0.70 × original cost per verified fix × verified fixes with search. Unknown nonnegative charges can only increase spend. A total within budget so far leaves the result unresolved.', '',
      '| Client | Round | Read price | Allowed total | Known search spend | Budget check |',
      '|---|---|---:|---:|---:|---|', ...limits);
  }
  out.push('', 'An exact match means identical bytes. The agent may have reached the same edit independently. The two setups can also produce different answers on tasks without a hint.', '',
    '## Checks requested by the user', '',
    '| Client | Saved | Failure seen before first edit when required | Pass seen after final save | Incomplete sessions |',
    '|---|---:|---:|---:|---:|');
  for (const {agent, primary:p} of pooled) out.push('| ' + [name(agent),pair(p,'saved'),
    pair(p,'confirmedBefore') + ' of ' + p.a.required,pair(p,'after'),pair(p,'incomplete')].join(' | ') + ' |');
  for (const [filter, title] of [['eligible','Five projects where a suggestion was possible'],['other','Thirteen projects without a qualifying suggestion']]) {
    out.push('', '## ' + title, '',
      'Group membership comes from the independent screen before inference. Attempts retain the actual cache history, even when the agent never opened the target.', '',
      ...head,...table(rows.filter(t => t.filter === filter && t.language === 'all')));
  }
  out.push('', '## By language', '', 'Each language has six different projects. These are descriptive subsets. The dashboard also separates the two rounds.', '',
    '| Client | Language | Working | Verified | Lost / gained | Tokens | Savings | Full price |',
    '|---|---|---:|---:|---:|---:|---:|---:|');
  for (const {agent,language,primary:p,standard} of rows.filter(r => !r.repeat && r.filter === 'all' && r.language !== 'all')) {
    out.push('| ' + [name(agent),language,pair(p,'working'),pair(p,'first'),p.lost + ' / ' + p.gained,
      pair(p,'tokens'),change(p),change(standard)].join(' | ') + ' |');
  }
  return out.join('\n') + '\n';
}

function attempt(t, rates) {
  const a = account([t],rates);
  const b = account([t],{...rates, cacheRead: rates.input, cacheWrite: rates.input});
  const price = v => v === null ? '' : v.toFixed(8);
  const observed = value => t.missing ? '' : value;
  return { client:t.agent, round:t.repeat, id:t.id, language:t.language, setup:t.arm,
    status:t.status, problem:t.problem ?? '', eligible:+t.eligible,
    search:observed(+t.searched), probes:observed(t.probes), search_ms:observed(t.ms),
    hint_offered:observed(+t.offered), hint_received:observed(+t.shown), exact_copy:observed(+t.exact),
    saved:observed(+t.saved), working:+t.working, before_required:+t.required,
    failure_before:observed(+t.before), pass_after:observed(+t.after),
    first_pass:+t.first, final_pass:+t.success, known_calls:a.calls, missing:+t.missing,
    fresh:a.input, cache_read:a.cacheRead, cache_write:a.cacheWrite, output:a.output, tokens:a.tokens,
    known_usd:price(a.knownSpend), usd:price(a.spend), full_usd:price(b.spend) };
}

export async function build(bundle) {
  const { study, attempts, rows, qualified } = bundle ?? await published();
  const fresh = JSON.parse(await source('fresh-screen.json'));
  const history = JSON.parse(await source('history-screen.json'));
  const entries = attempts.map(t => attempt(t,study.plan.rates));
  const csv = [Object.keys(entries[0]).join(','), ...entries.map(row => Object.values(row).join(','))].join('\n') + '\n';
  const script = 'const patchStudy = ' + JSON.stringify({ entries, qualified, rows, fresh, history }) + ';\n';
  return { csv, script, markdown:markdown(rows,fresh,history,qualified) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { csv, script, markdown } = await build();
  await writeFile(new URL(output.href + '.csv'), csv);
  await writeFile(new URL(output.href + '-data.js'), script);
  await writeFile(new URL('../eval/agent/patch-search/results.md', import.meta.url), markdown);
}
