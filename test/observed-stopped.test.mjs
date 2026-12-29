import test from 'node:test';
import assert from 'node:assert/strict';
import { sha256 } from '../eval/run.mjs';
import { protocol } from '../eval/agent/observed-failure/run.mjs';
import { verify } from '../eval/agent/observed-failure/report.mjs';
import { encode, gradePrefix, validate } from '../eval/agent/observed-failure/stopped.mjs';

const study = await protocol();
const digest = text => sha256(text) + '\n';
const serialize = rows => rows.map(row => JSON.stringify(row) + '\n').join('');

// Synthetic charges, independent of the private ledger and published grades.
function ledger(save = false) {
  const rows = [{ planSha256:study.planSha256, agent:'codex', arm:'baseline', repeat:1 }];
  for (const [i, n] of [5,5,6,5,6,2].entries()) {
    const { id, reference } = study.items[i];
    rows.push({ start:id });
    for (let k = 0; k < n; k++) {
      rows.push({ charge:{ input:10, output:5, cacheRead:k ? 10 : 0, cacheWrite:0, extraCost:0 } });
    }
    if (i === 5) rows.push({ id, status:'unmetered', problem:'tool-json' });
    else if (save && !i) rows.push({ id, status:'complete', answer:reference, tools:[
      { tool:'check', at:1, ok:false, bytes:120, extra:true, passes:7, received:true, receivedAt:2, groupedAt:2 },
      { tool:'write_file', at:2, ok:true, bytes:6 },
      { tool:'check', at:3, ok:true, bytes:115, extra:true, passes:9, received:true, receivedAt:4, groupedAt:4 },
    ] });
    else rows.push({ id, status:'complete', tools:[], answer:'do not publish' });
  }
  return rows;
}

test('a stopped prefix keeps prior charges and grades without exposing generated code', async () => {
  const data = await gradePrefix(study, serialize(ledger(true)));
  assert.throws(() => verify(study, data));
  const text = encode(data);
  assert.doesNotMatch(text, /do not publish|function solve|answer|reference/);
  const { totals, attempts } = validate(study, text, digest(text));
  assert.equal(attempts.length, 6);
  assert.ok(attempts[0].first);
  assert.equal(totals.first, 1);
  assert.equal(totals.calls, 29);
  assert.equal(totals.missing, 1);
  assert.equal(totals.knownSpend, (29 * 30 + 23) / 1e6);
  assert.equal(totals.spend, null);
  assert.equal(totals.perSuccess, null);
});

test('the prefix admits no extra events, footer, duplicate starts or changed stop condition', async () => {
  for (const change of [
    rows => rows.push({ complete:study.planSha256 }),
    rows => rows.push({ start:'observed-07' }),
    rows => rows.pop(),
    rows => rows.splice(2, 1),
    rows => rows.splice(2, 0, rows.splice(-2, 1)[0]),
    rows => rows[1].start = 'observed-02',
    rows => rows[7].status = 'exit',
    rows => rows.at(-1).problem = 'no-final',
    rows => rows.at(-1).answer = 'private',
    rows => rows[2].charge.prompt = 'private',
    rows => rows[7].tools.push({ tool:'search', ok:true, at:1, bytes:12, output:'private' }),
  ]) {
    const rows = ledger();
    change(rows);
    await assert.rejects(gradePrefix(study, serialize(rows)));
  }
  const raw = serialize(ledger());
  await assert.rejects(gradePrefix(study, raw.trimEnd()));
  await assert.rejects(gradePrefix(study, raw.replace('"input":10', '"input":1,"input":10')));
});

test('public verification checks the digest, original schedule and anonymous fields', async () => {
  const data = await gradePrefix(study, serialize(ledger()));
  const text = encode(data);
  assert.throws(() => validate(study, text, digest(text + ' ')));
  for (const change of [
    d => d.hash = 'a'.repeat(64),
    d => d.rows.push(d.rows[0]),
    d => d.rows[1].arm = 'observed',
    d => d.rows[2].answer = 'private',
    d => d.rows[3].calls.pop(),
    d => d.rows[5].problem = 'no-final',
  ]) {
    const copy = structuredClone(data);
    change(copy);
    const altered = encode(copy);
    assert.throws(() => validate(study, altered, digest(altered)));
  }
});
