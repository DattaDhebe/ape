import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { sha256 } from '../../run.mjs';
import { protocol, source } from '../suite-feedback/run.mjs';
import { summarize } from '../suite-feedback/summary.mjs';

const digest = 'a801d79e3c4bd55c50e0814fca8a185fee193488d116d57509869c990c8f6c2f';
const clients = { codex: 'Codex', claude: 'Claude Code' };
const setups = { baseline: 'Original', counts: 'Guide', optimized: 'Guide + reporter' };
const workloads = { all: 'All', code: 'Repair', extraction: 'Extraction', classification: 'Classification', writing: 'Writing' };

// Assign cold starts before filtering by workload. A missing charge ends a
// cache segment. An exit after metered calls does not reset the server.
export function sessions(block, tasks) {
  let cold = true;
  return block.trials.map(t => {
    const workload = tasks.get(t.id);
    assert.ok(workload);
    const unknown = t.status === 'unmetered';
    if (cold && t.calls.length) assert.equal(t.calls[0].cacheRead, 0);
    const row = { repeat:block.repeat, workload, cold, unknown, pass:!unknown && t.pass === true, calls:t.calls };
    cold = unknown;
    return row;
  });
}

// Inputs here are already checked by the upstream scorer. Only the price
// of a specified subset of fresh tokens changes. Never discount writes,
// outputs, usage already priced as a read or fees a second time.
export function measure(rows, rates) {
  assert.ok(rows.length);
  const calls = rows.flatMap(t => t.calls);
  const count = key => rows.filter(t => t[key]).length;
  const sum = key => calls.reduce((n,c) => n + c[key], 0);
  const success = count('pass'), unknown = count('unknown');
  const input = sum('input'), cacheRead = sum('cacheRead'), cacheWrite = sum('cacheWrite');
  const output = sum('output'), extraCost = sum('extraCost');
  const opening = key => rows.reduce((n,t) => n + (t.cold ? 0 : t.calls[0]?.[key] ?? 0), 0);
  const warmInput = opening('input'), warmRead = opening('cacheRead');
  const knownSpend = (input*rates.input + cacheRead*rates.cacheRead +
    cacheWrite*rates.cacheWrite + output*rates.output)/1e6 + extraCost;
  const full = ((input + cacheRead + cacheWrite)*rates.input + output*rates.output)/1e6 + extraCost;
  const spend = unknown ? null : knownSpend;
  const discount = Math.max(0, rates.input - rates.cacheRead)/1e6;
  const ceiling = tokens => spend ? Math.min(1,tokens*discount/spend) : null;
  const unit = dollars => success && !unknown ? dollars/success : null;
  return {
    attempts:rows.length, first:success, success, calls:calls.length, cold:count('cold'), unknown,
    input, cacheRead, cacheWrite, output, extraCost, warmInput, warmRead, spend,
    perSuccess:unit(knownSpend), fullPerSuccess:unit(full),
    openingCeiling:ceiling(warmInput), allCeiling:ceiling(input),
    openingPerSuccess:unit(Math.max(0,knownSpend - warmInput*discount)),
    allPerSuccess:unit(Math.max(0,knownSpend - input*discount)),
  };
}

export async function published() {
  const study = await protocol();
  const raw = await source('evidence.json');
  assert.equal(sha256(raw), digest, 'Changed project measurements.');
  const data = JSON.parse(raw);
  // Checks the frozen plan and original grading, including the zero setup
  // charge over 200 uses. Use the ledger for individual call positions.
  const { rates, uses } = summarize(study, data);
  const tasks = new Map(study.items.map(t => [t.id,t.workload]));
  const rows = [];
  let attempts = 0, calls = 0;
  for (const agent of Object.keys(clients)) for (const arm of Object.keys(setups)) {
    const group = data.blocks.filter(b => b.agent === agent && b.arm === arm).flatMap(b => sessions(b,tasks));
    attempts += group.length;
    calls += group.reduce((sum,t) => sum + t.calls.length, 0);
    for (const workload of Object.keys(workloads)) for (const repeat of [0,1,2]) {
      const selected = group.filter(t => (!repeat || t.repeat === repeat) &&
        (workload === 'all' || t.workload === workload));
      rows.push({ agent,arm,workload,repeat,...measure(selected,rates) });
    }
  }
  return { rates, uses, attempts, calls, rows };
}

export function markdown({ rows, attempts, calls }) {
  const usd = n => n === null ? '—' : '$'+n.toFixed(7);
  const percent = n => n === null ? '—' : (n*100).toFixed(2)+'%';
  const number = n => n.toLocaleString('en-US');
  const lines = [
    '# How much could cheaper reads reduce estimated project costs?', '',
    '[Method and limits](README.md) · [Original comparison](../suite-feedback/results.md) · [Source ledger](../suite-feedback/evidence.json)', '',
    attempts+' sessions, '+calls+' metered calls. These are alternative prices for the same work. Each setup is compared with itself.', '',
    'The two percentages are ceilings on reductions in **total spend**. The opening scenario discounts only fresh input from the first call of each later session. The all-input scenario discounts every fresh token, including cold starts and follow-up calls. The scenarios overlap. Never add them.', '',
    'USD per pass includes failed attempts. Full price treats every input token as fresh. Opening and All give the lowest possible cost per pass under their respective assumptions. A dash marks an undefined value. First and eventual passes coincide. Each workload retains its actual cache history.', '',
  ];
  for (const [agent, client] of Object.entries(clients)) for (const [arm, setup] of Object.entries(setups)) {
    lines.push('## '+client+' · '+setup, '',
      '| Workload | Round | Passes | Cold | Calls | Opening fresh | All fresh | Spend | Opening % | All % | USD per pass | Opening | All | Full price |',
      '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
    for (const r of rows.filter(r => r.agent===agent && r.arm===arm)) {
      lines.push('| '+[workloads[r.workload],r.repeat || 'Both',r.success+'/'+r.attempts,r.cold,r.calls,
        number(r.warmInput),number(r.input),usd(r.spend),percent(r.openingCeiling),percent(r.allCeiling),
        usd(r.perSuccess),usd(r.openingPerSuccess),usd(r.allPerSuccess),usd(r.fullPerSuccess)].join(' | ')+' |');
    }
    lines.push('');
  }
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await published();
  const text = markdown(result);
  if (process.argv[2] === '--write') {
    await writeFile(new URL('results.md',import.meta.url),text);
  } else if (process.argv[2] === '--check') {
    assert.equal(await source('../project-cache/results.md'),text);
    console.log(result.attempts,'sessions,',result.calls,'metered calls,',result.rows.length,'views verified.');
  } else if (process.argv.length === 2) process.stdout.write(text);
  else throw Error('Expected --write, --check or no arguments.');
}
