import { isDeepStrictEqual as same } from 'node:util';
import { wantsObject } from '../../../profiles/installed-json.mjs';
import { validateUsage } from '../delivery/run.mjs';
import { score } from '../score.mjs';

export const units = ['input', 'output', 'cacheRead', 'cacheWrite', 'extraCost'];

function check(condition) {
  if (!condition) throw new Error('Invalid installed comparison.');
}

function fields(value, expected) {
  check(value && typeof value === 'object' && !Array.isArray(value) &&
    same(Object.keys(value).sort(), [...expected].sort()));
}

function validate(study, data) {
  fields(data, ['planSha256', 'blocks', 'reviews']);
  check(data.planSha256 === study.planSha256 && Array.isArray(data.blocks) &&
    data.blocks.length === study.blocks.length && Array.isArray(data.reviews));
  const reviewed = new Map();
  for (const [i, b] of data.blocks.entries()) {
    fields(b, ['agent', 'repeat', 'trials']);
    const { agent, repeat, schedule } = study.blocks[i];
    check(b.agent === agent && b.repeat === repeat && Array.isArray(b.trials) && b.trials.length === schedule.length);
    for (const [j, row] of b.trials.entries()) {
      const task = schedule[j];
      const writing = task.workload === 'writing', extraction = task.workload === 'extraction';
      fields(row, writing ? ['id', 'calls', 'review'] : ['id', 'calls']);
      check(row.id === task.id && Array.isArray(row.calls) && row.calls.length ===
        (extraction && !row.calls[0]?.object ? 2 : 1));
      for (const [n, c] of row.calls.entries()) {
        fields(c, [...units, 'object', 'changed', 'raw', 'delivered']);
        validateUsage(agent, c, n === 0);
        for (const key of ['raw', 'delivered', 'object', 'changed']) check(typeof c[key] === 'boolean');
        if (!extraction) check(!c.object && !c.changed);
        if (c.changed) check(!c.raw && !c.object && wantsObject(task.request));
        else check(c.raw === c.delivered);
        if (extraction && c.raw) check(c.object);
        if (writing) {
          check(Number.isSafeInteger(row.review) && row.review >= 0 && row.review < data.reviews.length);
          const votes = data.reviews[row.review];
          check(Array.isArray(votes) && votes.length === 3 && votes.every(v => typeof v === 'string' && /^[01]{4}$/.test(v)));
          check(c.raw === [0, 1, 2, 3].every(k => votes.filter(v => v[k] === '1').length >= 2));
          if (reviewed.has(row.review)) check(reviewed.get(row.review) === task.id);
          reviewed.set(row.review, task.id);
        }
      }
    }
  }
  check(reviewed.size === data.reviews.length);
}

// Fork the same metered output to two consumers. Each side pays once for
// its initial call and only for retries its own parser would request.
function compare(study, data, agent, workload, retry, rates) {
  const { plan: { uses, repeats } } = study;
  const subset = study.items.filter(t => t.workload === workload);
  const ids = subset.map(t => t.id);
  const rows = [];
  for (const b of data.blocks.filter(b => b.agent === agent)) {
    for (const t of b.trials.filter(t => ids.includes(t.id))) {
      for (const arm of ['baseline', 'optimized']) {
        const raw = arm === 'baseline', key = raw ? 'raw' : 'delivered';
        const [first, second] = t.calls;
        const again = Boolean(retry && second && (raw || !first.changed));
        const last = again ? second : first;
        const cost = Object.fromEntries(units.map(u => [u, first[u] + (again ? second[u] : 0)]));
        rows.push({ arm, id: t.id, repeat: b.repeat, ...cost, first: first[key], success: last[key],
          calls: 1 + Number(again), changed: !raw && last.changed });
      }
    }
  }
  const result = score({ rates, uses, repeats, ids, setup: { baseline: 0, optimized: 0 } }, rows);
  for (const view of [result, ...result.byRepeat]) {
    const trials = rows.filter(row => !view.repeat || view.repeat === row.repeat);
    const wins = new Set(trials.filter(r => r.arm === 'baseline' && r.success).map(r => r.repeat + '/' + r.id));
    view.lost = trials.filter(r => r.arm === 'optimized' && !r.success && wins.has(r.repeat + '/' + r.id)).length;
    for (const arm of ['baseline', 'optimized']) {
      const active = trials.filter(r => r.arm === arm);
      view[arm].calls = active.reduce((n, r) => n + r.calls, 0);
      view[arm].changed = active.filter(r => r.changed).length;
      view[arm].stillWrong = active.filter(r => r.changed && !r.success).length;
    }
  }
  return result;
}

export function verify(study, data) {
  validate(study, data);
  const { rates, agents } = study.plan;
  const results = {}, enabled = {};
  for (const agent of Object.keys(agents)) {
    const views = results[agent] = {};
    for (const [band, prices] of Object.entries({
      observed: rates, full: { ...rates, cacheRead: rates.input, cacheWrite: rates.input },
    })) {
      const workloads = views[band] = {};
      for (const w of ['code', 'extraction', 'classification', 'writing']) {
        workloads[w] = compare(study, data, agent, w, false, prices);
      }
      workloads.retry = compare(study, data, agent, 'extraction', true, prices);
    }
    // Only the one-call launcher may qualify. Retry behavior is evaluated
    // separately and never enabled by the launcher.
    enabled[agent] = !study.selection.controls && !study.selection.other &&
      Object.values(views).every(({ extraction: g, retry }) => g.meetsTarget && !g.inconclusive &&
        g.optimized.changed > 0 && !g.lost && !retry.lost && g.byRepeat.every(r => r.meetsTarget));
  }
  return { results, enabled, selection: study.selection };
}
