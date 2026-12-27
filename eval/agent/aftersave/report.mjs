import assert from 'node:assert/strict';
import { auditTrial as auditOrdinary } from '../boundary/report.mjs';
import { savings } from '../finish/report.mjs';
export { savings };

const agents = ['codex', 'claude'];
const arms = ['baseline', 'optimized'];
const fields = (object, names) => assert.deepEqual(Object.keys(object).sort(), names.split(' ').sort());
function integer(n, lo, hi) {
  assert.ok(Number.isSafeInteger(n) && n >= lo && n <= hi, 'Invalid count or order.');
}

// Audit every automatic run, even when verification failed, the agent
// continued or the client exited. A passing check on an earlier version
// can never prove the final edit. Tool positions are zero-based.
function hostRuns(plan, block, item, row, total) {
  const { host, tools, finish, status, charges } = row;
  assert.ok(Array.isArray(host));
  let previous = -1, verified = false;
  if (host.length) {
    assert.equal(block.arm, 'optimized');
    assert.equal(item.countsOnly, true);
    assert.ok(host.filter(h => h[0] === 'suite').length <= charges.length, 'Unmetered save.');
  }
  for (let i = 0; i < host.length; i++) {
    const [stage, position, passed] = host[i];
    assert.equal(host[i].length, 3);
    assert.equal(stage, 'suite');
    integer(position, previous + 1, tools ? tools.length - 1 : 9999);
    previous = position;
    integer(passed, total - 2, total);
    if (tools) {
      const turn = tools[position][1];
      assert.deepEqual(tools[position], ['write_file', turn, true]);
      assert.equal(tools.filter(t => t[1] === turn).length, 1);
      assert.ok(turn < plan.limit);
      if (row.working && !tools.slice(position + 1).some(([name,, ok]) => name === 'write_file' && ok)) {
        assert.deepEqual(host[i + 1], ['regression', position, 4]);
        assert.equal(passed, total);
      }
    }
    if (passed < total) continue;
    const extra = host[++i];
    assert.ok(Array.isArray(extra));
    assert.deepEqual(extra, ['regression', position, extra[2]]);
    integer(extra[2], 0, 4);
    if (extra[2] < 4) continue;
    verified = true;
    assert.equal(i + 1, host.length);
    assert.ok(['complete', 'exit'].includes(status));
    assert.ok(charges.length < plan.limit);
    assert.equal(position + 1, tools.length);
    assert.equal(tools[position][1], charges.length);
  }
  assert.equal(finish, verified && status === 'complete');
}

