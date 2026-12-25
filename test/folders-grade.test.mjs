import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gradeRepair, runSuite } from '../eval/agent/folders/grade.mjs';

const read = path => JSON.parse(readFileSync(new URL('../eval/agent/' + path, import.meta.url), 'utf8'));
const requests = read('scoped/requests.json').filter(item => item.id.startsWith('code-'));
const repairs = read('folders/repairs.json');
const [invoice, shipping, badge, capacity, loads, schedule] = repairs;
const publicView = ({ id, publicTests }) => ({ id, publicTests });

test('the six folder repairs start with a failure and the references pass public, held-out and added tests', async () => {
  assert.equal(repairs.length, 6);
  assert.deepEqual(repairs.map(t => t.id), requests.map(t => t.id));
  for (const item of repairs) {
    const { id, file, original, reference, publicTests, hiddenTests, examples } = item;
    assert.ok(requests.find(t => t.id === id).request.includes(file));
    assert.equal(publicTests.length, 2);
    assert.equal(hiddenTests.length, 8);
    assert.equal(new Set([...publicTests, ...hiddenTests].map(t => JSON.stringify(t.args))).size, 10);
    const text = JSON.stringify(examples);
    const count = item === schedule ? 5 : 4;
    assert.deepEqual(await runSuite(publicView(item), original, '[]'), { passed: 1, failed: 1, total: 2 }, id);
    assert.deepEqual(await runSuite(publicView(item), reference, text),
      { passed: count + 2, failed: 0, total: count + 2 }, id);
    assert.deepEqual(await gradeRepair(item, reference, text),
      { working: true, validTests: true, coverage: count, required: count }, id);
    assert.deepEqual(await gradeRepair(item, original, '[]'),
      { working: false, validTests: false, coverage: 0, required: count }, id);
  }
});

test('public checks include submitted assertions but cannot reveal held-out behavior', async () => {
  const partial = 'function amountDue(lines, creditCents) { return creditCents === 50 ? 725 : 0; }';
  assert.deepEqual(await runSuite(publicView(invoice), partial, '[]'), { passed: 2, failed: 0, total: 2 });
  const text = JSON.stringify(invoice.examples);
  assert.deepEqual(await runSuite(publicView(invoice), partial, text), { passed: 5, failed: 1, total: 6 });
  assert.deepEqual(await gradeRepair(invoice, partial, text),
    { working: false, validTests: true, coverage: 4, required: 4 });
});

test('wrong tests earn no coverage for that scenario, duplicates never multiply coverage', async () => {
  for (const item of [invoice, shipping, badge, capacity, loads, schedule]) {
    const [one, two] = item.examples;
    const text = JSON.stringify([one, one, { ...two, expected: null }]);
    const result = await gradeRepair(item, item.reference, text);
    assert.equal(result.validTests, false, item.id);
    assert.equal(result.working, true, item.id);
    assert.equal(result.coverage, 1, item.id);
  }
  const partial = JSON.stringify([invoice.examples[0]]);
  assert.deepEqual(await gradeRepair(invoice, invoice.reference, partial),
    { working: true, validTests: true, coverage: 1, required: 4 });
});

test('reject invalid tests, wrong signatures, extras, missing functions and Markdown wrappers', async () => {
  const suite = publicView(invoice);
  const malformed = ['[', '{}', '[{"args":[],"expected":0}]', '[{"args":[[{}],1],"expected":0}]',
    '[{"args":[[],0],"expected":0,"skip":true}]', JSON.stringify(Array(33).fill(invoice.examples[0]))];
  for (const text of malformed) {
    assert.deepEqual(await runSuite(suite, invoice.reference, text), { passed: 2, failed: 1, total: 3 });
    assert.equal((await gradeRepair(invoice, invoice.reference, text)).validTests, false);
  }
  for (const source of [invoice.reference.replace('amountDue', 'totals'),
    invoice.reference.replace('lines, creditCents', 'lines, creditCents, unused'),
    invoice.reference + 'function other() {}', '~~~js\n' + invoice.reference + '~~~', '']) {
    assert.deepEqual(await runSuite(suite, source, '[]'), { passed: 0, failed: 2, total: 2 });
  }
});

test('seat, badge and room changes preserve inputs and the room function returns a boolean', async () => {
  for (const [item, mutation] of [[capacity, 'bookings.length = 0;'], [badge, 'messages.length = 0;']]) {
    const edited = item.reference.replace('  return ', '  ' + mutation + '\n  return ');
    assert.equal((await gradeRepair(item, edited, '[]')).working, false);
  }
  const numeric = schedule.reference.replace('return rentals', 'return +rentals');
  assert.deepEqual(await runSuite(publicView(schedule), numeric, '[]'), { passed: 0, failed: 2, total: 2 });
});

test('loads require object identity and a real packing improvement, even when greedy placement misses it', async () => {
  const copied = loads.reference.replace('push(parcel)', 'push({ ...parcel })');
  assert.equal((await gradeRepair(loads, copied, '[]')).working, false);
  const make = groups => {
    const expected = groups.map(load => load.map(weightGrams => ({ weightGrams })));
    return JSON.stringify([{ args: [expected.flat(), 10], expected }]);
  };
  // Arrival and first-fit decreasing need three loads. [6,2,2] and [5,3,2] need two.
  const improved = await gradeRepair(loads, loads.reference, make([[6], [5, 3, 2], [2, 2]]));
  assert.equal(improved.validTests, true);
  assert.equal(improved.coverage, 2); // exact fit and ordering
  const noImprovement = await gradeRepair(loads, loads.reference, make([[6], [6], [6]]));
  assert.equal(noImprovement.validTests, true);
  assert.equal(noImprovement.coverage, 0);
});
