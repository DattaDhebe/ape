// Preserve the incomplete first block. Never resume it, invent an outcome
// for the unstarted projects or use these rows in a paired comparison.
import assert from 'node:assert/strict';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { readLedger } from '../checked/run.mjs';
import { account } from '../combined-checks/report.mjs';
import { gradeTrial, verify } from './report.mjs';
import { protocol, source } from './run.mjs';

const started = 6, charges = 29;
const ledgerName = b => ['observed-failure', b.agent, b.arm, b.repeat].join('-') + '.jsonl';

function checkStop(rows) {
  assert.equal(rows.length, started);
  assert.ok(rows.slice(0, -1).every(t => t.status === 'complete'));
  const last = rows.at(-1);
  assert.ok(last.status === 'unmetered' && last.problem === 'tool-json' && last.calls.length === 2);
  assert.equal(rows.reduce((sum, t) => sum + t.calls.length, 0), charges);
}

export async function gradePrefix(study, raw) {
  const block = study.blocks[0];
  const lines = raw.split('\n');
  assert.equal(lines.pop(), '');
  assert.equal(lines.length, 1 + 2 * started + charges);
  assert.ok(lines.every(s => JSON.stringify(JSON.parse(s)) === s));
  // Supply readLedger's required terminator only in memory. It rejects a
  // real footer, further starts or any other content after trial 06.
  const prefix = { ...block, schedule: block.schedule.slice(0, started) };
  const end = JSON.stringify({ complete: study.planSha256 }) + '\n';
  const { trials } = readLedger(study, prefix, raw + end);
  checkStop(trials);
  const rows = [];
  for (const trial of trials) rows.push(await gradeTrial(study, block, trial));
  const data = { hash: study.planSha256, rows };
  verify(study, data, 'stopped');
  return data;
}

export function encode(data) {
  const rows = data.rows.map(t => JSON.stringify(t)).join(',\n    ');
  return '{\n  "hash": "' + data.hash + '",\n  "rows": [\n    ' + rows + '\n  ]\n}\n';
}

export function validate(study, text, digest) {
  assert.equal(sha256(text) + '\n', digest);
  const data = JSON.parse(text);
  const attempts = verify(study, data, 'stopped');
  checkStop(attempts);
  assert.ok(encode(data) === text);
  return { study, attempts, totals: account(attempts, study.plan.rates) };
}

export async function published() {
  return validate(await protocol(), await source('stopped.json'), await source('stopped.sha256'));
}

async function main(action) {
  assert.ok(['record', 'verify', 'replay'].includes(action));
  if (action !== 'verify') {
    const study = await protocol();
    const files = await readdir(local);
    const [first, ...other] = study.blocks.map(ledgerName);
    assert.ok(!other.some(file => files.includes(file)));
    const raw = await readFile(join(local, first), 'utf8');
    const text = encode(await gradePrefix(study, raw));
    if (action === 'record') {
      const digest = sha256(text) + '\n';
      validate(study, text, digest);
      await writeFile(new URL('stopped.json', import.meta.url), text, { flag: 'wx' });
      await writeFile(new URL('stopped.sha256', import.meta.url), digest, { flag: 'wx' });
    } else assert.ok(text === await source('stopped.json'));
  }
  const { totals } = await published();
  console.log('Stopped Codex manual block. Incomplete usage. No paired estimate.');
  console.log(JSON.stringify(totals));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2]).catch(() => {
    console.error('Stopped block validation failed. Preserve the original records.');
    process.exitCode = 1;
  });
}