export function auditTrial(plan, block, item, row) {
  assert.ok(arms.includes(block.arm));
  const { finish, host, ...rest } = row;
  assert.equal(typeof finish, 'boolean');
  const total = item.report === 'focus' ? 8 : 57;
  if (!item.file || row.status === 'unmetered') {
    if (!item.file) assert.deepEqual(host, []);
    hostRuns(plan, block, item, row, total);
    return auditOrdinary(plan, block, item, { ...rest, host: [] });
  }
  // This study attaches no test receipt to an ordinary model answer.
  fields(row, 'id status charges host finish tools source working' + (Object.hasOwn(row, 'review') ? ' review' : ''));
  assert.equal(row.id, item.id);
  assert.ok(['complete', 'exit', 'limit'].includes(row.status));
  assert.equal(row.source, false);
  assert.equal(typeof row.working, 'boolean');
  assert.ok(Array.isArray(row.charges) && Array.isArray(row.tools));
  integer(row.charges.length, row.status === 'limit' ? plan.limit : 1, plan.limit);
  for (const c of row.charges) {
    assert.ok(Array.isArray(c) && c.length === 4);
    for (const n of c) integer(n, 0, plan.context);
    integer(c[3], 1, plan.output);
    integer(c.reduce((a, n) => a + n), c[3] + 1, plan.context - 1);
  }
  const checks = [], edits = [];
  let at = 1;
  for (const [position, tool] of row.tools.entries()) {
    const [name, turn, ok, passed, receipt] = tool;
    assert.ok(['list_files', 'search', 'read_file', 'write_file', 'check', 'invalid'].includes(name));
    integer(turn, at, row.charges.length);
    at = turn;
    assert.equal(typeof ok, 'boolean');
    if (name === 'check' && passed !== undefined) {
      assert.equal(tool.length, 5);
      integer(passed, total - 2, total);
      assert.equal(ok, passed === total);
      if (receipt !== null) integer(receipt, turn + 1, row.charges.length);
      checks.push({ position, turn, passed, receipt });
    } else {
      assert.equal(tool.length, 3);
      if (name === 'invalid' || name === 'check') assert.equal(ok, false);
      if (name === 'write_file' && ok) edits.push(position);
    }
  }
  hostRuns(plan, block, item, row, total);
  if (row.working) assert.ok(edits.length);
  for (const check of checks) {
    check.stage = !edits.length || check.position < edits[0] ? 'before' :
      check.position > edits.at(-1) ? 'after' : 'between';
    if (check.stage === 'before') assert.equal(check.passed, total - 1);
    if (check.stage === 'after' && row.working) assert.equal(check.passed, total);
  }
  const final = checks.filter(t => t.stage === 'after' && t.passed === total);
  const valid = row.status === 'complete' && row.working && (finish || final.length > 0);
  return { valid, review: valid, checks, total, observed: valid && final.some(t => t.receipt !== null) };
}

function summarize(trials, rates) {
  const calls = trials.flatMap(t => t.charges);
  const unknown = trials.filter(t => t.status === 'unmetered').length;
  const tokens = Object.fromEntries(['input', 'cacheRead', 'cacheWrite', 'output'].map((k, i) =>
    [k, calls.reduce((sum, call) => sum + call[i], 0)]));
  const bill = prices => unknown ? null : Number((Object.entries(tokens)
    .reduce((sum, [k, n]) => sum + n * prices[k], 0) / 1e6).toFixed(10));
  return {
    attempts: trials.length, passes: trials.filter(t => t.pass).length,
    observed: trials.filter(t => t.observed).length, working: trials.filter(t => t.working).length,
    calls: calls.length, unknown, automatic: trials.reduce((sum, t) => sum + t.host.length, 0),
    manual: trials.reduce((sum, t) => sum + t.manual, 0), finishes: trials.filter(t => t.finish).length,
    badFinishes: trials.filter(t => t.finish && !t.working).length,
    saves: trials.reduce((sum, t) => sum + (t.tools?.filter(([name,, ok]) => name === 'write_file' && ok).length ?? 0), 0),
    exits: trials.filter(t => t.status === 'exit').length, limits: trials.filter(t => t.status === 'limit').length,
    tokens: Object.values(tokens).reduce((sum, n) => sum + n, 0),
    cost: bill(rates), full: bill({ ...rates, cacheRead: rates.input, cacheWrite: rates.input }), ...tokens,
  };
}

