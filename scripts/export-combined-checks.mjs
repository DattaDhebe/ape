import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { readText } from '../eval/run.mjs';
import { account, published } from '../eval/agent/combined-checks/report.mjs';

const names = { codex: 'Codex', claude: 'Claude Code', baseline: 'Manual', save: 'On save', both: 'Read + save',
  all: 'All', en: 'English', es: 'Spanish', fr: 'French', before: 'Before and after', final: 'Final only',
  'omit-01': 'Without 01', 'omit-04': 'Without 04' };
const price = v => v === null ? '—' : '$'+v.toFixed(7);
const percent = v => v === null ? '—' : (100*v).toFixed(2)+'%';
const num = n => n.toLocaleString('en-US');
const result = row => row.inconclusive ? 'Inconclusive' : row.qualified ? 'Meets pilot criteria' : 'Miss';
const dollar = n => n === null ? '' : n.toFixed(7);

function breakdown(t, rates) {
  const a = account([t],rates);
  const b = account([t],{ ...rates, cacheRead: rates.input, cacheWrite: rates.input });
  const reason = t.missing ? 'Missing usage' : t.status !== 'complete' ? 'Incomplete session' :
    !t.saved ? 'No save' : !t.working ? 'Failed independent tests' :
    t.required && !t.before ? 'Missing starting failure' : !t.after ? 'Missing final pass' : 'Verified';
  return { agent:t.agent, arm:t.arm, round:t.repeat, project:t.id.slice(-2), language:t.language,
    requiresBefore:t.required, status:t.status, outcome:reason, working:t.missing ? null : t.working,
    before:t.missing ? null : t.before, after:t.missing ? null : t.after, first:t.first, eventual:t.success,
    calls:a.calls, fresh:a.input, reads:a.cacheRead, writes:a.cacheWrite, output:a.output, tokens:a.tokens,
    tests:t.missing ? null : a.tests, automatic:t.missing ? null : a.automatic,
    hiddenFailures:t.missing ? null : a.hidden, reportsSeen:t.missing ? null : a.received,
    estimated:dollar(a.spend), full:dollar(b.spend), knownEstimated:dollar(a.knownSpend), knownFull:dollar(b.knownSpend) };
}

