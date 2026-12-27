import { pathToFileURL } from 'node:url';
import { published } from './evidence.mjs';
import { savings } from './report.mjs';

const clients = { codex: 'Codex', claude: 'Claude Code' };
const names = { all: 'All tasks', code: 'Repairs', extraction: 'Extraction', classification: 'Classification',
  writing: 'Writing', brief: 'Test result only', explanation: 'Explanation required',
  en: 'English', es: 'Spanish', fr: 'French' };

const amount = n => n === null ? 'Unknown' : '$' + n.toLocaleString('en-US', { minimumFractionDigits: 6, maximumFractionDigits: 6 });
const number = n => n.toLocaleString('en-US');
const cost = (arm, key) => arm.passes && arm[key] !== null ? arm[key] / arm.passes : null;
const per = (arm, key) => arm.passes ? amount(cost(arm, key)) : 'No passes';
const delta = fraction => fraction === null ? 'Undefined' : (100 * fraction).toFixed(1) + '%';
const pair = (r, fn) => fn(r.baseline) + ' → ' + fn(r.optimized);
const passes = x => x.passes + '/' + x.attempts;

export function summary(results, group = 'all') {
  const lines = [
    '| Before → after | Correct first try | Tokens | Estimated spend | Cost per success | Savings per success |',
    '|---|---:|---:|---:|---:|---:|',
  ];
  for (const r of results.filter(t => t.group === group && !t.repeat)) {
    lines.push('| ' + [clients[r.agent], pair(r, passes), pair(r, t => number(t.tokens)), pair(r, t => amount(t.cost)),
      pair(r, t => per(t, 'cost')), delta(savings(r, 'cost'))].join(' | ') + ' |');
  }
  return lines.join('\n');
}

export function breakdown(results) {
  const lines = [];
  for (const [agent, title] of Object.entries(clients)) {
    const client = results.filter(r => r.agent === agent);
    lines.push('### ' + title, '',
      '| Both rounds | Correct first try | Gained / lost | Tokens | Local replies | Savings with cache rates | Full price | 30% goal |',
      '|---|---:|---:|---:|---:|---:|---:|---|');
    for (const r of client.filter(t => !t.repeat)) {
      const gains = r.gained + ' / ' + r.lost;
      lines.push('| ' + [names[r.group], pair(r, passes), gains, pair(r, t => number(t.tokens)),
        r.optimized.finishes, delta(savings(r, 'cost')), delta(savings(r, 'full')),
        r.threshold ? 'Met' : 'Unproven'].join(' | ') + ' |');
    }
    lines.push('', '| Run | Correct first try | Working files | Calls | Tokens | Spend | Cost per success |',
      '|---|---:|---:|---:|---:|---:|---:|');
    for (const r of client.filter(t => t.repeat && ['all', 'code'].includes(t.group))) {
      lines.push('| ' + [names[r.group] + ' · ' + r.repeat, pair(r, passes), pair(r, t => t.working),
        pair(r, t => t.calls), pair(r, t => number(t.tokens)), pair(r, t => amount(t.cost)),
        pair(r, t => per(t, 'cost'))].join(' | ') + ' |');
    }
    lines.push('');
  }
  return lines.join('\n').trimEnd();
}

export function csv(results) {
  const keys = Object.keys(results[0].baseline);
  const header = ['client', 'group', 'round', 'setup', ...keys, 'pricePerSuccess', 'fullPerSuccess', 'gained',
    'lost', 'gainedFixes', 'lostFixes', 'savingsFraction', 'fullSavingsFraction', 'interrupted', 'unsafe', 'threshold', 'stretch'];
  const records = [header.join(',')];
  for (const r of results) for (const setup of ['baseline', 'optimized']) {
    const arm = r[setup];
    records.push([r.agent, r.group, r.repeat || 'both', setup, ...keys.map(k => arm[k]), cost(arm, 'cost'),
      cost(arm, 'full'), r.gained, r.lost, r.gainedFixes, r.lostFixes, savings(r, 'cost'), savings(r, 'full'),
      r.interrupted, r.unsafe, r.threshold, r.stretch].join(','));
  }
  return records.join('\n') + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { results } = await published();
  if (process.argv[2] === 'markdown') console.log(summary(results) + '\n\n' + breakdown(results));
  else process.stdout.write(csv(results));
}
