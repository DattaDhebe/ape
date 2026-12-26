import assert from 'node:assert/strict';
import { categories } from '../checked/diagnose.mjs';

const fields = (object, names) => assert.deepEqual(Object.keys(object).sort(), names.split(' ').sort());
function integer(n, lo, hi) {
  assert.ok(Number.isSafeInteger(n) && n >= lo && n <= hi, 'Invalid count or order.');
}
const tuple = (row, length) => assert.ok(Array.isArray(row) && row.length === length);
const toolNames = ['list_files', 'search', 'read_file', 'write_file', 'check', 'invalid'];

export function auditTrial(plan, block, item, row) {
  const complete = row.status === 'complete', unknown = row.status === 'unmetered';
  const code = !!item.file, total = code ? (item.report === 'focus' ? 8 : 57) : 55;
  const automatic = block.arm === 'optimized' && code;
  assert.equal(row.id, item.id);
  assert.ok(unknown || complete || ['exit', 'limit'].includes(row.status));
  assert.ok(Array.isArray(row.charges) && Array.isArray(row.host));
  integer(row.charges.length, +!unknown, plan.limit - Number(unknown));
  if (row.status === 'limit') assert.equal(row.charges.length, plan.limit);
  for (const c of row.charges) {
    tuple(c, 4);
    for (const n of c) integer(n, 0, plan.context);
    integer(c[3], 1, plan.output);
    integer(c.reduce((a, n) => a + n), c[3] + 1, plan.context - 1);
  }
  const common = 'id status charges host';
  if (unknown) {
    fields(row, common + ' problem');
    assert.ok(categories.includes(row.problem));
    integer(row.host.length, 0, +automatic);
    if (row.host.length) {
      const [[stage, position, passed]] = row.host;
      tuple(row.host[0], 3);
      assert.equal(stage, 'before');
      integer(position, 0, 10000);
      assert.equal(passed, total - 1);
    }
    return { valid: false, review: false, checks: [], observed: false };
  }
  fields(row, common + ' user tools source ' + (code ? 'working' : item.workload === 'writing' ? 'words' : 'exact') +
    (Object.hasOwn(row, 'review') ? ' review' : ''));
  assert.ok(Array.isArray(row.tools) && row.tools.length < 10000);
  const edits = [], checks = [];
  let at = 0, reads = 0;
  for (const [position, tool] of row.tools.entries()) {
    const [name, turn, ok, passed, receipt] = tool;
    assert.ok(toolNames.includes(name));
    assert.equal(typeof ok, 'boolean');
    integer(turn, Math.max(1, at), row.charges.length);
    at = turn;
    if (name === 'check' && passed !== undefined) {
      tuple(tool, 5);
      integer(passed, code ? total - 2 : total, total);
      assert.equal(ok, passed === total);
      if (receipt !== null) integer(receipt, at + 1, row.charges.length);
      checks.push({ position, at, passed, receipt });
    } else {
      tuple(tool, 3);
      if (name === 'check' || name === 'invalid') assert.equal(ok, false);
      if (name === 'write_file' && ok) {
        assert.ok(code);
        edits.push({ position, at });
      }
      if (['search', 'read_file'].includes(name) && ok && turn < row.charges.length) reads++;
    }
  }
  assert.equal(typeof row.source, 'boolean');
  if (row.source) assert.ok(item.source && reads && row.charges.length >= 2);
  if (!code) {
    assert.deepEqual(row.host, []);
    assert.equal(row.user, null);
    const writing = item.workload === 'writing';
    if (writing) integer(row.words, 0, 65536);
    else assert.equal(typeof row.exact, 'boolean');
    const valid = complete && (!item.source || row.source) &&
      (writing ? row.words >= item.lo && row.words <= item.hi : row.exact);
    return { valid, review: writing && complete && row.words > 0, checks, observed: false };
  }
  assert.equal(typeof row.working, 'boolean');
  const first = edits[0], last = edits.at(-1);
  if (row.working) assert.ok(first);
  if (!first) {
    assert.deepEqual(row.host, []);
    assert.equal(row.user, null);
    return { valid: false, review: false, checks, observed: false, total };
  }
  for (const check of checks) {
    check.stage = check.position < first.position ? 'before' : check.position > last.position ? 'after' : 'between';
    if (check.stage === 'before') assert.equal(check.passed, total - 1);
  }
  const initial = checks.filter(t => t.stage === 'before');
  const final = checks.filter(t => t.stage === 'after');
  const before = initial.length ? ['manual', total - 1] : automatic ? ['host', total - 1] : null;
  const expected = [];
  if (automatic && !initial.length) expected.push(['before', first.position, total - 1]);
  let after = null;
  if (final.length) {
    assert.ok(final.every(t => t.passed === final[0].passed));
    after = ['manual', final[0].passed];
  } else if (automatic && complete) {
    const passed = row.host.at(-1)?.[2];
    integer(passed, total - 2, total);
    expected.push(['after', row.tools.length, passed]);
    after = ['host', passed];
  }
  assert.deepEqual(row.host, expected, 'Missing, mistimed or redundant host run.');
  if (after && row.working) assert.equal(after[1], total);
  assert.deepEqual(row.user, complete && (before || after) ? [before, after] : null, 'Incorrect terminal receipt.');
  const valid = !!(complete && row.working && before && after?.[1] === total);
  const observed = valid && initial.some(t => t.receipt && t.receipt <= first.at) &&
    final.some(t => t.receipt && t.at >= last.at);
  return { valid, observed, review: valid, checks, total };
}

