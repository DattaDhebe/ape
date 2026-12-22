import assert from 'node:assert/strict';
import test from 'node:test';
import { protocol, source } from '../eval/agent/readback/run.mjs';
import { readbackScript } from '../scripts/export-readback.mjs';

const study = await protocol();
const ledger = JSON.parse(await source('evidence.json'));
const script = await source('../../../docs/reporter/readback-data.js');
const dashboard = JSON.parse(script.match(/^const readbackReport = (.+);$/m)[1]);
const items = new Map(study.items.map(t => [t.id, t]));
const count = (rows, predicate) => rows.filter(predicate).length;
const sum = (rows, key) => rows.reduce((n, row) => n + row[key], 0);
const close = (a, b) => assert.ok(Number.isFinite(a) && Math.abs(a - b) < 1e-11, a + ' differs from ' + b);
const saved = a => a.tool === 'write_file' && a.ok;
const check = a => a.tool === 'check';
const seen = a => check(a) && a.received;
const manual = a => check(a) && !a.via;
const early = item => !!item.file && /\bbefore\b/i.test(item.request);

test('the readback demo loads the verified public export before its view', async () => {
  assert.equal(script, await readbackScript());
  const html = await source('../../../docs/reporter/index.html');
  assert.match(html, /src="readback-data\.js[^"]*"[\s\S]*src="tasks\.js[^"]*"/);
  assert.match(html, /href="\?study=readback#tasks"/);
  assert.deepEqual(Object.keys(dashboard.results).sort(), ['cold', 'observed']);
  assert.equal(study.plan.uses, 200);
  assert.equal(ledger.blocks.length, 8);
  assert.equal(ledger.blocks.flatMap(b => b.trials).length, 144);
  for (const [i, block] of ledger.blocks.entries()) {
    const { agent, arm, repeat, schedule } = study.blocks[i];
    assert.deepEqual([block.agent, block.arm, block.repeat], [agent, arm, repeat]);
    assert.deepEqual(block.trials.map(t => t.id), schedule.map(s => s.id));
    assert.equal(block.planSha256, study.planSha256);
    assert.equal(block.version, study.plan.agents[agent]);
    assert.equal(block.modelDigest, study.plan.runtime.digest);
    assert.equal(block.toolsHash, study.plan.toolHashes[agent]);
  }
});

test('every priced check ran on the right file state and every attachment follows its trigger', () => {
  for (const { arm, trials } of ledger.blocks) {
    for (const t of trials) {
      if (t.status === 'unmetered') continue;
      const item = items.get(t.id);
      const automatic = arm === 'optimized' && !!item.file;
      const companion = !item.report || item.report === 'focus' ? 6 : 55;
      const last = t.tools.findLastIndex(saved);
      let initial = true, previous = 0, due;
      for (const [i, a] of t.tools.entries()) {
        assert.ok(Number.isSafeInteger(a.at) && a.at >= 1 && a.at >= previous && a.at <= t.calls.length);
        assert.equal(a.via, due);
        if (due) {
          assert.ok(check(a));
          assert.equal(a.at, previous);
        }
        previous = a.at;
        due = undefined;
        if (a.target) {
          assert.ok(item.file && a.tool === 'read_file' && a.ok);
          if (automatic && initial) due = 'read';
        }
        if (saved(a)) {
          assert.ok(item.file);
          if (automatic) due = 'save';
        }
        if (a.target || saved(a) || check(a)) initial = false;
        if (!check(a)) continue;
        assert.ok(Number.isInteger(a.passes), 'A rejected check request is not a test execution on ' + t.id);
        assert.equal(typeof a.received, 'boolean');
        if (a.received) assert.ok(Number.isInteger(a.receivedAt) && a.receivedAt > a.at && a.receivedAt <= t.calls.length);
        else assert.equal(a.receivedAt, null);
        if (!item.file) {
          assert.equal(a.passes, companion);
          assert.equal(a.ok, item.report !== 'mixed');
        } else if (!t.tools.slice(0, i).some(saved)) {
          // Check every run on the original source, including later manual reruns.
          assert.equal(a.passes, companion + 1);
          assert.equal(a.ok, false);
        } else {
          assert.ok([companion, companion + 1, companion + 2].includes(a.passes));
          assert.equal(a.ok, a.passes === companion + 2);
          if (i > last) assert.equal(a.ok, t.publicPassed);
        }
      }
      assert.equal(due, undefined);
    }
  }
});

