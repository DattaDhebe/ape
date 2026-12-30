import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { readText } from '../eval/run.mjs';
import { account, published } from '../eval/agent/combined-checks/report.mjs';

const names = { codex: 'Codex', claude: 'Claude Code', baseline: 'Manual', save: 'On save', observed: 'After failure', pair: 'Two examples', both: 'Read + save',
  all: 'All', en: 'English', es: 'Spanish', fr: 'French', before: 'Before and after', final: 'Final only',
  'omit-01': 'Without 01', 'omit-04': 'Without 04' };
const price = v => v === null ? '—' : '$'+v.toFixed(7);
const percent = v => v === null ? '—' : (100*v).toFixed(2)+'%';
const num = n => n.toLocaleString('en-US');
function result(row) {
  if (row.inconclusive) return 'Inconclusive';
  if (!row.qualified) return 'Miss';
  return row.right === 'pair' && row.repeat ? 'Meets this round only' : 'Meets pilot criteria';
}
const dollar = n => n === null ? '' : n.toFixed(7);

// Price only the baseline calls strictly after a save that could have returned
// a test result. The model call issuing the write has already been paid for.
export function afterSaveShare(rows, rates) {
  assert.ok(rows.length && rows.every(t => t.arm === 'baseline'));
  if (rows.some(t => t.missing)) return null;
  const later = rows.map(t => {
    const save = t.before && t.tools.find(a => a.tool === 'write_file' && a.ok);
    return { tools:[], calls:save ? t.calls.slice(save.at) : [] };
  });
  const full = { ...rates, cacheRead:rates.input, cacheWrite:rates.input };
  const part = account(later,rates);
  const share = (cost,price) => {
    const total = account(rows,price).spend;
    return total ? cost / total : null;
  };
  return { calls:part.calls, tokens:part.tokens, discount:share(part.spend,rates),
    full:share(account(later,full).spend,full) };
}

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
  const observed = attempts.some(t => t.arm === 'observed');
  const pair = attempts.some(t => t.arm === 'pair');
  const slug = pair ? 'public-pair' : observed ? 'observed-failure' : 'combined-checks';
  const projects = study.items.length;
  const trials = attempts.map(t => {
    const values = breakdown(t,study.plan.rates);
    if (observed) Object.assign(values, {
      enabled:t.missing ? null : t.enabled, sawAutomaticPass:t.missing ? null : t.shown,
      groupedVerified:t.missing ? null : t.grouped,
    });
    if (pair) Object.assign(values, {
      authorized:t.authorized, pairAt:t.pairAt, pairedCalls:t.missing ? null : t.pairedCalls,
      beforeWrite:t.missing ? null : t.beforeWrite, missingUsage:t.missing,
    });
    return values;
  });
  const csv = [Object.keys(trials[0]), ...trials.map(t => Object.values(t))].map(row => row.join(',')).join('\n')+'\n';
  const groups = [];
  const lines = [pair ? '# Two public examples on the first source read' :
    observed ? '# Testing saves after the agent sees a failure' : '# Cost per verified repair after automatic test reports', '',
    '[Study design](README.md) · [Explore the results](https://dattadhebe.github.io/ape/reporter/'+slug+'.html) · [All attempts](../../../docs/reporter/'+slug+'.csv)', '',
    'Each agent attempted the same '+(observed || pair ? projects : 'six')+' projects twice per setup. Each attempt allowed up to eight calls, including corrections. A verified repair passed all independent tests and the agent received every required project test result. First and eventual passes coincide because there were no second attempts.', '',
    'Prices are estimates in USD. Discounted reads cost 10% of fresh input. Full price treats every input token as fresh. The local model issued no bill. Negative savings mean higher cost per verified repair. A dash means no passes or missing usage. A ≥ sign marks the known minimum when a charge is missing.', '',
    '## Accuracy and spending', '',
    '| Agent | Round | Setup | Verified | Working | Calls | Tokens | Estimated spend | USD per verified | Full price per verified |',
    '|---|---|---|---:|---:|---:|---:|---:|---:|---:|'];
  if (pair && attempts.some(t => t.missing)) {
    lines.splice(lines.indexOf('## Accuracy and spending'),0,
      '**Incomplete usage.** An interrupted session counts as a failure. Affected rounds and combined savings remain inconclusive for every filter, even if the individual projects selected have complete prices. See the [stopped collection and follow-up](continuation.md).','');
  }
  const views = new Map();
  for (const row of rows) {
    const {agent,filter,repeat,left,right,primary,standard} = row;
    const key = [agent,filter,repeat].join('/');
    if (!views.has(key)) views.set(key,{agent,filter,repeat, arms:{},pairs:[]});
    const view = views.get(key);
    if (pair) view.interrupted = row.interrupted;
    for (const [arm,k] of [[left,'a'],[right,'b']]) {
      const v = primary[k];
      if (view.arms[arm]) continue;
      view.arms[arm] = {...v, full:standard[k].perSuccess, fullSpend:standard[k].spend, knownFull:standard[k].knownSpend};
      if (observed || pair) Object.assign(view.arms[arm], row.arms[arm]);
      if (filter !== 'all') continue;
      groups.push({agent,arm,repeat,v, receipts:row.arms?.[arm]});
      const mark = v.missing ? '≥' : '';
      lines.push('| '+[names[agent],repeat || 'Both',names[arm],v.success+'/'+v.attempts,mark+v.working,mark+v.calls,
        mark+num(v.tokens),mark+price(v.knownSpend),price(v.perSuccess),price(standard[k].perSuccess)].join(' | ')+' |');
    }
    view.pairs.push({ left,right, result:result(row), lost:primary.lost, gained:primary.gained,
      lostWorking:primary.lostWorking, gainedWorking:primary.gainedWorking,
      savings:primary.savings, full:standard.savings });
  }
  if (pair || !attempts.some(t => t.missing)) {
    lines.push('','## Where spending changed', '',
      'Each row covers one '+(observed || pair ? projects : 'six')+'-session block. The first opening call starts cold. Later openings start the other '+(observed || pair ? projects-1 : 'five')+' sessions. Follow-ups include every call after each opening, even for failed repairs. The three costs add to the discounted spend above. Counts describe follow-up calls only.', '',
      '| Agent | Round | Setup | Cold USD | Later openings USD | Follow-ups USD | Calls | Fresh | Cached | Output |',
      '|---|---:|---|---:|---:|---:|---:|---:|---:|---:|');
    for (const {agent,arm,repeat,v} of groups) if (repeat) {
      if (v.missing) {
        lines.push('| '+[names[agent],repeat,names[arm],...Array(7).fill('—')].join(' | ')+' |');
        continue;
      }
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
    pair ? 'Both setups require manual testing. Public examples provide expected behavior only. A test report counts when the next metered model input contains the matching response. Missing usage also leaves the counts of tools and attachments incomplete.' :
    'Manual checks remain available in all setups. The counts include repeated tests. Failed automatic runs after saves returned only the ordinary save acknowledgment. Test results count as seen only when a later model input includes the matching tool response. Incomplete metering can also hide tool use.', '',
    '| Agent | Setup | Checks | Automatic | Hidden failures | Reports seen | Required starting failure seen | Final pass seen |',
    '|---|---|---:|---:|---:|---:|---:|---:|');
  for (const {agent,arm,repeat,v} of groups) if (!repeat) {
    const mark = v.missing ? '≥' : '';
    lines.push('| '+[names[agent],names[arm],mark+v.tests,v.automatic,v.hidden,mark+v.received,
      mark+v.confirmedBefore+'/'+v.required,mark+v.after+'/'+v.attempts].join(' | ')+' |');
  }
  if (pair) {
    lines.push('','## When did examples reach the model?', '',
      'Authorization is a project property that is identical for both setups. Only the experimental setup can show examples. The model must read the entire target before requesting tests or writing. The count of model inputs includes all later calls carrying the original examples. Their full token cost is already part of each attempt.', '',
      '| Agent | Round | Setup | Authorized | Saw examples | Saw before a write | Model inputs with examples | Verified |',
      '|---|---|---|---:|---:|---:|---:|---:|');
    for (const {agent,arm,repeat,v,receipts:r} of groups) {
      const mark = arm === 'pair' && v.missing ? '≥' : '';
      lines.push('| '+[names[agent],repeat || 'Both',names[arm],r.authorized,mark+v.shown,
        mark+r.beforeWrite,mark+r.pairedCalls,v.first+'/'+v.attempts].join(' | ')+' |');
    }
    lines.push('','## Did the outcome change when examples were absent?', '',
      'This additional breakdown groups attempts by what the experimental setup delivered. It cannot isolate the effect of showing examples. A difference on an unchanged input can reflect variation in earlier tool choices. Missing usage counts as a failed attempt.', '',
      '| Agent | Examples | Matched tasks and rounds | Verified manual → experimental | Gained | Lost | Missing usage in either setup |',
      '|---|---|---:|---:|---:|---:|---:|');
    for (const agent of ['codex','claude']) for (const state of ['Seen','Absent','Unknown']) {
      const subset = attempts.filter(t => t.agent === agent && t.arm === 'pair' &&
        (t.missing ? 'Unknown' : t.shown ? 'Seen' : 'Absent') === state);
      if (!subset.length) continue;
      const matches = subset.map(b => [attempts.find(a =>
        a.agent === b.agent && a.id === b.id && a.repeat === b.repeat && a.arm === 'baseline'),b]);
      const count = test => matches.filter(([a,b]) => test(a,b)).length;
      lines.push('| '+[names[agent],state,matches.length,count(a => a.first)+' → '+count((a,b) => b.first),
        count((a,b) => !a.first && b.first),count((a,b) => a.first && !b.first),
        count((a,b) => a.missing || b.missing)].join(' | ')+' |');
    }
    lines.push('','## How often did the same setup change outcomes?', '',
      'Each row compares the same twelve projects across rounds within one setup. Round two reversed the order, so cache histories can differ. Missing usage counts as failure and is also flagged separately. Repeated requests measure variation and do not constitute a retry within a session.', '',
      '| Agent | Setup | Verified twice | First round only | Second round only | Neither | Missing usage in either round |',
      '|---|---|---:|---:|---:|---:|---:|');
    for (const {agent,arm,repeat} of groups) if (!repeat) {
      const selected = attempts.filter(t => t.agent === agent && t.arm === arm);
      const matches = selected.filter(t => t.repeat === 1).map(x => [x,selected.find(y => y.id === x.id && y.repeat === 2)]);
      const count = test => matches.filter(([a,b]) => test(a,b)).length;
      assert.equal(matches.length,projects);
      lines.push('| '+[names[agent],names[arm],count((a,b) => a.first && b.first),
        count((a,b) => a.first && !b.first),count((a,b) => !a.first && b.first),
        count((a,b) => !a.first && !b.first),count((a,b) => a.missing || b.missing)].join(' | ')+' |');
    }
  }
  if (observed || pair) {
    lines.push('','## Why did deliveries fail?', '',
      'Each attempt appears once. Missing usage takes priority, then an unfinished session, no save, a failed independent check and finally missing test reports. The CSV retains separate working and report flags.', '',
      '| Agent | Setup | Missing usage | Incomplete | No save | Failed independent tests | Missing initial failure | Missing final pass | Verified |',
      '|---|---|---:|---:|---:|---:|---:|---:|---:|');
    for (const {agent,arm,repeat,v} of groups) if (!repeat) {
      const selected = trials.filter(t => t.agent === agent && t.arm === arm);
      const counts = ['Missing usage','Incomplete session','No save','Failed independent tests',
        'Missing starting failure','Missing final pass','Verified'].map(label => selected.filter(t => t.outcome === label).length);
      assert.equal(counts.reduce((a,b) => a+b),v.attempts);
      lines.push('| '+[names[agent],names[arm],...counts].join(' | ')+' |');
    }
  }
  if (observed) {
    lines.push('','## Did the agent see a result in time?', '',
      'Eligible sessions had a confirmed failure before the first write request. Only the experimental setup can enable automatic tests. The host can accept zero, one or multiple saves. The last column counts reports credited only by the earlier method of grouping identical results across turns. It does not affect the main score.', '',
      'The two scores use the same attempts and costs. Only the method for matching tool results changes. The grouped score is a sensitivity check. See the [receipt rules](README.md#counting-a-verified-repair).', '',
      '| Agent | Round | Setup | Eligible | Enabled | Saw automatic pass | Verified | Grouped score | Changed grades | Reports only grouped |',
      '|---|---|---|---:|---:|---:|---:|---:|---:|---:|');
    for (const {agent,arm,repeat,v,receipts:r} of groups) {
      lines.push('| '+[names[agent],repeat || 'Both',names[arm],v.before,r.enabled,v.shown,
        v.first,r.grouped,r.revisions,r.absent].join(' | ')+' |');
    }
    if (attempts.some(t => t.missing)) lines.push('','Missing usage also leaves tool and receipt counts incomplete.');
    lines.push('','## How much spending came after the first eligible save?', '',
      'This additional analysis uses only recorded manual sessions. It counts all calls after the first successful save where the agent had seen the starting failure before its first write request. It excludes the call issuing the save and gives zero credit for sessions without an eligible save.', '',
      'The percentages are shares of total baseline spend. They bound what removing these later calls alone could save if earlier calls, prices, cache reuse and success counts stayed fixed. Some later calls were essential for correctness. This calculation does not affect the study decision.', '',
      '| Agent | Round | Later calls | Later tokens | Spend share with discounted reads | Spend share at full price |',
      '|---|---|---:|---:|---:|---:|');
    for (const {agent,arm,repeat} of groups) if (arm === 'baseline') {
      const rows = attempts.filter(t => t.agent === agent && t.arm === arm && (!repeat || t.repeat === repeat));
      const s = afterSaveShare(rows,study.plan.rates);
      lines.push('| '+[names[agent],repeat || 'Both',s?.calls ?? '—',s ? num(s.tokens) : '—',
        percent(s?.discount ?? null),percent(s?.full ?? null)].join(' | ')+' |');
    }
  }
  lines.push('','## Paired changes', '',
    'Gains and losses count matched deliveries that changed. The pooled comparison needs both rounds to agree and to keep all matched working and verified repairs. A small effect or an inconclusive estimate cannot justify changing setup.', '');
  for (const [title, filters] of [['All requests',['all']],['Required test timing',['before','final']],
      ['Request language',['en','fr','es']],['Sensitivity to the two English projects',['omit-01','omit-04']]]) {
    if ((observed || pair) && filters.includes('omit-01')) continue;
    lines.push('### '+title,'',
      '| Agent | Projects | Round | Change | Verified before → after | Gained / lost | Working gained / lost | Savings | Full price | Decision |',
      '|---|---|---|---|---:|---:|---:|---:|---:|---|');
    for (const r of rows.filter(t => filters.includes(t.filter))) {
      const {a,b,gained,lost,gainedWorking,lostWorking,savings} = r.primary;
      const working = pair && (a.missing || b.missing) ? 'Unknown' : gainedWorking+' / '+lostWorking;
      lines.push('| '+[names[r.agent],names[r.filter],r.repeat || 'Both',names[r.left]+' → '+names[r.right],
        a.first+' → '+b.first+' of '+a.attempts,gained+' / '+lost,working,
        percent(savings),percent(r.standard.savings),result(r)].join(' | ')+' |');
    }
    lines.push('');
  }
  const data = JSON.stringify({views:[...views.values()],trials});
  return {
    ['eval/agent/'+slug+'/results.md']:lines.join('\n'),
    ['docs/reporter/'+slug+'.csv']:csv,
    ['docs/reporter/'+slug+'-data.js']:'window.apeChecks = '+data+';\n',
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const observed = args[0] === '--observed-failure';
  const pair = args[0] === '--public-pair';
  if (observed || pair) args.shift();
  assert.ok(!args.length || (args.length === 1 && args[0] === '--write'));
  const load = pair ? (await import('../eval/agent/public-pair/report.mjs')).published :
    observed ? (await import('../eval/agent/observed-failure/report.mjs')).published : published;
  for (const [name,text] of Object.entries(files(await load(observed ? 'holdout' : undefined)))) {
    const path = new URL('../'+name, import.meta.url);
    if (args[0] === '--write') await writeFile(path,text);
    else assert.equal(await readText(path),text,name);
  }
  console.log('Verified the repair tables, CSV and demo data.');
}
