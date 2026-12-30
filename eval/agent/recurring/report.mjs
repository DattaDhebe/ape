import { isDeepStrictEqual as same } from 'node:util';
import { majority } from '../prefix/report.mjs';
import { score } from '../score.mjs';
import { active, agents, arms, units, checkUsage, protocol, source, workloads } from './protocol.mjs';

const fields = (o, expected) => same(Object.keys(o).sort(), expected.toSorted());
const counters = ['status', 'compact', ...units];
const status = (row, agent) => row.status === 'client' ||
  agent === 'codex' && ['verified', 'metered-exit'].includes(row.status);

export function verify(study, data) {
  if (!fields(data, ['planSha256', 'blocks', 'reviews']) || data.planSha256 !== study.planSha256 ||
      !Array.isArray(data.blocks) || data.blocks.length !== study.blocks.length || !Array.isArray(data.reviews)) {
    throw new Error('Unexpected evidence or protocol.');
  }
  const checks = data.reviews.map(majority);
  const used = new Map();
  for (const [i, block] of data.blocks.entries()) {
    const { agent, arm, repeat, schedule } = study.blocks[i];
    const { warmup, trials } = block;
    if (!fields(block, ['agent', 'arm', 'repeat', 'warmup', 'trials']) ||
        block.agent !== agent || block.arm !== arm || block.repeat !== repeat ||
        !Array.isArray(trials) || trials.length !== schedule.length ||
        !fields(warmup, counters) || warmup.compact !== false ||
        !status(warmup, agent) || warmup.status === 'metered-exit') throw new Error('Unexpected block.');
    checkUsage(warmup, true);
    for (const [j, row] of trials.entries()) {
      const task = schedule[j];
      const reviewed = task.workload === 'writing';
      if (!fields(row, [...counters, 'id', 'first', 'success', ...(reviewed ? ['review'] : [])]) ||
          task.id !== row.id || row.compact !== active(block, task) || !status(row, agent) ||
          row.first !== row.success || typeof row.first !== 'boolean' ||
          row.status === 'metered-exit' && row.first) throw new Error('Invalid trial.');
      checkUsage(row);
      if (reviewed) {
        const id = row.review;
        if (!Number.isSafeInteger(id) || !checks[id] || used.has(id) && used.get(id) !== task.id ||
            row.first !== (checks[id] === '1111' && row.status !== 'metered-exit')) {
          throw new Error('Invalid review.');
        }
        used.set(id, task.id);
      }
    }
  }
  if (used.size !== checks.length) throw new Error('Unmatched review.');
  return data;
}

export async function published() {
  const study = await protocol();
  return { study, data: verify(study, JSON.parse(await source('results.json'))) };
}

export const tokens = r => r.input + r.cacheRead + r.cacheWrite + r.output;
export const charge = (r, rates) => (r.input * rates.input + r.output * rates.output +
  r.cacheRead * rates.cacheRead + r.cacheWrite * rates.cacheWrite) / 1e6 + r.extraCost;
const pairings = [['baseline', 'recurring'], ['baseline', 'installed'], ['installed', 'recurring']];

// Apply setup to the chosen workload at its actual share of projected volume.
// Allocate n/200 of the mean warmup to n observed attempts, including failures.
// Recompute each round from its own setup, never the other round's warmup.
export function view({ study, data }, agent, workload, repeat = 0, language = 'all') {
  const { rates, uses } = study.plan;
  const full = { ...rates, cacheRead: rates.input };
  const tasks = study.items.filter(t => t.workload === workload && (language === 'all' || t.language === language));
  const ids = tasks.map(t => t.id);
  const blocks = data.blocks.filter(b => b.agent === agent && (!repeat || repeat === b.repeat));
  const repeats = repeat ? 1 : study.plan.repeats;
  const cases = [], totals = {};
  const setups = {};
  for (const arm of arms) {
    const runs = blocks.filter(b => b.arm === arm);
    if (runs.length !== repeats) throw new Error('Wrong number of runs.');
    setups[arm] = price => runs.reduce((n, b) => n + charge(b.warmup, price), 0) / runs.length;
    for (const b of runs) {
      for (const trial of b.trials) {
        if (ids.includes(trial.id)) cases.push({ ...trial, arm, repeat: b.repeat });
      }
    }
  }
  const pairs = pairings.map(([left, right]) => {
    const rows = cases.filter(t => t.arm === left || t.arm === right).map(t => ({
      ...t, arm: t.arm === left ? 'baseline' : 'optimized', repeat: repeat ? 1 : t.repeat,
    }));
    const compare = price => score({ ids, repeats, uses, rates: price,
      setup: { baseline: setups[left](price), optimized: setups[right](price) } }, rows);
    const result = compare(rates), list = compare(full);
    for (const [key, arm] of [['baseline', left], ['optimized', right]]) {
      const a = result[key];
      totals[arm] = { ...a, tokens: tokens(a), full: list[key].costPerSuccess,
        changes: cases.filter(t => t.arm === arm && t.compact).length };
    }
    const gained = [], lost = [];
    for (const a of cases.filter(t => t.arm === left)) {
      const b = cases.find(t => t.arm === right && t.id === a.id && t.repeat === a.repeat);
      if (a.first !== b.first) (a.first ? lost : gained).push(a.id + '/' + a.repeat);
    }
    return { left, right, gained, lost, savings: result.savings, full: list.savings,
      accuracyHeld: result.optimized.first >= result.baseline.first };
  });
  return { agent, workload, repeat, language, totals, pairs };
}

export function comparison(input, agent, workload, language = 'all') {
  const [pooled, ...rounds] = [0, 1, 2].map(r => view(input, agent, workload, r, language));
  const decisions = pooled.pairs.map((p, i) => {
    const samples = [p, ...rounds.map(v => v.pairs[i])];
    const assess = target => samples.flatMap(s => [s.savings, s.full].map(v =>
      v === null ? null : s.accuracyHeld && v >= target - 8 * Number.EPSILON));
    const checks = assess(0.30);
    const inconclusive = checks.includes(null) || new Set(checks).size !== 1;
    const meets = checks.every(Boolean);
    const stretch = assess(0.50).every(Boolean);
    return { inconclusive, meets, stretch, label: inconclusive ? 'Inconclusive' :
      !meets ? 'Below target' : stretch ? 'Reached 50%' : 'Reached 30%' };
  });
  return { pooled, rounds, decisions };
}

export function summary(input) {
  return agents.flatMap(agent => workloads.map(workload => comparison(input, agent, workload)));
}