// Reconstruct first-pass credit from public grade flags and review votes.
// The private replies and saved functions are deliberately absent here.
function outcome(t) {
  const item = items.get(t.id);
  const tools = t.tools ?? [];
  const first = tools.findIndex(saved), last = tools.findLastIndex(saved);
  const late = tools.filter((a, i) => seen(a) && i < first && a.receivedAt > tools[first].at);
  const before = a => seen(a) && !a.ok && a.receivedAt <= tools[first].at;
  const after = a => seen(a) && a.ok;
  const start = first > 0 ? tools.slice(0, first).filter(before) : [];
  const end = last >= 0 ? tools.slice(last + 1).filter(after) : [];
  const working = t.status === 'complete' && !!t.executable;
  const needsStart = early(item);
  const missedStart = working && needsStart && !start.length;
  const missedEnd = working && !missedStart && !end.length;
  const verified = working && !missedStart && !missedEnd;
  const requested = !item.inline && tools.some(a => seen(a) && !late.includes(a));
  const pass = item.file ? verified : t.status === 'complete' && t.grade && (item.inline || requested);
  const strict = pass && (!item.file || ((!needsStart || start.some(manual)) && end.some(manual)));
  const groups = item.file ? [needsStart ? 'beforeAndAfter' : 'afterOnly',
    item.request.includes(item.file) ? 'named' : 'unnamed'] : [item.inline ? 'selfContained' : item.report];
  return { pass, strict, groups, requested, working, verified, missedStart, missedEnd, late: late.length,
    before: needsStart && start.length > 0, after: end.length > 0,
    extra: !needsStart && tools.some(a => a.via === 'read'),
    repeated: tools.some((a, i) => manual(a) && tools.slice(0, i).some(p => p.via === 'save')) };
}

test('working repairs need timely evidence and read-only tasks need the requested report', () => {
  for (const t of ledger.blocks.flatMap(b => b.trials)) {
    const item = items.get(t.id), result = outcome(t);
    if (t.status === 'unmetered') {
      assert.equal(result.pass, false);
      continue;
    }
    if (item.workload === 'writing') {
      const votes = ledger.reviews[t.review];
      assert.equal(votes.length, 3);
      assert.equal(t.grade, [0, 1, 2, 3].every(i => count(votes, v => v[i] === '1') >= 2));
    }
    if (item.file) {
      assert.equal(early(item), /[135]$/.test(t.id));
      if (t.executable) assert.ok(t.publicPassed && t.tools.some(saved));
    } else {
      assert.ok(!t.tools.some(a => a.via || a.target || saved(a)));
    }
    assert.equal(t.pass, result.pass, t.id);
  }
});

