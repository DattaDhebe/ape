// Read only a completed TokenTrial v0.3 summary. No transcript, network
// access, agent launch, or tool installation is needed.
import { pathToFileURL } from 'node:url';
import { oneObject } from '../../profiles/installed-json.mjs';

const parts = ['input','cache_read','cache_write_5m','cache_write_1h','output'];
const control = new Set(['baseline','noop','noop-hook','headroom-passthrough']);
const sum = values => values.reduce((a,b) => a+b,0);
const validNumber = n => Number.isFinite(n) && n >= 0;
const id = s => typeof s === 'string' && /^[a-z0-9][a-z0-9_.-]{0,95}$/i.test(s);
function requireData(condition) {
  if (!condition) throw Error('Use a complete, balanced TokenTrial v0.3 summary with matching totals.');
}
function same(a,b) {
  requireData(Number.isFinite(a) && Number.isFinite(b) &&
    Math.abs(a-b) <= 1e-10 * Math.max(1,Math.abs(a),Math.abs(b)));
}
function members(object, keys) {
  requireData(object && typeof object === 'object' && !Array.isArray(object) &&
    Object.keys(object).length === keys.length && keys.every(k => Object.hasOwn(object,k)));
}
function measure(arm, ids, repeats) {
  const runs = repeats * ids.length;
  requireData(arm.runs === runs && validNumber(arm.mean_cost_per_run) && validNumber(arm.mean_turns));
  members(arm.solved_by_task, ids);
  const scores = Object.values(arm.solved_by_task);
  requireData(scores.every(n => Number.isSafeInteger(n) && n >= 0 && n <= repeats));
  const solved = sum(scores);
  requireData(arm.solved === solved);
  same(arm.solve_rate, solved/runs);
  members(arm.mean_cost_by_type, parts);
  members(arm.mean_tokens_by_type, parts);
  const counts = parts.map(k => {
    const exact = arm.mean_tokens_by_type[k] * runs;
    requireData(validNumber(arm.mean_cost_by_type[k]) && validNumber(arm.mean_tokens_by_type[k]) &&
      Number.isSafeInteger(Math.round(exact)) && Math.abs(exact - Math.round(exact)) < 1e-5);
    return Math.round(exact);
  });
  same(sum(Object.values(arm.mean_cost_by_type)), arm.mean_cost_per_run);
  // Aggregates already include background calls. Never add them twice.
  const spend = arm.mean_cost_per_run * runs;
  const tokens = sum(counts);
  requireData(Number.isFinite(spend) && Number.isSafeInteger(tokens));
  const perSuccess = solved ? spend/solved : null;
  if (solved) same(arm.cost_per_solved, perSuccess);
  else requireData(arm.cost_per_solved === null);
  if (Object.hasOwn(arm, 'mean_background_cost') || Object.hasOwn(arm, 'main_model_cost_per_solved')) {
    const background = arm.mean_background_cost;
    requireData(validNumber(background) && background <= arm.mean_cost_per_run);
    if (Object.hasOwn(arm, 'main_model_cost_per_solved')) {
      if (solved) same(arm.main_model_cost_per_solved, (arm.mean_cost_per_run - background)*runs/solved);
      else requireData(arm.main_model_cost_per_solved === null);
    }
  }
  return { runs, solved, spend, perSuccess, tokens, meanTurns:arm.mean_turns };
}

export function compareSummary(text) {
  requireData(oneObject(text));
  const { complete, manifest, arms, n_records } = JSON.parse(text);
  const { model, arms:names, task_ids:ids, repeats } = manifest ?? {};
  requireData(complete === true && id(model) && Array.isArray(names) && names.every(id) &&
    new Set(names).size === names.length && names.includes('baseline') &&
    Array.isArray(ids) && ids.length && ids.every(id) && new Set(ids).size === ids.length &&
    Number.isSafeInteger(repeats) && repeats >= 1 && Number.isSafeInteger(n_records) &&
    n_records === names.length * repeats * ids.length);
  members(arms,names);
  const totals = new Map(names.map(k => [k,measure(arms[k],ids,repeats)]));
  const comparisons = names.filter(k => !control.has(k)).map(k => {
    const arm = arms[k];
    requireData(arm.matched_control != null || arm.vs_matched_control == null);
    const reference = arm.matched_control ?? 'baseline';
    requireData(control.has(reference) && totals.has(reference));
    const a = totals.get(reference), b = totals.get(k);
    const savings = a.perSuccess && b.perSuccess !== null ? 1 - b.perSuccess/a.perSuccess : null;
    const sample = arm.matched_control == null ? arm.vs_baseline : arm.vs_matched_control;
    let interval = null;
    if (savings !== null && sample != null) {
      same(sample.point, -savings);
      requireData(Array.isArray(sample.ci95) && sample.ci95.length === 2 &&
        sample.ci95.every(v => Number.isFinite(v) && v >= -1) && sample.ci95[0] <= sample.ci95[1]);
      // TokenTrial expresses increases in cost. APE expresses savings.
      interval = [-sample.ci95[1], -sample.ci95[0]];
    }
    const fewer = ids.filter(key => arm.solved_by_task[key] < arms[reference].solved_by_task[key]).length;
    return { name:k, reference, original:a, candidate:b, savings, interval, tasksWithFewerSolves:fewer };
  });
  requireData(comparisons.length);
  return { model, tasks:ids.length, repeats, records:n_records, comparisons };
}

const usd = n => n === null ? '—' : '$' + n.toFixed(6);
const pct = n => n === null ? '—' : (n*100).toFixed(2) + '%';
export function display(summary) {
  const lines = [
    'TokenTrial · ' + summary.model + ' · ' + summary.tasks + ' tasks × ' + summary.repeats + ' repeats',
    'API-equivalent USD. The report includes failed runs and background costs.',
    'These aggregates cannot establish matched first-attempt accuracy or qualify an APE default.',
    '',
    '| Tool | Compared with | Solves | Tokens | Estimated USD per solve | Savings | 95% range | Tasks with fewer solves |',
    '|---|---|---:|---:|---:|---:|---:|---:|',
  ];
  for (const c of summary.comparisons) {
    const pair = fn => [fn(c.original),fn(c.candidate)].join(' → ');
    lines.push('| ' + [c.name,c.reference,pair(a => a.solved+'/'+a.runs),pair(a => a.tokens.toLocaleString('en-US')),
      pair(a => usd(a.perSuccess)),pct(c.savings),c.interval?.map(pct).join(' to ') ?? '—',c.tasksWithFewerSolves].join(' | ') + ' |');
  }
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const chunks = [];
    let bytes = 0;
    for await (const b of process.stdin) {
      bytes += b.length;
      requireData(bytes <= 262144);
      chunks.push(b);
    }
    console.log(display(compareSummary(new TextDecoder('utf-8',{ fatal:true }).decode(Buffer.concat(chunks)))));
  } catch {
    console.error('Unable to compare. Supply one complete TokenTrial v0.3 summary.json on stdin.');
    process.exitCode = 1;
  }
}