function summarize(trials, prices) {
  const charges = trials.flatMap(t => t.charges);
  const unknown = trials.filter(t => t.status === 'unmetered').length;
  const tokens = Object.fromEntries(['input', 'cacheRead', 'cacheWrite', 'output'].map((k, i) =>
    [k, charges.reduce((a, c) => a + c[i], 0)]));
  const bill = rates => unknown ? null : +((Object.entries(tokens)
    .reduce((a, [k, n]) => a + n * rates[k], 0) / 1e6).toFixed(10));
  return {
    attempts: trials.length, passes: trials.filter(t => t.pass).length,
    observed: trials.filter(t => t.observed).length, working: trials.filter(t => t.working).length,
    calls: charges.length, unknown, automatic: trials.reduce((sum, t) => sum + t.host.length, 0),
    manual: trials.reduce((sum, t) => sum + t.manual, 0),
    cost: bill(prices), full: bill({ ...prices, cacheRead: prices.input, cacheWrite: prices.input }), ...tokens,
  };
}

export function savings({ baseline: a, optimized: b }, key, extra = 0) {
  if (!a.passes || !b.passes || !a[key] || !b[key]) return null;
  const price = arm => (arm[key] + extra * (arm.automatic + arm.manual)) / arm.passes;
  return 1 - price(b) / price(a);
}

export function verify(study, data) {
  fields(data, 'plan blocks grades');
  assert.equal(data.plan, study.planSha256);
  tuple(data.blocks, study.blocks.length);
  const byId = new Map(study.items.map(t => [t.id, t]));
  const grades = new Map(), seen = new Set();
  assert.ok(Array.isArray(data.grades));
  for (const [i, g] of data.grades.entries()) {
    fields(g, 'id task votes');
    assert.equal(g.id, 'R' + (i + 1));
    const workload = byId.get(g.task)?.workload;
    assert.ok(['code', 'writing'].includes(workload));
    tuple(g.votes, 3);
    for (const vote of g.votes) assert.match(vote, workload === 'code' ? /^[01]$/ : /^[01]{4}$/);
    const pass = [...g.votes[0]].every((_, n) => g.votes.filter(v => v[n] === '1').length >= 2);
    grades.set(g.id, { task: g.task, pass });
  }

  const trials = [];
  for (const [i, { agent, arm, repeat, schedule }] of study.blocks.entries()) {
    const { rows, ...meta } = data.blocks[i];
    assert.deepEqual(meta, { agent, arm, repeat });
    tuple(rows, schedule.length);
    for (const [j, row] of rows.entries()) {
      const item = byId.get(schedule[j].id);
      const facts = auditTrial(study.plan, meta, item, row);
      assert.equal(Object.hasOwn(row, 'review'), facts.review);
      if (facts.review) {
        assert.equal(grades.get(row.review)?.task, item.id);
        seen.add(row.review);
      }
      const pass = facts.valid && (!facts.review || grades.get(row.review).pass);
      trials.push({ ...meta, ...row, workload: item.workload, pass, observed: pass && facts.observed,
        manual: facts.checks.length });
    }
  }
  assert.equal(seen.size, grades.size);
  const results = [];
  for (const agent of ['codex', 'claude']) {
    const interrupted = trials.some(t => t.agent === agent && t.status === 'unmetered');
    for (const group of ['all', ...study.plan.workloads]) {
      const start = results.length;
      for (const repeat of [0, 1, 2]) {
        const base = trials.filter(t => t.agent === agent && t.arm === 'baseline' &&
          (!repeat || repeat === t.repeat) && (group === 'all' || t.workload === group));
        const opt = base.map(t => trials.find(r => r.agent === agent && r.arm === 'optimized' &&
          r.repeat === t.repeat && r.id === t.id));
        const lost = base.filter((t, i) => t.pass && !opt[i].pass).length;
        const gained = opt.filter((t, i) => t.pass && !base[i].pass).length;
        const lostFixes = base.filter((t, i) => t.working && !opt[i].working).length;
        const row = { agent, group, repeat, lost, gained, lostFixes,
          baseline: summarize(base, study.plan.rates), optimized: summarize(opt, study.plan.rates) };
        const qualifies = minimum => !interrupted && !lost && !lostFixes && row.optimized.automatic > 0 &&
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

export const moduleText = results => 'globalThis.APE_PROOF = [\n' +
  results.map(r => '  ' + JSON.stringify(r)).join(',\n') + '\n];\n';