function gradedTrials(study, data) {
  fields(data, 'plan blocks grades');
  assert.equal(data.plan, study.planSha256);
  assert.equal(data.blocks.length, study.blocks.length);
  const items = new Map(study.items.map(item => [item.id, item]));
  assert.equal(items.size, study.items.length);
  const grades = new Map(), seen = new Set();
  for (const [i, grade] of data.grades.entries()) {
    fields(grade, 'id task votes');
    assert.equal(grade.id, 'R' + (i + 1));
    const workload = items.get(grade.task)?.workload;
    assert.ok(['code', 'writing'].includes(workload));
    assert.ok(Array.isArray(grade.votes) && grade.votes.length === 3);
    const criteria = workload === 'writing' ? 4 : items.get(grade.task).countsOnly ? 2 : 3;
    for (const vote of grade.votes) {
      assert.match(vote, /^[01]+$/);
      assert.equal(vote.length, criteria);
    }
    const pass = [...grade.votes[0]].every((_, n) => grade.votes.filter(v => v[n] === '1').length >= 2);
    grades.set(grade.id, { task: grade.task, pass });
  }
  const trials = [], blocks = new Set();
  for (const [i, { agent, arm, repeat, schedule }] of study.blocks.entries()) {
    const { rows, ...meta } = data.blocks[i];
    assert.deepEqual(meta, { agent, arm, repeat });
    assert.ok(agents.includes(agent) && arms.includes(arm) && [1, 2].includes(repeat));
    blocks.add([agent, arm, repeat].join('/'));
    assert.equal(rows.length, items.size);
    assert.deepEqual(schedule.map(t => t.id).sort(), [...items.keys()].sort());
    for (const [j, row] of rows.entries()) {
      const item = items.get(schedule[j].id);
      const facts = auditTrial(study.plan, meta, item, row);
      assert.equal(Object.hasOwn(row, 'review'), facts.review);
      if (facts.review) {
        assert.equal(grades.get(row.review)?.task, item.id);
        seen.add(row.review);
      }
      const pass = facts.valid && (!facts.review || grades.get(row.review).pass);
      trials.push({ ...meta, ...row, workload: item.workload, pass, observed: pass && facts.observed,
        manual: facts.checks.length, language: item.language, countsOnly: item.countsOnly });
    }
  }
  assert.equal(blocks.size, agents.length * arms.length * 2);
  assert.equal(blocks.size, study.blocks.length);
  assert.equal(seen.size, grades.size);
  return trials;
}

export function verify(study, data) {
  const trials = gradedTrials(study, data);
  const results = [];
  const [from, to] = arms;
  for (const agent of agents) {
    const client = trials.filter(t => t.agent === agent);
    const interrupted = client.some(t => t.status === 'unmetered');
    const unsafe = client.some(t => t.finish && !t.working);
    const subsets = { all: () => true, ...Object.fromEntries(study.plan.workloads.map(w => [w, t => t.workload === w])),
      brief: t => t.countsOnly === true, explanation: t => t.countsOnly === false,
      en: t => t.language === 'en', es: t => t.language === 'es', fr: t => t.language === 'fr' };
    for (const [group, select] of Object.entries(subsets)) {
      const start = results.length;
      for (const repeat of [0, 1, 2]) {
        const base = client.filter(t => t.arm === from &&
          (!repeat || repeat === t.repeat) && select(t));
        const opt = base.map(t => client.find(r => r.arm === to && r.repeat === t.repeat && r.id === t.id));
        const lost = base.filter((t, i) => t.pass && !opt[i].pass).length;
        const gained = opt.filter((t, i) => !base[i].pass && t.pass).length;
        const lostFixes = base.filter((t, i) => t.working && !opt[i].working).length;
        const gainedFixes = opt.filter((t, i) => !base[i].working && t.working).length;
        const row = { from, to, agent, group, repeat, lost, gained, lostFixes, gainedFixes, interrupted, unsafe,
          baseline: summarize(base, study.plan.rates), optimized: summarize(opt, study.plan.rates) };
        const qualifies = minimum => !interrupted && !unsafe && !lost && !lostFixes && row.optimized.finishes > 0 &&
          ['cost', 'full'].every(key => (savings(row, key) ?? -Infinity) >= minimum - 1e-12);
        results.push({ ...row, threshold: qualifies(0.3), stretch: qualifies(0.5) });
      }
      for (const flag of ['threshold', 'stretch']) {
        results[start][flag] = results.slice(start).every(row => row[flag]);
      }
    }
  }
  return results;
}

export const moduleText = results => 'globalThis.APE_AFTERSAVE = [\n' +
  results.map(r => '  ' + JSON.stringify(r)).join(',\n') + '\n];\n';