export function files({ study, attempts, rows }) {
  const trials = attempts.map(t => breakdown(t,study.plan.rates));
  const csv = [Object.keys(trials[0]), ...trials.map(t => Object.values(t))].map(row => row.join(',')).join('\n')+'\n';
  const groups = [];
  const lines = ['# Cost per verified repair after automatic test reports', '',
    '[Study design](README.md) · [Explore the results](https://dattadhebe.github.io/ape/reporter/combined-checks.html) · [All attempts](../../../docs/reporter/combined-checks.csv)', '',
    'Each agent attempted the same six projects twice per setup. Each attempt allowed up to eight calls, including corrections. A verified repair passed all independent tests and the agent received every required project test result. First and eventual passes coincide because there were no second attempts.', '',
    'Prices are estimates in USD. Discounted reads cost 10% of fresh input. Full price treats every input token as fresh. The local model issued no bill. Negative savings mean higher cost per verified repair. A dash means no passes or missing usage. A ≥ sign marks the known minimum when a charge is missing.', '',
    '## Accuracy and spending', '',
    '| Agent | Round | Setup | Verified | Working | Calls | Tokens | Estimated spend | USD per verified | Full price per verified |',
    '|---|---|---|---:|---:|---:|---:|---:|---:|---:|'];
  const views = new Map();
  for (const row of rows) {
    const {agent,filter,repeat,left,right,primary,standard} = row;
    const key = [agent,filter,repeat].join('/');
    if (!views.has(key)) views.set(key,{agent,filter,repeat, arms:{},pairs:[]});
    const view = views.get(key);
    for (const [arm,k] of [[left,'a'],[right,'b']]) {
      const v = primary[k];
      if (view.arms[arm]) continue;
      view.arms[arm] = {...v, full:standard[k].perSuccess, fullSpend:standard[k].spend, knownFull:standard[k].knownSpend};
      if (filter !== 'all') continue;
      groups.push({agent,arm,repeat,v});
      const mark = v.missing ? '≥' : '';
      lines.push('| '+[names[agent],repeat || 'Both',names[arm],v.success+'/'+v.attempts,mark+v.working,mark+v.calls,
        mark+num(v.tokens),mark+price(v.knownSpend),price(v.perSuccess),price(standard[k].perSuccess)].join(' | ')+' |');
    }
    view.pairs.push({ left,right, result:result(row), lost:primary.lost, gained:primary.gained,
      lostWorking:primary.lostWorking, gainedWorking:primary.gainedWorking,
      savings:primary.savings, full:standard.savings });
  }
  if (!attempts.some(t => t.missing)) {
    lines.push('','## Where spending changed', '',
      'Each row covers one six-session block. The first opening call starts cold. Later openings start the other five sessions. Follow-ups include every call after each opening, even for failed repairs. The three costs add to the discounted spend above. Counts describe follow-up calls only.', '',
      '| Agent | Round | Setup | Cold USD | Later openings USD | Follow-ups USD | Calls | Fresh | Cached | Output |',
      '|---|---:|---|---:|---:|---:|---:|---:|---:|---:|');
    for (const {agent,arm,repeat,v} of groups) if (repeat) {
      const sessions = attempts.filter(t => t.agent === agent && t.arm === arm && t.repeat === repeat);
      const segment = calls => account([{ tools:[],calls }], study.plan.rates);
      const cold = segment([sessions[0].calls[0]]);
      const later = segment(sessions.slice(1).map(t => t.calls[0]));
      const more = segment(sessions.flatMap(t => t.calls.slice(1)));
      assert.equal(cold.calls+later.calls+more.calls,v.calls);
      assert.equal(cold.tokens+later.tokens+more.tokens,v.tokens);
      assert.ok(Math.abs(cold.spend+later.spend+more.spend-v.spend) < 1e-12);
      lines.push('| '+[names[agent],repeat,names[arm],price(cold.spend),price(later.spend),price(more.spend),
        more.calls,num(more.input),num(more.cacheRead),num(more.output)].join(' | ')+' |');
    }
  }
  lines.push('','## What reached the agent?', '',
    'Manual checks remain available in all setups. The counts include repeated tests. Failed automatic runs after saves returned only the ordinary save acknowledgment. Test results count as seen only when a later model input includes the matching tool response. Incomplete metering can also hide tool use.', '',
    '| Agent | Setup | Checks | Automatic | Hidden failures | Reports seen | Required starting failure seen | Final pass seen |',
    '|---|---|---:|---:|---:|---:|---:|---:|');
  for (const {agent,arm,repeat,v} of groups) if (!repeat) {
    lines.push('| '+[names[agent],names[arm],v.tests,v.automatic,v.hidden,v.received,
      v.confirmedBefore+'/'+v.required,v.after+'/'+v.attempts].join(' | ')+' |');
  }
  lines.push('','## Paired changes', '',
    'Gains and losses count matched deliveries that changed. The pooled comparison needs both rounds to agree and to keep all matched working and verified repairs. A small effect or an inconclusive estimate cannot justify changing setup.', '');
  for (const [title, filters] of [['All requests',['all']],['Required test timing',['before','final']],
      ['Request language',['en','fr','es']],['Sensitivity to the two English projects',['omit-01','omit-04']]]) {
    lines.push('### '+title,'',
      '| Agent | Projects | Round | Change | Verified before → after | Gained / lost | Working gained / lost | Savings | Full price | Decision |',
      '|---|---|---|---|---:|---:|---:|---:|---:|---|');
    for (const r of rows.filter(t => filters.includes(t.filter))) {
      const {a,b,gained,lost,gainedWorking,lostWorking,savings} = r.primary;
      lines.push('| '+[names[r.agent],names[r.filter],r.repeat || 'Both',names[r.left]+' → '+names[r.right],
        a.first+' → '+b.first+' of '+a.attempts,gained+' / '+lost,gainedWorking+' / '+lostWorking,
        percent(savings),percent(r.standard.savings),result(r)].join(' | ')+' |');
    }
    lines.push('');
  }
  const data = JSON.stringify({views:[...views.values()],trials});
  return {
    'eval/agent/combined-checks/results.md':lines.join('\n'),
    'docs/reporter/combined-checks.csv':csv,
    'docs/reporter/combined-checks-data.js':'window.apeChecks = '+data+';\n',
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.ok([undefined,'--write'].includes(process.argv[2]));
  for (const [name,text] of Object.entries(files(await published()))) {
    const path = new URL('../'+name, import.meta.url);
    if (process.argv[2] === '--write') await writeFile(path,text);
    else assert.equal(await readText(path),text,name);
  }
  console.log('Verified the repair tables, CSV and demo data.');
}