function reconcile(view, trials, rates) {
  const rows = trials.map(outcome);
  const calls = trials.flatMap(t => t.calls);
  const actions = trials.flatMap(t => t.tools ?? []);
  const runs = actions.filter(check);
  const reports = runs.filter(seen);
  const multiple = trials.filter(t => t.tools?.filter(saved).length > 1);
  let ambiguousSaves = 0;
  for (const trial of multiple) {
    const replies = trial.tools.filter(t => t.via === 'save');
    for (const a of replies) {
      if (!a.received && count(replies, t => t.passes === a.passes) > 1) ambiguousSaves++;
    }
  }
  const correct = count(rows, r => r.pass);
  const unknown = count(trials, t => t.status === 'unmetered');
  const spend = calls.reduce((n, c) => n + c.extraCost +
    (c.input + c.cacheRead * rates.read + c.cacheWrite * rates.write + 4 * c.output) / 1e6, 0);
  const cost = correct && !unknown ? spend / correct : null;
  const expected = {
    attempts: trials.length, calls: calls.length, unknownCalls: unknown, first: correct, success: correct,
    setup: 0, extraCost: sum(calls, 'extraCost'), checks: runs.length, manual: count(runs, manual),
    attached: count(runs, a => a.via), seen: count(reports, a => a.via),
    prior: count(reports, a => a.via === 'read'), post: count(reports, a => a.via === 'save'),
    delivered: reports.length, failed: count(reports, a => !a.ok), late: sum(rows, 'late'),
    reportBytes: sum(reports, 'bytes'), bytes: sum(actions, 'bytes'), lines: sum(reports, 'passes'),
    sessions: count(trials, t => t.tools?.some(seen)), executable: count(trials, t => t.executable),
    publicOnly: count(trials, t => t.publicPassed && !t.executable), finishedWorking: count(rows, r => r.working),
    multiple: multiple.length, multiplePassed: count(multiple, t => t.pass),
    multipleLimits: count(multiple, t => t.status === 'limit'),
    multipleCalls: multiple.flatMap(t => t.calls).length, ambiguousSaves,
  };
  for (const key of ['input', 'cacheRead', 'cacheWrite', 'output']) expected[key] = sum(calls, key);
  for (const key of ['strict', 'before', 'after', 'extra', 'repeated', 'requested', 'verified', 'missedStart', 'missedEnd']) {
    expected[key] = count(rows, r => r[key]);
  }
  for (const [key, value] of Object.entries(expected)) assert.equal(view[key], value, key);
  for (const status of ['complete', 'limit', 'exit', 'unmetered']) {
    assert.equal(view.statuses[status], count(trials, t => t.status === status));
  }
  for (const key of new Set(rows.flatMap(r => r.groups))) {
    const slice = rows.filter(r => r.groups.includes(key));
    assert.deepEqual(view.split[key], { attempts: slice.length, first: count(slice, r => r.pass) });
  }
  close(view.firstAccuracy, correct / trials.length);
  close(view.eventualAccuracy, correct / trials.length);
  close(view.variableCost, spend);
  if (cost === null) assert.equal(view.costPerSuccess, null);
  else close(view.costPerSuccess, cost);
  return { ...expected, cost };
}

for (const agent of ['codex', 'claude']) test(agent + ' reconciles every call, success and decision at both prices', () => {
  let qualifies = true;
  for (const [price, rates] of Object.entries({ observed: { read: 0.1, write: 1.25 }, cold: { read: 1, write: 1 } })) {
    for (const name of ['code', 'extraction', 'classification', 'writing']) {
      const group = dashboard.results[price][agent][name];
      assert.deepEqual(group.byRepeat.map(r => r.repeat), [1, 2]);
      let repeatsPass = true;
      for (const section of [...group.byRepeat, group]) {
        const blocks = ledger.blocks.filter(b => b.agent === agent && (section === group || b.repeat === section.repeat));
        const interrupted = blocks.some(b => b.trials.some(t => t.status === 'unmetered'));
        const wins = {};
        const [a, b] = ['baseline', 'optimized'].map(arm => {
          const trials = blocks.filter(block => block.arm === arm).flatMap(block =>
            block.trials.filter(t => items.get(t.id).workload === name).map(t => ({ ...t, repeat: block.repeat })));
          assert.equal(trials.length, (name === 'code' ? 6 : 4) * (section === group ? 2 : 1));
          wins[arm] = new Set(trials.filter(t => outcome(t).pass).map(t => t.repeat + '/' + t.id));
          return reconcile(section[arm], trials, rates);
        });
        const lost = count([...wins.baseline], id => !wins.optimized.has(id));
        assert.equal(section.lost, lost);
        assert.equal(section.gained, count([...wins.optimized], id => !wins.baseline.has(id)));
        const savings = a.cost && b.cost !== null ? 1 - b.cost / a.cost : null;
        if (savings === null) assert.equal(section.savings, null);
        else close(section.savings, savings);
        const missing = !a.requested || !b.requested || (name === 'code' && (!b.prior || !b.post));
        if (interrupted || missing || savings === null) assert.ok(section.inconclusive);
        // With all matched passes retained, no subset of those same projects can lose a pass.
        const meets = !interrupted && !missing && !lost && b.executable >= a.executable &&
          savings !== null && savings >= 0.30 - 1e-14;
        assert.equal(section.meetsTarget, section === group ? meets && repeatsPass : meets);
        if (section.meetsTarget) assert.equal(section.inconclusive, false);
        if (section !== group) repeatsPass &&= meets;
        qualifies &&= meets;
      }
    }
  }
  assert.equal(dashboard.qualifies[agent], qualifies);
});
