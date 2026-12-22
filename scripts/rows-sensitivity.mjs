import { pathToFileURL } from 'node:url';
import { protocol, source } from '../eval/agent/rows/run.mjs';
import { verify } from '../eval/agent/rows/report.mjs';

const formats = { pretty: ['01', '03'], minified: ['02'], nested: ['04'] };
const map = (keys, fn) => Object.fromEntries(keys.map(key => [key, fn(key)]));

// Workloads are scored independently. Drop the same project number from
// each workload in both arms and repeats. Keep all charges for retained
// attempts, including failures, and preserve shared writing votes.
function omit(study, data, number) {
  const keep = t => !t.id.endsWith('-' + number);
  const subset = { ...study, items: study.items.filter(keep),
    blocks: study.blocks.map(b => ({ ...b, schedule: b.schedule.filter(keep) })) };
  const reviews = [], index = new Map();
  const blocks = data.blocks.map(b => ({ ...b, trials: b.trials.filter(keep).map(t => {
    if (t.review === undefined) return t;
    if (!index.has(t.review)) {
      index.set(t.review, reviews.length);
      reviews.push(data.reviews[t.review]);
    }
    return { ...t, review: index.get(t.review) };
  }) }));
  return verify(subset, { blocks, reviews }).results;
}

function describe(group, interrupted) {
  function view(row) {
    const { baseline: a, optimized: b } = row;
    const declines = ['flat', 'nested'].filter(k => b.split[k].first < a.split[k].first);
    if (b.first < a.first) declines.push('overall');
    if (b.executable < a.executable) declines.push('executable');
    return {
      baseline: interrupted ? null : a.costPerSuccess, optimized: interrupted ? null : b.costPerSuccess,
      savings: interrupted ? null : row.savings, declines,
      meetsTarget: !interrupted && row.meetsTarget, inconclusive: interrupted || row.inconclusive,
    };
  }
  return { ...view(group), byRepeat: group.byRepeat.map(view) };
}

export function sensitivity(study, data) {
  verify(study, data);
  const omissions = {}, totals = {};
  const reduced = map(['01', '02', '03', '04'], number => omit(study, data, number));
  for (const agent of Object.keys(study.plan.agents)) {
    const rows = data.blocks.filter(b => b.agent === agent)
      .flatMap(b => b.trials.map(t => ({ ...t, arm: b.arm })));
    // Omitting a failed project cannot undo its effect on cache history.
    const interrupted = rows.some(t => t.status === 'unmetered');
    omissions[agent] = {};
    totals[agent] = {};
    for (const name of study.plan.workloads) {
      const prefix = 'rows-' + name + '-';
      omissions[agent][name] = Object.entries(reduced).map(([number, { observed, cold }]) => ({
        omitted: prefix + number,
        observed: describe(observed[agent][name], interrupted),
        cold: describe(cold[agent][name], interrupted),
      }));
      totals[agent][name] = map(Object.keys(formats), format => {
        const ids = formats[format].map(number => prefix + number);
        return map(['baseline', 'optimized'], arm => {
          const trials = rows.filter(t => t.arm === arm && ids.includes(t.id));
          const initialInput = trials.some(t => !t.calls.length) ? null :
            trials.reduce((n, { calls: [c] }) => n + c.input + c.cacheRead + c.cacheWrite, 0);
          return { attempts: trials.length, first: trials.filter(t => t.pass).length, initialInput };
        });
      });
    }
  }
  return { formats: totals, omissions };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = sensitivity(await protocol(), JSON.parse(await source('evidence.json')));
  const count = t => t.first + '/' + t.attempts + ' passed, ' + (t.initialInput ?? 'unknown') + ' initial tokens';
  const money = n => n === null ? 'undefined' : '$' + n.toFixed(6);
  const show = r => money(r.baseline) + ' -> ' + money(r.optimized) + ', ' +
    (r.savings === null ? 'undefined' : (100 * r.savings).toFixed(1) + '%') +
    (r.inconclusive ? ' inconclusive' : r.meetsTarget ? ' meets criteria' : ' misses criteria');
  console.log('Estimated cost per success and savings after dropping one project per workload.');
  for (const [agent, groups] of Object.entries(report.omissions)) for (const [name, group] of Object.entries(groups)) {
    console.log(agent, name);
    for (const [kind, subset] of Object.entries(report.formats[agent][name])) {
      console.log(' ', kind, count(subset.baseline), '->', count(subset.optimized));
    }
    for (const { omitted, observed, cold } of group) {
      const losses = observed.byRepeat.map(r => r.declines.join('/') || 'none');
      console.log('  omit', omitted, 'discounted', show(observed), 'full', show(cold), 'declines by repeat', ...losses);
    }
  }
}
