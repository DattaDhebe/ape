import assert from 'node:assert/strict';
import { verify } from '../grounded/report.mjs';
import { score } from '../score.mjs';
import { languages, source } from './run.mjs';
import { available, grading } from './matched.mjs';

const arms = ['project', 'english', 'translated'];
const match = { baseline: 'project', counts: 'english', optimized: 'translated' };
const pairs = [['project', 'english'], ['project', 'translated'], ['english', 'translated']];
const count = (rows, test) => rows.filter(test).length;
const round = n => Number(n.toFixed(10));

function totals(rows, rates) {
  const calls = rows.flatMap(t => t.calls);
  const sum = key => calls.reduce((n, c) => n + c[key], 0);
  const missing = count(rows, r => r.status === 'unmetered');
  const tokens = Object.fromEntries(['input', 'cacheRead', 'cacheWrite', 'output'].map(k => [k, sum(k)]));
  const spend = prices =>
    round(Object.entries(tokens).reduce((n, [k, amount]) => n + amount * prices[k], 0) / 1e6 + sum('extraCost'));
  const knownDiscounted = spend(rates);
  const knownFull = spend({ ...rates, cacheRead: rates.input, cacheWrite: rates.input });
  const source = t => t.tools?.some(a => a.source && a.received);
  const checks = rows.flatMap(r => r.tools ?? []).filter(a => a.passes !== undefined);
  return {
    attempts: rows.length, passes: count(rows, t => t.pass), working: count(rows, t => t.executable),
    consulted: count(rows, source), tests: checks.length, seen: count(checks, a => a.received),
    exits: count(rows, t => t.status === 'exit'), limits: count(rows, t => t.status === 'limit'),
    calls: calls.length, missing, ...tokens, tokens: Object.values(tokens).reduce((a, b) => a + b),
    ...(missing ? { knownDiscounted, knownFull } : {}),
    discounted: missing ? null : knownDiscounted, full: missing ? null : knownFull,
  };
}

export const perPass = (arm, price) => arm.passes && arm[price] !== null ? arm[price] / arm.passes : null;
export function saved(a, b, price) {
  const before = perPass(a, price), after = perPass(b, price);
  return before && after !== null ? 1 - after / before : null;
}

// Verify the full evidence with the original three-arm grader before reducing
// it to counts. Pair by task and repeat even if the trial order is reversed.
export function comparisons(study, data) {
  const reference = verify(grading(study), data);
  const result = [];
  const singleRound = study.plan.repeats === 1;
  for (const agent of new Set(study.blocks.map(b => b.agent))) {
    const records = data.blocks.filter(b => b.agent === agent).flatMap(b =>
      b.trials.map(t => ({ ...t, arm: match[b.arm], repeat: b.repeat })));
    const interrupted = records.some(t => t.status === 'unmetered') || (singleRound && agent === 'claude');
    for (const workload of ['all', ...study.plan.workloads]) {
      const ids = study.items.filter(i => workload === 'all' || i.workload === workload).map(t => t.id);
      const rows = (singleRound ? [0, 1] : [0, 1, 2]).map(repeat => {
        const selected = records.filter(t => ids.includes(t.id) && (!repeat || t.repeat === repeat));
        const side = arm => selected.filter(t => t.arm === arm);
        const totalsByArm = Object.fromEntries(arms.map(arm => [arm, totals(side(arm), study.plan.rates)]));
        const contrasts = pairs.map(([from, to], index) => {
          const a = side(from), target = side(to);
          const b = a.map(t => target.find(u => t.id === u.id && t.repeat === u.repeat));
          const lost = count(a, (t, i) => t.pass && !b[i].pass);
          const gained = count(a, (t, i) => !t.pass && b[i].pass);
          const lostWorking = count(a, (t, i) => t.executable && !b[i].executable);
          const left = totalsByArm[from], right = totalsByArm[to];
          const change = key => saved(left, right, key);
          const qualifies = threshold => !singleRound && !interrupted && !lost && !lostWorking &&
            ['discounted', 'full'].every(k => (change(k) ?? -Infinity) >= threshold - 1e-12);
          if (!reference.results.observed[agent][workload]) {
            const trials = [a, b].flatMap((side, i) => side.map(t => ({
              id: t.id, arm: i ? 'optimized' : 'baseline', repeat: repeat ? 1 : t.repeat,
              first: !!t.pass, success: !!t.pass, ...Object.fromEntries(
                ['input', 'output', 'cacheRead', 'cacheWrite', 'extraCost'].map(k =>
                  [k, t.calls.reduce((n, call) => n + call[k], 0)])),
            })));
            const rates = study.plan.rates;
            for (const key of ['discounted', 'full']) {
              const check = score({ ids, repeats: repeat ? 1 : study.plan.repeats, uses: study.plan.uses,
                rates: key === 'full' ? { ...rates, cacheRead: rates.input, cacheWrite: rates.input } : rates,
                setup: { baseline: 0, optimized: 0 } }, trials);
              assert.deepEqual([left.passes, right.passes], [check.baseline.first, check.optimized.first]);
              if (!left.missing && !right.missing) {
                if (check.savings === null) assert.equal(change(key), null);
                else assert.ok(Math.abs(check.savings - change(key)) < 1e-9);
              }
            }
          } else {
            const check = [reference.guide, reference, reference.change][index];
            for (const [key, rate] of [['discounted', 'observed'], ['full', 'cold']]) {
              const group = check.results[rate][agent][workload];
              const row = repeat ? group.byRepeat.find(r => r.repeat === repeat) : group;
              assert.deepEqual([row.lost, row.gained], [lost, gained]);
              for (const [arm, ref] of [[left, row.baseline], [right, row.optimized]]) {
                assert.deepEqual([arm.passes, arm.working, arm.calls], [ref.first, ref.executable, ref.calls]);
              }
              if (row.savings === null || change(key) === null) assert.equal(row.savings, change(key));
              else assert.ok(Math.abs(row.savings - change(key)) < 1e-9);
            }
          }
          return { from, to, lost, gained, lostWorking, threshold: qualifies(0.3), stretch: qualifies(0.5) };
        });
        return { language: study.locale, agent, workload, repeat, interrupted, singleRound, ...totalsByArm, contrasts };
      });
      for (const [index, pair] of rows[0].contrasts.entries()) {
        for (const flag of ['threshold', 'stretch']) pair[flag] = rows.every(r => r.contrasts[index][flag]);
      }
      result.push(...rows);
    }
    // A single repeat describes that slice. Decide using both repeats and
    // their pool. An overall decision also requires every workload to qualify.
    const client = result.filter(row => row.agent === agent);
    const pooled = client.filter(row => !row.repeat);
    for (const row of client) {
      const relevant = pooled.filter(r => row.workload === 'all' || row.workload === r.workload);
      for (const [i, pair] of row.contrasts.entries()) {
        pair.target = relevant.every(r => r.contrasts[i].threshold);
        pair.stretchTarget = relevant.every(r => r.contrasts[i].stretch);
      }
    }
  }
  return result;
}

