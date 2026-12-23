import assert from 'node:assert/strict';
import test from 'node:test';
import { blind } from '../eval/agent/report.mjs';
import { protocol, parseLedger } from '../eval/agent/contextual/run.mjs';
import { setup } from '../eval/agent/contextual/prepare.mjs';
import { record, verify } from '../eval/agent/contextual/report.mjs';

const study = await protocol();
const runs = study.blocks.map(block => ({ trials: block.schedule.map(({ id }) => {
  const item = study.items.find(t => t.id === id);
  const { delivery } = setup(block.arm, item);
  const call = { input: block.arm === 'baseline' ? 1000 : 300, cacheRead: 200, output: 70, cacheWrite: 10, extraCost: 0 };
  const row = { id, status: 'complete', delivery, lookup: null, tools: [], calls: [call], answer: '' };
  if (item.file) return row;
  row.answer = item.rubric ? 'private writing' : typeof item.expected === 'string' ? item.expected : JSON.stringify(item.expected);
  if (item.source && !delivery && !id.endsWith('04')) {
    row.lookup = { tool: 'read_file', turn: 2 };
    row.calls.push(call);
    row.tools.push({ tool: 'read_file', ok: true, bytes: 45, at: 1 });
  }
  return row;
}) }));
const panel = blind(study.items, runs).map(r => ({ ...r, votes: ['1111', '1111', '0000'], checks: '1111' }));
const data = await record(study, runs, panel);
const find = (d, fn) => d.blocks.flatMap(b => b.trials).find(fn);

test('the scorer separates answer grades from evidence and counts no fictitious tools', () => {
  assert.doesNotMatch(JSON.stringify(data), /private writing|public\/|function solve|request|answer|"digest"/i);
  const supplied = find(data, t => !!t.delivery);
  assert.equal(supplied.pass, true);
  assert.deepEqual(supplied.tools, []);
  assert.equal(find(data, t => t.lookup !== null).pass, true);
  const missing = find(data, t => t.id === 'suite-extraction-04' && !t.delivery && !t.lookup);
  assert.equal(missing.grade, true);
  assert.equal(missing.pass, false);
  const report = verify(study, data);
  for (const client of Object.keys(study.plan.agents)) {
    assert.equal(report.combined.qualifies[client], false);
    const { code, writing, all } = report.reference.results.observed[client];
    assert.equal(code.baseline.costPerSuccess, null);
    assert.equal(code.savings, null);
    assert.equal(writing.inconclusive, true);
    assert.equal(all.optimized.delivered, 6);
    assert.equal(all.optimized.first, all.optimized.success);
    assert.equal(all.baseline.attempts, 36);
    assert.equal(all.optimized.input, 300 * all.optimized.calls);
    assert.equal(all.optimized.cacheRead, 200 * all.optimized.calls);
    assert.equal(all.optimized.cacheWrite, 10 * all.optimized.calls);
  }
});

test('the evidence rejects invented or missing receipts, unmatched orders, private fields and unearned passes', () => {
  for (const mutate of [
    d => { find(d, t => t.delivery).delivery = null; },
    d => { find(d, t => t.delivery).delivery.added++; },
    d => { find(d, t => t.lookup).lookup.turn = 1; },
    d => { find(d, t => t.lookup).lookup.tool = 'search'; },
    d => { find(d, t => t.lookup).lookup.path = 'unwanted'; },
    d => { find(d, t => t.grade && !t.pass).pass = true; },
    d => { d.blocks[0].trials.reverse(); },
    d => { d.blocks[0].trials[0].answer = 'private'; },
  ]) {
    const copy = structuredClone(data);
    mutate(copy);
    assert.throws(() => verify(study, copy));
  }
});

test('private ledgers preserve the order, exact charges and document metadata', () => {
  const { planSha256 } = study;
  const block = study.blocks[2];
  const { agent, arm, repeat } = block;
  const rows = [{ planSha256, agent, arm, repeat }];
  for (const { calls, ...t } of runs[2].trials) rows.push({ start: t.id }, ...calls.map(charge => ({ charge })), t);
  rows.push({ complete: planSha256 });
  const read = () => parseLedger(study, block, rows.map(r => JSON.stringify(r)).join('\n') + '\n');
  assert.deepEqual(read(), runs[2]);
  delete rows.find(t => t.delivery).delivery;
  assert.throws(read);
});