export async function build(data) {
  assert.deepEqual(Object.keys(data), languages);
  const rows = [];
  for (const locale of languages) rows.push(...comparisons(await available(locale), data[locale]));
  return { guides: { en: (await source('../../../profiles/coding.md')).trim(),
    ...JSON.parse(await source('../../../profiles/languages.json')) }, rows };
}

export function csv(rows) {
  const all = [];
  for (const r of rows.filter(r => !r.singleRound || r.repeat)) for (const c of r.contrasts) for (const price of ['discounted', 'full']) {
    const a = r[c.from], b = r[c.to];
    const row = { agent: r.agent, language: r.language, workload: r.workload, repeat: r.repeat || 'both',
      from: c.from, to: c.to, price };
    for (const [name, t] of [['before', a], ['after', b]]) {
      const { discounted, full, knownDiscounted, knownFull, ...stats } = t;
      const per = perPass(t, price);
      const known = t[price] ?? (price === 'full' ? knownFull : knownDiscounted);
      const priceFields = { ...stats, first_pass_pct: round(100 * t.passes / t.attempts),
        eventual_passes: t.passes, known_usd: known, estimated_usd: t[price] ?? '',
        per_success_usd: per === null ? '' : round(per) };
      for (const [key, v] of Object.entries(priceFields)) row[key + '_' + name] = v;
    }
    const saving = saved(a, b, price);
    all.push({ ...row, lost: c.lost, gained: c.gained, lost_working: c.lostWorking,
      interrupted: Number(r.interrupted), single_round: Number(r.singleRound),
      per_success_savings_pct: saving === null ? '' : round(100 * saving),
      target: Number(c.target), stretch: Number(c.stretchTarget) });
  }
  const columns = Object.keys(all[0]);
  const lines = [columns, ...all.map(Object.values)];
  for (const line of lines) {
    assert.equal(line.length, columns.length);
    assert.ok(line.every(x => Number.isFinite(x) || typeof x === 'string' && /^[A-Za-z_]*$/.test(x)));
  }
  return lines.map(r => r.join(',')).join('\n') + '\n';
}

export function table(rows) {
  const lines = ['| Client | Requests | Project only | English guide | Translated guide |',
    '|---|---|---:|---:|---:|'];
  for (const { agent, language, ...row } of rows.filter(r => !r.repeat && r.workload === 'all')) {
    const cells = arms.map(key => {
      const a = row[key], p = perPass(a, 'discounted');
      return a.passes + '/' + a.attempts + ' · ' + (a.missing ? '≥' : '') + a.tokens.toLocaleString('en-US') +
        ' · ' + (p === null ? '—' : '$' + p.toFixed(5));
    });
    lines.push('| ' + [agent === 'codex' ? 'Codex' : 'Claude Code',
      { es: 'Spanish', hi: 'Hindi', ja: 'Japanese' }[language], ...cells].join(' | ') + ' |');
  }
  return lines.join('\n');
}
